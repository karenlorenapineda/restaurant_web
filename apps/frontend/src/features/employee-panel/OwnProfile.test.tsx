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
import * as filesApi from "../files/filesApi";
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
  vi.restoreAllMocks();
  setLocale("es");
});
it("shows private email, edits only names, and refreshes the session", async () => {
  setLocale("es");
  const fetcher = vi
    .fn()
    .mockResolvedValue({ ok: true, status: 200, json: async () => data });
  vi.stubGlobal("fetch", fetcher);
  const saved = vi.fn().mockResolvedValue(undefined);
  render(<OwnProfile onSaved={saved} />);
  await screen.findByDisplayValue("Ana");
  expect(screen.getByText("ana@example.test")).toBeVisible();
  for (const label of [
    "Teléfono",
    "Puesto",
    "Permisos",
    "Restaurante",
    "Fecha de incorporación",
    "Fecha de nacimiento",
  ])
    expect(screen.queryByText(label)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Alicia" },
  });
  fireEvent.change(screen.getByLabelText("Apellidos"), {
    target: { value: "Demo" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar perfil" }));
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(fetcher).toHaveBeenCalledWith(
    "/api/employee-social/me",
    expect.objectContaining({
      method: "PATCH",
      body: '{"firstName":"Alicia","lastName":"Demo"}',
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

it("rejects a malformed email field without rendering a broken profile", async () => {
  setLocale("es");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ...data, email: 42 }),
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

it("uploads and removes a profile photo without discarding unsaved profile edits", async () => {
  setLocale("es");
  const photoUrl =
    "/api/employee-social/profiles/1/avatar/155a57be-511e-4e8d-aade-07ad3de11111.png";
  const send = vi
    .spyOn(filesApi, "uploadFile")
    .mockResolvedValue({ avatarUrl: photoUrl });
  const fetcher = vi.fn(async (_url, options) => ({
    ok: true,
    status: 200,
    json: async () =>
      options.method === "DELETE" ? { avatarUrl: null } : data,
  }));
  vi.stubGlobal("fetch", fetcher);
  const { container } = render(<OwnProfile onSaved={async () => {}} />);
  const upload = await screen.findByLabelText("Subir foto de perfil");
  expect(screen.getByText("AP")).toBeVisible();

  fireEvent.change(upload, {
    target: {
      files: [new File(["pdf"], "sample.pdf", { type: "application/pdf" })],
    },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Selecciona una imagen");
  expect(send).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Borrador" },
  });
  const file = new File(["image"], "photo.png", { type: "image/png" });
  fireEvent.change(upload, { target: { files: [file] } });
  await screen.findByLabelText("Cambiar foto de perfil");
  expect(send).toHaveBeenCalledWith(
    file,
    expect.any(Function),
    expect.objectContaining({ endpoint: "/api/employee-social/me/avatar" }),
  );
  expect(container.querySelector("img")).toHaveAttribute("src", photoUrl);
  expect(screen.getByLabelText("Nombre")).toHaveValue("Borrador");

  fireEvent.click(screen.getByRole("button", { name: "Quitar foto" }));
  await screen.findByLabelText("Subir foto de perfil");
  expect(screen.getByText("AP")).toBeVisible();
  expect(container.querySelector("img")).toBeNull();
});
