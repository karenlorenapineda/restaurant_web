import type { PositionOption } from "../../api/employeePanel";
import { useEffect, useRef, useState } from "react";
import { listManagedUsers } from "../../api/managedUsers";
import type { ManagedUser } from "../../api/managedUsers";
import { ApiError, request } from "../../api/client";
import { Button, Input, Select } from "../../components/ui/controls";
import { Field, Panel } from "./shared";
import { useUserAccessCopy } from "./userAccessCopy";
type Action =
  | "role"
  | "transfer"
  | "block"
  | "activate"
  | "remove"
  | "restore"
  | "employeeActivate"
  | "employeeDeactivate";
export function UserAccessManagement({
  currentUserId,
  onSessionChanged,
  onChanged,
  positions = [],
}: {
  positions?: PositionOption[];
  currentUserId: number;
  onSessionChanged: () => Promise<void>;
  onChanged: () => Promise<void>;
}) {
  const copy = useUserAccessCopy();
  const [users, setUsers] = useState<ManagedUser[]>([]),
    [selectedId, setSelected] = useState<number>(),
    [query, setQuery] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<"error" | "conflict">(),
    [saved, setSaved] = useState(false),
    [pending, setPending] = useState<Action>(),
    [role, setRole] = useState("staff"),
    [firstName, setFirst] = useState(""),
    [lastName, setLast] = useState("");
  const life = useRef<AbortController | null>(null),
    lock = useRef(false);
  const [phone, setPhone] = useState(""),
    [positionId, setPosition] = useState<number>();
  const selected = users.find((u) => u.id === selectedId);
  useEffect(() => {
    const controller = new AbortController();
    life.current = controller;
    listManagedUsers(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setUsers(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("error");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);
  async function refresh() {
    const signal = life.current?.signal;
    if (!signal || signal.aborted) return;
    const rows = await listManagedUsers(signal);
    if (!signal.aborted) {
      setUsers(rows);
      const current = rows.find((row) => row.id === selectedId);
      if (current) {
        setFirst(current.firstName);
        setLast(current.lastName);
        setPhone(current.phone ?? "");
        setPosition(current.positionId);
        setRole(
          current.role === "admin"
            ? "admin"
            : current.role === "cocina"
              ? "kitchen"
              : "staff",
        );
        setPending(undefined);
      } else {
        setSelected(undefined);
        setPending(undefined);
      }
    }
  }
  function choose(user: ManagedUser) {
    setSelected(user.id);
    setPhone(user.phone ?? "");
    setPosition(user.positionId);
    setFirst(user.firstName);
    setLast(user.lastName);
    setRole(
      user.role === "admin"
        ? "admin"
        : user.role === "cocina"
          ? "kitchen"
          : "staff",
    );
    setPending(undefined);
    setError(undefined);
    setSaved(false);
  }
  async function run(action: Action | "edit" | "refresh") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setSaved(false);
    try {
      if (action === "refresh") {
        await refresh();
        return;
      }
      if (!selected) return;
      if (action === "edit" && (!firstName.trim() || !lastName.trim()))
        throw Error("Invalid name");
      const path =
        action === "transfer"
          ? "managed-users/transfer"
          : action === "employeeActivate" || action === "employeeDeactivate"
            ? `employees/${selected.employeeId}/${action === "employeeActivate" ? "activate" : "deactivate"}`
            : `managed-users/${selected.id}${action === "role" ? "/role" : action === "edit" || action === "remove" ? "" : `/${action}`}`;
      await request(path, {
        method:
          action === "remove"
            ? "DELETE"
            : [
                  "role",
                  "edit",
                  "employeeActivate",
                  "employeeDeactivate",
                ].includes(action)
              ? "PATCH"
              : "POST",
        body:
          action === "transfer"
            ? { targetUserId: selected.id }
            : action === "role"
              ? { role }
              : action === "edit"
                ? {
                    firstName: firstName.trim(),
                    lastName: lastName.trim(),
                    phone: phone.trim(),
                    ...(positionId ? { positionId } : {}),
                  }
                : undefined,
      });
      if (life.current?.signal.aborted) return;
      setPending(undefined);
      setSaved(true);
      if (
        action === "transfer" ||
        (selected.id === currentUserId &&
          ["role", "block", "remove"].includes(action))
      ) {
        await onSessionChanged();
        return;
      }
      await refresh();
      await onChanged();
      if (selected.id === currentUserId && action === "edit")
        await onSessionChanged();
    } catch (e) {
      if (!life.current?.signal.aborted)
        setError(
          e instanceof ApiError && e.status === 409 ? "conflict" : "error",
        );
    } finally {
      lock.current = false;
      if (!life.current?.signal.aborted) setBusy(false);
    }
  }
  const filtered = users.filter((u) =>
    `${u.firstName} ${u.lastName} ${u.email}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const roleName = (value: ManagedUser["role"]) =>
    value === "admin"
      ? copy.admin
      : value === "cocina"
        ? copy.kitchen
        : value === "empleado"
          ? copy.staff
          : copy.unknown;
  const actionLabel = (action: Action) =>
    action === "role"
      ? copy.changeRole
      : action === "remove"
        ? copy.remove
        : copy[action];
  const note =
    pending === "transfer"
      ? copy.transferNote
      : pending === "role"
        ? copy.roleNote
        : pending === "block"
          ? copy.blockNote
          : pending === "remove"
            ? copy.deleteNote
            : pending === "restore"
              ? copy.restoreNote
              : pending === "employeeDeactivate"
                ? copy.employeeDeactivateNote
                : pending === "employeeActivate"
                  ? copy.employeeNote
                  : copy.activateNote;
  return (
    <Panel className="mt-6">
      <h3 className="font-display text-3xl font-bold">{copy.title}</h3>
      <p className="my-4 text-zinc-400">{copy.intro}</p>
      <Button
        variant="secondary"
        disabled={loading || busy}
        onClick={() => void run("refresh")}
      >
        {copy.refresh}
      </Button>
      {loading && <p role="status">{copy.loading}</p>}
      {error && (
        <p className="my-4 text-red-200" role="alert">
          {copy[error]}
        </p>
      )}
      {saved && <p role="status">{copy.saved}</p>}
      <Field label={copy.search}>
        <Input value={query} onChange={(e) => setQuery(e.target.value)} />
      </Field>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="grid max-h-[650px] content-start gap-3 overflow-auto">
          {!loading && !filtered.length && <p>{copy.empty}</p>}
          {filtered.map((user) => (
            <button
              type="button"
              key={user.id}
              disabled={busy}
              aria-pressed={selectedId === user.id}
              aria-label={`${copy.view}: ${user.email}`}
              className="break-words rounded border border-white/20 bg-white/5 p-4 text-left transition-colors enabled:cursor-pointer enabled:hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#e8b45f] aria-pressed:border-[#e8b45f]/70 aria-pressed:bg-zinc-950/75 aria-pressed:enabled:hover:bg-zinc-900/80"
              onClick={() => choose(user)}
            >
              <strong className="block">
                {user.firstName} {user.lastName}
              </strong>
              <span className="block">{user.email}</span>
              <span>
                {roleName(user.role)} ·{" "}
                {user.deletedAt
                  ? copy.deleted
                  : user.active
                    ? copy.active
                    : copy.blocked}
                {!user.employeeActive ? ` · ${copy.employeeInactive}` : ""}
              </span>
            </button>
          ))}
        </div>
        {selected && (
          <section
            aria-label={copy.details}
            className="min-w-0 rounded border border-white/20 p-4"
          >
            <h4 className="font-bold">
              {selected.firstName} {selected.lastName}
            </h4>
            <p className="my-3 break-words">
              {copy.email}: {selected.email}
            </p>
            <p className="text-sm text-zinc-400">{copy.emailNote}</p>
            <p className="my-3">
              {selected.position} · {roleName(selected.role)}
            </p>
            {selected.protectedAdmin && (
              <p className="my-3 text-[#e8b45f]">{copy.protected}</p>
            )}
            {!pending && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run("edit");
                  }}
                >
                  <fieldset
                    disabled={busy || Boolean(selected.deletedAt)}
                    className="grid gap-3"
                  >
                    <Field label={copy.first}>
                      <Input
                        required
                        maxLength={255}
                        value={firstName}
                        onChange={(e) => setFirst(e.target.value)}
                      />
                    </Field>
                    <Field label={copy.last}>
                      <Input
                        required
                        maxLength={255}
                        value={lastName}
                        onChange={(e) => setLast(e.target.value)}
                      />
                    </Field>
                    <Field label={copy.phone}>
                      <Input
                        type="tel"
                        maxLength={255}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </Field>
                    <Field label={copy.position}>
                      <Select
                        value={positionId ?? ""}
                        disabled={selected.protectedAdmin || !positions.length}
                        onChange={(e) => setPosition(Number(e.target.value))}
                      >
                        <option value="" disabled>
                          {selected.position}
                        </option>
                        {positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Button type="submit">{copy.save}</Button>
                  </fieldset>
                </form>
                <fieldset className="mt-5 grid gap-3" disabled={busy}>
                  <Field label={copy.role}>
                    <Select
                      value={role}
                      disabled={
                        selected.protectedAdmin ||
                        !selected.active ||
                        !selected.employeeActive ||
                        Boolean(selected.deletedAt)
                      }
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="admin">{copy.admin}</option>
                      <option value="staff">{copy.staff}</option>
                      <option value="kitchen">{copy.kitchen}</option>
                    </Select>
                  </Field>
                  <Button
                    disabled={
                      selected.protectedAdmin ||
                      !selected.active ||
                      !selected.employeeActive ||
                      Boolean(selected.deletedAt)
                    }
                    onClick={() => setPending("role")}
                  >
                    {copy.changeRole}
                  </Button>
                  {selected.id !== currentUserId &&
                    selected.active &&
                    selected.employeeActive &&
                    !selected.deletedAt && (
                      <Button
                        variant="secondary"
                        onClick={() => setPending("transfer")}
                      >
                        {copy.transfer}
                      </Button>
                    )}
                  {selected.deletedAt ? (
                    <Button onClick={() => setPending("restore")}>
                      {copy.restore}
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        disabled={selected.protectedAdmin}
                        onClick={() =>
                          setPending(selected.active ? "block" : "activate")
                        }
                      >
                        {selected.active ? copy.block : copy.activate}
                      </Button>
                      <Button
                        variant="danger"
                        disabled={selected.protectedAdmin}
                        onClick={() => setPending("remove")}
                      >
                        {copy.remove}
                      </Button>
                      {selected.active && selected.employeeActive && (
                        <Button
                          variant="secondary"
                          disabled={selected.protectedAdmin}
                          onClick={() => setPending("employeeDeactivate")}
                        >
                          {copy.employeeDeactivate}
                        </Button>
                      )}
                      {selected.active && !selected.employeeActive && (
                        <Button onClick={() => setPending("employeeActivate")}>
                          {copy.employeeActivate}
                        </Button>
                      )}
                    </>
                  )}
                </fieldset>
              </>
            )}
            {pending && (
              <section
                className="mt-5 rounded border border-[#e8b45f] p-4"
                aria-label={copy.confirm}
              >
                <h5 className="font-bold">{actionLabel(pending)}</h5>
                <p className="my-3 break-words">
                  {selected.email}
                  {pending === "role"
                    ? ` → ${role === "admin" ? copy.admin : role === "kitchen" ? copy.kitchen : copy.staff}`
                    : ""}
                </p>
                <p className="my-3">{note}</p>
                <div className="flex flex-wrap gap-3">
                  <Button disabled={busy} onClick={() => void run(pending)}>
                    {copy.apply}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setPending(undefined)}
                  >
                    {copy.cancel}
                  </Button>
                </div>
              </section>
            )}
          </section>
        )}
      </div>
    </Panel>
  );
}
