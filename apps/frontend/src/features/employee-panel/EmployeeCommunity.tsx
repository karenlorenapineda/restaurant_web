import { DefaultAvatar } from "../../components/ui/DefaultAvatar";
import type { NavigationHandlers } from "../../navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  changeFriendship,
  fetchEmployeeDirectory,
} from "../../api/employeeSocial";
import type {
  EmployeeProfile,
  FriendshipAction,
} from "../../api/employeeSocial";
import { Button } from "../../components/ui/controls";
import { Panel, TabButton } from "./shared";
import { useEmployeeSocialCopy } from "./employeeSocialCopy";

type Filter = "team" | "friends" | "incoming" | "outgoing";
export function EmployeeCommunity({
  currentUserId,
  initialProfileUserId,
  onOpenChat,
  navigate,
}: {
  currentUserId: number;
  initialProfileUserId?: number;
  onOpenChat: (userId: number) => void;
  navigate?: NavigationHandlers["navigate"];
}) {
  const copy = useEmployeeSocialCopy();
  const [people, setPeople] = useState<EmployeeProfile[]>([]);
  const [selectedId, setSelectedId] = useState(
    initialProfileUserId ?? currentUserId,
  );
  const [filter, setFilter] = useState<Filter>("team");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const lifetime = useRef<AbortController | null>(null);
  const lock = useRef(false);
  const poll = useRef<AbortController | null>(null);

  const refresh = useCallback(async (signal: AbortSignal) => {
    const rows = await fetchEmployeeDirectory(signal);
    if (!signal.aborted) setPeople(rows);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    lock.current = true;
    refresh(controller.signal)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          lock.current = false;
          setLoading(false);
        }
      });
    const updateIfVisible = async () => {
      if (
        controller.signal.aborted ||
        lock.current ||
        poll.current ||
        document.visibilityState === "hidden"
      )
        return;
      const request = new AbortController();
      poll.current = request;
      try {
        await refresh(request.signal);
        if (!request.signal.aborted) setError(false);
      } catch {
        if (!request.signal.aborted) {
          // Drop stale presence while keeping the directory available to retry.
          setPeople((people) =>
            people.map(({ online: _online, ...person }) => person),
          );
          setError(true);
        }
      } finally {
        if (poll.current === request) poll.current = null;
      }
    };
    const interval = window.setInterval(updateIfVisible, 15_000);
    document.addEventListener("visibilitychange", updateIfVisible);
    return () => {
      controller.abort();
      poll.current?.abort();
      poll.current = null;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", updateIfVisible);
    };
  }, [refresh]);

  async function run(action?: FriendshipAction) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || lock.current) return;
    lock.current = true;
    poll.current?.abort();
    poll.current = null;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      if (action) await changeFriendship(selectedId, action);
      await refresh(signal);
      if (!signal.aborted) setSaved(Boolean(action));
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      lock.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }
  const selected = people.find((person) => person.userId === selectedId);
  const visible = people.filter(
    (person) => filter === "team" || person.relationship === filter,
  );
  const status =
    selected?.relationship === "self"
      ? copy.own
      : selected?.relationship === "friends"
        ? copy.friendsStatus
        : selected?.relationship === "incoming"
          ? copy.incomingStatus
          : selected?.relationship === "outgoing"
            ? copy.outgoingStatus
            : copy.none;

  return (
    <Panel className="mt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="font-display text-3xl font-bold">{copy.title}</h3>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-400">
            {copy.intro}
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={loading || busy}
          onClick={() => void run()}
        >
          {copy.refresh}
        </Button>
      </div>
      {loading && (
        <p className="mt-5" role="status">
          {copy.loading}
        </p>
      )}
      {error && (
        <p className="mt-5 text-red-200" role="alert">
          {copy.error}
        </p>
      )}
      {saved && (
        <p className="mt-5 text-green-200" role="status">
          {copy.saved}
        </p>
      )}
      <fieldset disabled={loading || busy} className="mt-6 min-w-0">
        <div className="flex flex-wrap gap-2" aria-label={copy.title}>
          {(["team", "friends", "incoming", "outgoing"] as const).map((tab) => (
            <TabButton
              key={tab}
              active={filter === tab}
              label={`${copy[tab]} (${people.filter((person) => tab === "team" || person.relationship === tab).length})`}
              onClick={() => setFilter(tab)}
            />
          ))}
        </div>
        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(220px,1fr)_minmax(260px,1fr)]">
          <div
            className="grid max-h-[600px] content-start gap-3 overflow-auto"
            aria-label={copy.team}
          >
            {!loading && visible.length === 0 && (
              <p className="p-4 text-zinc-400">{copy.empty}</p>
            )}
            {visible.map((person) => (
              <button
                key={person.userId}
                type="button"
                aria-pressed={person.userId === selectedId}
                aria-label={`${copy.view}: ${person.name}`}
                onClick={() => {
                  setSelectedId(person.userId);
                  setSaved(false);
                }}
                className={`rounded-sm border p-4 text-left transition hover:border-[#e8b45f] ${person.userId === selectedId ? "border-[#e8b45f] bg-[#333333]" : "border-white/10 bg-black/20"}`}
              >
                <span className="block font-bold text-white">
                  <span className="flex items-center gap-3">
                    <DefaultAvatar name={person.name} src={person.avatarUrl} />
                    <span className="min-w-0 break-words">{person.name}</span>
                  </span>
                </span>
                <span className="mt-2 block text-sm text-zinc-400">
                  {person.position} · {person.role}
                </span>
                {typeof person.online === "boolean" && (
                  <PresenceLabel
                    online={person.online}
                    label={person.online ? copy.online : copy.offline}
                  />
                )}
              </button>
            ))}
          </div>
          <section
            aria-label={copy.profile}
            className="rounded-sm border border-white/10 bg-black/20 p-5"
          >
            {selected ? (
              <>
                <p className="text-xs font-bold uppercase tracking-wide text-[#e8b45f]">
                  {copy.profile}
                </p>
                <div className="mt-3 flex items-center gap-4">
                  <DefaultAvatar
                    name={selected.name}
                    src={selected.avatarUrl}
                    large
                  />
                  <h4 className="min-w-0 break-words font-display text-3xl font-bold">
                    {selected.name}
                  </h4>
                </div>
                {typeof selected.online === "boolean" && (
                  <PresenceLabel
                    online={selected.online}
                    label={selected.online ? copy.online : copy.offline}
                  />
                )}
                <dl className="mt-5 grid gap-3 text-sm">
                  <div>
                    <dt className="text-zinc-400">{copy.position}</dt>
                    <dd className="mt-1">{selected.position}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-400">{copy.role}</dt>
                    <dd className="mt-1">{selected.role}</dd>
                  </div>
                </dl>
                <p className="mt-5 font-semibold text-[#e8b45f]">{status}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {selected.relationship === "none" && (
                    <Button onClick={() => void run("request")}>
                      {copy.add}
                    </Button>
                  )}
                  {selected.relationship === "incoming" && (
                    <>
                      <Button onClick={() => void run("accept")}>
                        {copy.accept}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => void run("reject")}
                      >
                        {copy.reject}
                      </Button>
                    </>
                  )}
                  {selected.relationship === "outgoing" && (
                    <Button
                      variant="secondary"
                      onClick={() => void run("remove")}
                    >
                      {copy.cancel}
                    </Button>
                  )}
                  {selected.relationship === "friends" && (
                    <Button variant="danger" onClick={() => void run("remove")}>
                      {copy.remove}
                    </Button>
                  )}
                  {selected.relationship === "self" && navigate && (
                    <a
                      className="font-semibold text-[#e8b45f] underline"
                      href="/cuenta"
                      onClick={(event) => navigate("/cuenta", event)}
                    >
                      {copy.own}
                    </a>
                  )}
                  {selected.userId !== currentUserId && (
                    <Button
                      variant="secondary"
                      onClick={() => onOpenChat(selected.userId)}
                    >
                      {copy.chat}
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <p className="text-zinc-400">{copy.select}</p>
            )}
          </section>
        </div>
      </fieldset>
    </Panel>
  );
}

function PresenceLabel({ online, label }: { online: boolean; label: string }) {
  return (
    <span className="mt-2 inline-flex items-center gap-2 text-sm text-zinc-300">
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${online ? "bg-emerald-400" : "bg-zinc-500"}`}
      />
      {label}
    </span>
  );
}
