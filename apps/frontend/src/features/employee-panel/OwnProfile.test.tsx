import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OwnProfile } from "./OwnProfile";
import { setLocale } from "../../i18n";
const data = {
  firstName: "Ana",
  lastName: "Prueba",
  phone: "123",
  email: "ana@example.test",
  position: "Mesero",
  role: "Sala",
  restaurant: "Picasso",
  hireDate: "2026-11-16T00:00:00Z",
  birthDate: null,
};
afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("es");
});
it("edits only its own name and phone and refreshes the session", async () => {
  setLocale("es");
  const fetcher = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, json: async () => data });
  vi.stubGlobal("fetch", fetcher);
  const saved = vi.fn().mockResolvedValue(undefined);
  render(<OwnProfile onSaved={saved} />);
  await screen.findByDisplayValue("Ana");
  expect(screen.getByText("Sala")).toBeVisible();
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Teléfono"), {
    target: { value: "" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar perfil" }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(fetcher).toHaveBeenCalledWith(
    "/api/employee-social/me",
    expect.objectContaining({
      method: "PATCH",
      body: '{"firstName":"Ana","lastName":"Prueba","phone":""}',
    }),
  );
});
it("allows retry after load failure and translates the profile", async () => {
  setLocale("es");
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(Error("Offline"))
    .mockResolvedValue({ ok: true, status: 200, json: async () => data });
  vi.stubGlobal("fetch", fetcher);
  render(<OwnProfile onSaved={async () => {}} />);
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  await screen.findByDisplayValue("Ana");
  act(() => setLocale("en"));
  expect(screen.getByRole("heading", { name: "My profile" })).toBeVisible();
  act(() => setLocale("pt"));
  expect(screen.getByRole("heading", { name: "O meu perfil" })).toBeVisible();
});

it("rejects malformed dates without rendering a broken profile", async () => {
  setLocale("es");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ...data, birthDate: 42 }),
    }),
  );
  render(<OwnProfile onSaved={async () => {}} />);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Guardar perfil" }),
  ).not.toBeInTheDocument();
});
it("does not submit whitespace-only names", async () => {
  setLocale("es");
  const fetcher = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, json: async () => data });
  vi.stubGlobal("fetch", fetcher);
  render(<OwnProfile onSaved={async () => {}} />);
  await screen.findByDisplayValue("Ana");
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "   " },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar perfil" }));
  await screen.findByRole("alert");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
