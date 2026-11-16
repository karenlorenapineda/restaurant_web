import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EnrollEmployee } from "./EnrollEmployee";
import { setLocale } from "../../i18n";
beforeEach(() => setLocale("es"));
afterEach(() => vi.unstubAllGlobals());
it("finds a Google account then enrolls with a role, without exposing IDs", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ email: "new@example.com" }),
    })
    .mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ employeeId: 25 }),
    });
  vi.stubGlobal("fetch", fetcher);
  const saved = vi.fn().mockResolvedValue(undefined);
  render(
    <EnrollEmployee
      positions={[{ id: 7, name: "Camarero" }]}
      onSaved={saved}
    />,
  );
  fireEvent.change(screen.getByLabelText("Correo de Google"), {
    target: { value: "new@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await screen.findByText(/Cuenta verificada encontrada/);
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Ana" },
  });
  fireEvent.change(screen.getByLabelText("Apellidos"), {
    target: { value: "Prueba" },
  });
  fireEvent.change(screen.getByLabelText("Puesto"), { target: { value: "7" } });
  fireEvent.change(screen.getByLabelText("Acceso"), {
    target: { value: "kitchen" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar empleado" }));
  await screen.findByText(/Empleado añadido/);
  expect(JSON.parse(fetcher.mock.calls[1]![1].body)).toEqual({
    email: "new@example.com",
    firstName: "Ana",
    lastName: "Prueba",
    positionId: 7,
    role: "kitchen",
  });
  expect(saved).toHaveBeenCalledOnce();
});
it("invalidates a found account when the email changes and handles unavailable accounts", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ email: "new@example.com" }),
    })
    .mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ message: "not found" }),
    });
  vi.stubGlobal("fetch", fetcher);
  render(<EnrollEmployee positions={[]} onSaved={vi.fn()} />);
  const input = screen.getByLabelText("Correo de Google");
  fireEvent.change(input, { target: { value: "new@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await screen.findByText(/Cuenta verificada encontrada/);
  fireEvent.change(input, { target: { value: "other@example.com" } });
  expect(
    screen.queryByRole("button", { name: "Guardar empleado" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No hay una cuenta Google verificada",
    ),
  );
});
