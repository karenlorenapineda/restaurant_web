import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { request } from "../api/client";
import { Button } from "../components/ui/controls";
import { notificationCopy } from "../features/notificationCopy";
import { useLocale } from "../i18n";
import type { NavigationHandlers } from "../navigation";

type Item = {
  id: number;
  actionType: string | null;
  isRead: boolean;
  createdAt: string;
};
type Page = { items: Item[]; unread: number; next: number | null };
const initial: Page = { items: [], unread: 0, next: null };

export default function NotificationsPage({
  navigate,
}: Pick<NavigationHandlers, "navigate">) {
  const auth = useAuth();
  const copy = notificationCopy[useLocale()];
  return (
    <section className="mx-auto min-h-screen max-w-3xl px-5 pb-20 pt-32">
      <h1 className="font-display text-4xl font-bold">{copy.title}</h1>
      {auth.status === "loading" ? (
        <p role="status">{copy.loading}</p>
      ) : auth.user ? (
        <Inbox key={auth.user.id} />
      ) : (
        <p className="mt-5">
          {copy.signIn}{" "}
          <a
            className="text-[#e8b45f] underline"
            href="/entrar"
            onClick={(event) => navigate("/entrar", event)}
          >
            {copy.login}
          </a>
        </p>
      )}
    </section>
  );
}

function Inbox() {
  const locale = useLocale();
  const copy = notificationCopy[locale];
  const [page, setPage] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const lifetime = useRef<AbortController | null>(null);
  const pending = useRef(false);

  async function load(signal: AbortSignal, before?: number) {
    const result = await request<Page>(
      before ? `notifications?before=${before}` : "notifications",
      { signal },
    );
    if (signal.aborted) return;
    setPage((current) =>
      before
        ? { ...result, items: [...current.items, ...result.items] }
        : result,
    );
  }

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    pending.current = true;
    void load(controller.signal)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          pending.current = false;
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  async function run(action: "refresh" | "more" | "all" | number) {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      if (action === "more") {
        if (page.next) await load(signal, page.next);
      } else if (action === "refresh") {
        await load(signal);
      } else {
        await request<void>(
          action === "all"
            ? "notifications/read-all"
            : `notifications/${action}/read`,
          { method: "PATCH", signal },
        );
        if (!signal.aborted)
          setPage((current) => ({
            ...current,
            unread: action === "all" ? 0 : Math.max(0, current.unread - 1),
            items: current.items.map((row) =>
              action === "all" || row.id === action
                ? { ...row, isRead: true }
                : row,
            ),
          }));
      }
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (!signal.aborted) {
        pending.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <div className="my-5 flex flex-wrap items-center gap-3">
        <p className="mr-auto text-zinc-300">
          {copy.unread} ({page.unread})
        </p>
        <Button
          variant="secondary"
          disabled={loading || busy}
          onClick={() => void run("refresh")}
        >
          {copy.refresh}
        </Button>
        <Button
          disabled={loading || busy || page.unread === 0}
          onClick={() => void run("all")}
        >
          {copy.all}
        </Button>
      </div>
      {loading && <p role="status">{copy.loading}</p>}
      {error && (
        <p role="alert" className="my-4 text-red-200">
          {copy.error}
        </p>
      )}
      {!loading && !error && !page.items.length && <p>{copy.empty}</p>}
      <ul className="grid gap-3">
        {page.items.map((item) => {
          const [resource, action] = item.actionType?.split(".") ?? [];
          const label =
            copy.resources[resource as keyof typeof copy.resources] ??
            copy.other;
          const description =
            copy.actions[
              (resource === "message"
                ? "chat"
                : action) as keyof typeof copy.actions
            ] ?? copy.other;
          return (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-white/10 bg-[#333333] p-4"
            >
              <div>
                <p className="font-semibold">
                  {label} · {description}
                </p>
                <time
                  className="text-sm text-zinc-300"
                  dateTime={item.createdAt}
                >
                  {new Date(item.createdAt).toLocaleString(locale)}
                </time>
                {!item.isRead && (
                  <span className="ml-3 text-sm text-[#e8b45f]">
                    {copy.unread}
                  </span>
                )}
              </div>
              {!item.isRead && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void run(item.id)}
                >
                  {copy.mark}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {page.next && (
        <div className="mt-5">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void run("more")}
          >
            {copy.more}
          </Button>
        </div>
      )}
    </>
  );
}
