import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  act,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { UserAccessManagement } from "./UserAccessManagement";
import { setLocale } from "../../i18n";
import type { ManagedUser } from "../../api/managedUsers";
const row = (
  id: number,
  overrides: Partial<ManagedUser> = {},
): ManagedUser => ({
  id,
  employeeId: id + 100,
  email: `person${id}@example.test`,
  firstName: id === 1 ? "Ana" : "Bruno",
  lastName: "Prueba",
  role: id === 1 ? "admin" : "empleado",
  active: true,
  employeeActive: true,
  deletedAt: null,
  protectedAdmin: id === 1,
  position: "Mesero",
  ...overrides,
});
let rows: ManagedUser[],
  fetcher: ReturnType<typeof vi.fn>,
  session: ReturnType<typeof vi.fn<() => Promise<void>>>,
  changed: ReturnType<typeof vi.fn<() => Promise<void>>>;
beforeEach(() => {
  setLocale("es");
  rows = [row(1), row(2)];
  session = vi.fn().mockResolvedValue(undefined);
  changed = vi.fn().mockResolvedValue(undefined);
  fetcher = vi.fn().mockImplementation(async (_url, options) => ({
    ok: true,
    status: 200,
    json: async () => (options.method === "GET" ? rows : { id: 2 }),
  }));
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => vi.unstubAllGlobals());
function show() {
  return render(
    <UserAccessManagement
      currentUserId={1}
      onSessionChanged={session}
      onChanged={changed}
    />,
  );
}
async function choose(id: number) {
  fireEvent.click(
    await screen.findByRole("button", {
      name: `Gestionar cuenta: person${id}@example.test`,
    }),
  );
}
it("protects the last admin while allowing contact edits and keeps account data private", async () => {
  show();
  await choose(1);
  expect(screen.getByLabelText("Permisos")).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Bloquear cuenta" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Dar de baja la cuenta" }),
  ).toBeDisabled();
  expect(
    screen.queryByRole("textbox", { name: "Correo de acceso" }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Nombre actualizado" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar datos" }));
  await waitFor(() =>
    expect(fetcher).toHaveBeenCalledWith(
      "/api/managed-users/1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          firstName: "Nombre actualizado",
          lastName: "Prueba",
          phone: "",
        }),
      }),
    ),
  );
});
it("requires a review before promotion, sends only the role and prevents duplicate submissions", async () => {
  show();
  await choose(2);
  fireEvent.change(screen.getByLabelText("Permisos"), {
    target: { value: "admin" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cambiar permisos" }));
  expect(
    fetcher.mock.calls.filter(([, o]) => o.method === "PATCH"),
  ).toHaveLength(0);
  const review = screen.getByRole("region", { name: "Revisar cambio" });
  expect(review).toHaveTextContent("person2@example.test → Administración");
  fireEvent.click(
    within(review).getByRole("button", { name: "Confirmar cambio" }),
  );
  fireEvent.click(
    within(review).getByRole("button", { name: "Confirmar cambio" }),
  );
  await waitFor(() => expect(changed).toHaveBeenCalledOnce());
  expect(
    fetcher.mock.calls.filter(([, o]) => o.method === "PATCH"),
  ).toHaveLength(1);
  expect(fetcher).toHaveBeenCalledWith(
    "/api/managed-users/2/role",
    expect.objectContaining({ method: "PATCH", body: '{"role":"admin"}' }),
  );
});
it("cancels a transfer without writing, then transfers and refreshes its own session", async () => {
  show();
  await choose(2);
  fireEvent.click(
    screen.getByRole("button", { name: "Transferir mi administración" }),
  );
  expect(
    screen.getByRole("region", { name: "Revisar cambio" }),
  ).toHaveTextContent("tú pasarás a Sala");
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(fetcher.mock.calls).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Transferir mi administración" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));
  await waitFor(() => expect(session).toHaveBeenCalledOnce());
  expect(fetcher).toHaveBeenCalledWith(
    "/api/managed-users/transfer",
    expect.objectContaining({ method: "POST", body: '{"targetUserId":2}' }),
  );
});
it("offers restore for a deleted account and reactivation as a separate action", async () => {
  rows = [
    row(2, {
      active: false,
      employeeActive: false,
      deletedAt: "2026-11-16T00:00:00Z",
    }),
  ];
  show();
  await choose(2);
  expect(screen.getByRole("button", { name: "Guardar datos" })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Bloquear cuenta" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Restaurar cuenta" }));
  rows = [row(2, { employeeActive: false })];
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));
  await screen.findByRole("button", { name: "Reactivar empleado" });
  expect(fetcher).toHaveBeenCalledWith(
    "/api/managed-users/2/restore",
    expect.objectContaining({ method: "POST" }),
  );
});
it("preserves the review on a rejected mutation and can refresh stale permissions", async () => {
  show();
  await choose(2);
  fetcher.mockResolvedValueOnce({
    ok: false,
    status: 409,
    json: async () => ({ message: "conflict" }),
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Dar de baja la cuenta" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "sin administrador",
  );
  expect(
    screen.getByRole("button", { name: "Confirmar cambio" }),
  ).toBeEnabled();
});
it("filters accounts and translates without losing the selected account", async () => {
  show();
  await choose(2);
  fireEvent.change(screen.getByLabelText("Buscar por nombre o correo"), {
    target: { value: "person2" },
  });
  expect(
    screen.queryByRole("button", {
      name: "Gestionar cuenta: person1@example.test",
    }),
  ).not.toBeInTheDocument();
  act(() => setLocale("en"));
  expect(
    screen.getByRole("region", { name: "Account details" }),
  ).toHaveTextContent("Bruno");
  act(() => setLocale("pt"));
  expect(
    screen.getByRole("button", { name: "Transferir a minha administração" }),
  ).toBeVisible();
});

it("refreshes editor values so a stale role or name is not silently reapplied", async () => {
  show();
  await choose(2);
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Draft" },
  });
  rows = [row(1), row(2, { firstName: "Updated elsewhere", role: "cocina" })];
  fireEvent.click(screen.getByRole("button", { name: "Actualizar cuentas" }));
  await screen.findByDisplayValue("Updated elsewhere");
  expect(screen.getByLabelText("Permisos")).toHaveValue("kitchen");
});
