import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EnrollEmployee } from "./EnrollEmployee";
import { setLocale } from "../../i18n";
beforeEach(() => setLocale("es"));
afterEach(() => vi.unstubAllGlobals());
it("enrolls a password account and shows when its email is unverified", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ email: "new@example.com", emailVerified: false }),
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
  fireEvent.change(screen.getByLabelText("Correo de la cuenta"), {
    target: { value: "new@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await screen.findByText(/Cuenta encontrada/);
  expect(screen.getByText(/Correo sin verificar/)).toBeVisible();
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
      json: async () => ({ email: "new@example.com", emailVerified: true }),
    })
    .mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ message: "not found" }),
    });
  vi.stubGlobal("fetch", fetcher);
  render(<EnrollEmployee positions={[]} onSaved={vi.fn()} />);
  const input = screen.getByLabelText("Correo de la cuenta");
  fireEvent.change(input, { target: { value: "new@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await screen.findByText(/Cuenta encontrada/);
  expect(screen.queryByText(/Correo sin verificar/)).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: "other@example.com" } });
  expect(
    screen.queryByRole("button", { name: "Guardar empleado" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Buscar cuenta" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "No hay una cuenta activa disponible",
    ),
  );
});
