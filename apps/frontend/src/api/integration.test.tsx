import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderPage } from "../pages/OrderPage";
import { MenuPage } from "../pages/MenuPage";
import { ConnectedEmployeePanel } from "../pages/BackendEmployeePanel";
import * as backendChat from "../features/BackendChat";
import type { EmployeeSession } from "../mocks/employeePanel";
const fixtureSession: EmployeeSession = {
  email: "admin@example.test",
  name: "Test admin",
  role: "admin",
  userId: 91,
  employeeId: 31,
  restaurantId: 1,
};
function BackendEmployeePanel({
  session = fixtureSession,
}: {
  session?: EmployeeSession;
}) {
  return (
    <ConnectedEmployeePanel
      key={session.role}
      session={session}
      onLogout={() => {}}
      navigate={(path, event) => {
        event.preventDefault();
        window.history.pushState({}, "", path);
      }}
    />
  );
}

import { setLocale } from "../i18n";
import { fetchMenu } from "./menu";
import { parseCop, request } from "./client";

const dish = {
  id: 10,
  name: "Pizza API",
  description: null,
  price: "$25.000,50 COP",
  available: true,
};
const response = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => value,
});
beforeEach(() => {
  vi.stubEnv("VITE_DATA_MODE", "api");
  setLocale("es");
  window.history.replaceState({}, "", "/pedido");
  window.localStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("backend integration", () => {
  it("normalizes nullable descriptions and retains real IDs and decimal prices", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(response([{ title: "Pizzas", items: [dish] }])),
    );
    const menu = await fetchMenu();
    expect(menu[0]?.items[0]).toMatchObject({
      id: 10,
      description: "",
      price: "$25.000,50 COP",
    });
    expect(parseCop(dish.price)).toBe(25000.5);
  });
  it("does not show demo dishes when the API is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    render(<MenuPage navigate={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo cargar la carta",
    );
    expect(screen.queryByText("Entrada criolla")).not.toBeInTheDocument();
  });
  it("submits once with real IDs, uses the server total and does not persist an order locally", async () => {
    let resolveSave!: (value: unknown) => void;
    const fetch = vi.fn().mockImplementation((url: string) =>
      url === "/api/menu"
        ? Promise.resolve(response([{ title: "Pizzas", items: [dish] }]))
        : new Promise((resolve) => {
            resolveSave = resolve;
          }),
    );
    vi.stubGlobal("fetch", fetch);
    render(<OrderPage navigate={vi.fn()} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Añadir Pizza API" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Continuar con datos" }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Ana" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Teléfono" }), {
      target: { value: "600123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Revisar pedido" }));
    expect(
      screen.queryByRole("textbox", { name: "Número de tarjeta" }),
    ).not.toBeInTheDocument();
    const submit = screen.getByRole("button", { name: "Enviar pedido" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(submit).toBeDisabled();
    const writes = fetch.mock.calls.filter(
      ([url]) => url === "/api/orders/online",
    );
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]![1].body)).toEqual({
      type: "takeaway",
      customerName: "Ana",
      customerPhone: "600123456",
      items: [{ itemId: 10, quantity: 1 }],
    });
    await act(async () =>
      resolveSave(
        response(
          {
            id: 81,
            total: "19999.50",
            orderDate: "2026-10-24T12:00:00Z",
            status: "queued",
          },
          201,
        ),
      ),
    );
    expect(
      await screen.findByText("Pedido enviado al restaurante"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Total:\s*\$19\.999,5 COP/)).toBeInTheDocument();
    expect(window.localStorage.getItem("picasso-online-orders")).toBeNull();
  });
  it("propagates validation messages and the HTTP status", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response(
            { message: ["name is required", "unitId must be positive"] },
            400,
          ),
        ),
    );
    await expect(
      request("supplies", { method: "POST", body: {} }),
    ).rejects.toMatchObject({
      status: 400,
      message: "name is required · unitId must be positive",
    });
  });

  function panelFetch(status = 200) {
    const orders = [
      {
        id: 50,
        customer: "Ana",
        status: "queued",
        total: "$25.000 COP",
        tableOrLocation: "Para llevar",
        customerPhone: "600987654",
        items: [],
      },
    ];
    return vi
      .fn()
      .mockImplementation(async (url: string, options?: RequestInit) => {
        if (options?.method === "PATCH")
          return response(
            { message: "The order status has already changed" },
            status,
          );
        const values: Record<string, unknown> = {
          "/api/managed-users": [
            {
              id: 91,
              employeeId: 31,
              email: "sara@example.test",
              firstName: "Sara",
              lastName: "API",
              phone: "600123456",
              positionId: 8,
              position: "Cocina",
              active: true,
              employeeActive: true,
              role: "empleado",
              deletedAt: null,
              protectedAdmin: false,
            },
          ],
          "/api/employees/positions": [{ id: 8, name: "Cocina" }],
          "/api/tables": [{ id: 42, tableNumber: "Terraza 7", capacity: 4 }],
          "/api/categories": [{ id: 2, name: "Pizzas" }],
          "/api/units": [
            {
              id: 7,
              name: "Gramos",
              abbreviation: "g",
              type: "weight",
              baseFactor: "1",
            },
          ],
          "/api/supplies": [
            {
              id: 5,
              name: "Harina",
              const: "$1.500 COP",
              stock: "20",
              threshold: "2",
              unit: "g",
            },
          ],
          "/api/menu/management": [
            {
              ...dish,
              description: "",
              category: "Pizzas",
              active: true,
              featured: false,
              showImage: false,
              recipe: null,
            },
          ],
          "/api/employees": [
            {
              id: 31,
              userId: 91,
              firstName: "Sara",
              lastName: "API",
              name: "Sara API",
              phone: "600123456",
              email: "sara@example.test",
              positionId: 8,
              position: "Cocina",
              restaurantId: 1,
              role: "Chef",
              active: true,
            },
          ],
          "/api/restaurant": [{ id: 1, name: "Picasso" }],
          "/api/orders": orders,
          "/api/recipes": {},
        };
        return response(values[url] ?? []);
      });
  }
  it.each(["admin", "empleado", "cocina"] as const)(
    "lets %s staff open the selected colleague chat and return to their profile",
    async (role) => {
      const chat = vi.spyOn(backendChat, "useBackendChat").mockReturnValue({
        messages: [],
        text: "",
        error: "",
        connected: true,
        loading: false,
        sending: false,
        send: vi.fn(),
        retry: vi.fn(),
        setText: vi.fn(),
      });
      const fetch = panelFetch();
      const base = fetch.getMockImplementation()!;
      fetch.mockImplementation(async (url: string, options?: RequestInit) => {
        if (url === "/api/employee-social/directory")
          return response([
            {
              userId: 91,
              employeeId: 31,
              name: "Sara API",
              position: "Sala",
              role: "Sala",
              relationship: "self",
            },
            {
              userId: 92,
              employeeId: 32,
              name: "First colleague",
              position: "Sala",
              role: "Sala",
              relationship: "none",
            },
            {
              userId: 93,
              employeeId: 33,
              name: "Chosen colleague",
              position: "Sala",
              role: "Sala",
              relationship: "friends",
            },
          ]);
        if (url === "/api/employees") {
          const original = await base(url, options);
          return response([
            ...(await original.json()),
            ...[92, 93].map((userId) => ({
              id: userId - 60,
              userId,
              name: userId === 92 ? "First colleague" : "Chosen colleague",
              active: true,
              position: "Sala",
              role: "Sala",
            })),
          ]);
        }
        return base(url, options);
      });
      vi.stubGlobal("fetch", fetch);
      render(<BackendEmployeePanel session={{ ...fixtureSession, role }} />);
      const section = screen.getByRole("button", { name: "Equipo y amigos" });
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Actualizar" }),
        ).toBeEnabled(),
      );
      fireEvent.click(section);
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Ver perfil: Chosen colleague",
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Abrir chat" }));
      expect(chat).toHaveBeenLastCalledWith({ senderId: 91, receiverId: 93 });
      fireEvent.click(
        screen.getByRole("button", { name: "Ver perfil: Chosen colleague" }),
      );
      expect(
        await within(
          screen.getByRole("region", { name: "Perfil del empleado" }),
        ).findByRole("heading", { name: "Chosen colleague" }),
      ).toBeVisible();
    },
  );
  it("shows the customer phone on saved API orders", async () => {
    vi.stubGlobal("fetch", panelFetch());
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    expect(await screen.findByText(/600987654/)).toBeInTheDocument();
  });
  it("maps stock display fields to numeric PATCH fields and keeps the unit ID", async () => {
    const fetch = panelFetch();
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Insumos" }));
    await screen.findByDisplayValue("Harina");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Stock" }), {
      target: { value: "12.5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url, options]) =>
            url === "/api/supplies/5" && options.method === "PATCH",
        ),
      ).toBe(true),
    );
    const call = fetch.mock.calls.find(
      ([url, options]) =>
        url === "/api/supplies/5" && options.method === "PATCH",
    )!;
    expect(JSON.parse(call[1].body)).toEqual({
      name: "Harina",
      unitId: 7,
      unitCost: 1500,
      currentStock: 12.5,
      minimumStock: 2,
    });
  });
  it("keeps validation errors in the section where the edit was made", async () => {
    vi.stubGlobal("fetch", panelFetch());
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Insumos" }));
    await screen.findByDisplayValue("Harina");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Stock" }), {
      target: { value: "-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    const message = (await screen.findByRole("alert")).textContent;
    expect(message).toContain("Invalid quantity");

    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Insumos" }));
    expect(screen.getByRole("alert")).toHaveTextContent(message!);
    expect(screen.getByRole("spinbutton", { name: "Stock" })).toHaveValue(-1);
  });
  it("offers only legal transitions and preserves the displayed order on a 409", async () => {
    vi.stubGlobal("fetch", panelFetch(409));
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    await screen.findByText("Ana");

    expect(
      screen.queryByRole("button", { name: "Entregado" }),
    ).not.toBeInTheDocument();
    const state = screen.getByRole("combobox", { name: "Estado" });
    expect(
      within(state)
        .getAllByRole("option")
        .map((option) => option.getAttribute("value")),
    ).toEqual(["queued", "preparing", "cancelled"]);
    fireEvent.change(state, { target: { value: "preparing" } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already changed",
    );
    expect(screen.getByRole("combobox", { name: "Estado" })).toHaveValue(
      "queued",
    );
  });
  it("lets kitchen staff mark a preparing order as ready", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    let status = "preparing";
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/orders")
        return response([
          {
            id: 50,
            customer: "Ana",
            status,
            items: [],
            tableOrLocation: "Para llevar",
            total: "$25.000 COP",
          },
        ]);
      if (url === "/api/orders/50/status" && options?.method === "PATCH") {
        ({ status } = JSON.parse(options.body as string));
        return response({ id: 50, status });
      }
      return base(url, options);
    });
    vi.stubGlobal("fetch", fetch);
    render(
      <BackendEmployeePanel session={{ ...fixtureSession, role: "cocina" }} />,
    );
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Marcar como listo" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Estado" })).toHaveValue(
        "ready",
      ),
    );
  });

  it("moves a dragged order only to an allowed column", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    let status = "queued";
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/orders")
        return response([
          {
            id: 50,
            customer: "Ana",
            status,
            items: [],
            tableOrLocation: "Para llevar",
            total: "$25.000 COP",
          },
        ]);
      if (url === "/api/orders/50/status" && options?.method === "PATCH") {
        ({ status } = JSON.parse(options.body as string));
        return response({ id: 50, status });
      }
      return base(url, options);
    });
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));

    const card = screen.getByRole("button", { name: /\bAna\b/ });
    const ready = screen.getByRole("region", { name: "Listo" });
    const preparing = screen.getByRole("region", { name: "Preparando" });
    const dataTransfer = {
      setData: vi.fn(),
      effectAllowed: "",
      dropEffect: "",
    };
    fireEvent.dragStart(card, { dataTransfer });
    expect(card).toHaveAttribute("aria-pressed", "true");
    expect(fireEvent.dragOver(ready, { dataTransfer })).toBe(true);
    fireEvent.drop(ready, { dataTransfer });
    expect(
      fetch.mock.calls.some(([, options]) => options?.method === "PATCH"),
    ).toBe(false);
    expect(fireEvent.dragOver(preparing, { dataTransfer })).toBe(false);
    fireEvent.drop(preparing, { dataTransfer });
    expect(
      await within(preparing).findByRole("button", { name: /Ana/ }),
    ).toBeVisible();
    expect(
      fetch.mock.calls.filter(([, options]) => options?.method === "PATCH"),
    ).toHaveLength(1);
  });

  it("lets an administrator permanently delete a cancelled order after confirmation", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    let deleted = false;
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/orders")
        return response(
          deleted
            ? []
            : [
                {
                  id: 50,
                  customer: "Ana",
                  status: "cancelled",
                  items: [],
                  tableOrLocation: "Para llevar",
                  total: "$25.000 COP",
                },
              ],
        );
      if (url === "/api/orders/50" && options?.method === "DELETE") {
        deleted = true;
        return response(undefined, 204);
      }
      return base(url, options);
    });
    const confirm = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    const remove = await screen.findByRole("button", {
      name: "Borrar pedido definitivamente",
    });
    fireEvent.click(remove);
    expect(
      fetch.mock.calls.some(([, options]) => options?.method === "DELETE"),
    ).toBe(false);
    fireEvent.click(remove);
    await waitFor(() =>
      expect(screen.queryByText("Ana")).not.toBeInTheDocument(),
    );
    expect(deleted).toBe(true);
    confirm.mockRestore();
  });

  it("uses the authenticated role view and keeps stock read-only for service staff", async () => {
    const fetch = panelFetch();
    vi.stubGlobal("fetch", fetch);
    const view = render(
      <BackendEmployeePanel
        session={{ ...fixtureSession, role: "empleado" }}
      />,
    );
    expect(await screen.findByDisplayValue("Harina")).toHaveAttribute(
      "readonly",
    );
    expect(
      screen.queryByRole("button", { name: "Empleados" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Guardar cambios" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Preview role")).not.toBeInTheDocument();
    view.rerender(
      <BackendEmployeePanel session={{ ...fixtureSession, role: "cocina" }} />,
    );
    expect(await screen.findByDisplayValue("Pizza API")).toHaveAttribute(
      "readonly",
    );
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    expect(
      screen.queryByRole("button", { name: "Anadir pedido" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Estado" })).not.toBeDisabled();
  });
  it("edits employee fields with the real record ID and does not invent role writes", async () => {
    const fetch = panelFetch();
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Empleados" }));
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Gestionar cuenta: sara@example.test",
      }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Ana" },
    });
    expect(
      screen.queryByRole("textbox", { name: "Correo de acceso" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar datos" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url, options]) =>
            url === "/api/managed-users/91" && options?.method === "PATCH",
        ),
      ).toBe(true),
    );
    const call = fetch.mock.calls.find(
      ([url, options]) =>
        url === "/api/managed-users/91" && options?.method === "PATCH",
    )!;
    expect(JSON.parse(call[1].body)).toEqual({
      firstName: "Ana",
      lastName: "API",
      phone: "600123456",
      positionId: 8,
    });
  });
  it("keeps an unsent order after an API failure and never edits saved quantities", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) =>
      options?.method === "POST"
        ? response({ message: "Stock conflict" }, 409)
        : base(url, options),
    );
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    expect(
      screen.queryByRole("spinbutton", { name: /Cantidad/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Anadir pedido" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Cliente" }), {
      target: { value: "Mesa API" },
    });
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Cantidad Pizza API" }),
      { target: { value: "2" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Stock conflict",
    );
    expect(screen.getByRole("textbox", { name: "Cliente" })).toHaveValue(
      "Mesa API",
    );
    expect(
      screen.getByRole("spinbutton", { name: "Cantidad Pizza API" }),
    ).toHaveValue(2);
    const call = fetch.mock.calls.find(
      ([url, options]) => url === "/api/orders" && options?.method === "POST",
    )!;
    expect(JSON.parse(call[1].body)).toEqual({
      type: "takeaway",
      customerName: "Mesa API",
      items: [{ itemId: 10, quantity: 2 }],
    });
  });
  it("uses category and recipe IDs when saving the original dish form", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/recipes" && options?.method === "GET")
        return response({
          "10": {
            itemId: 10,
            name: "Pizza API",
            recipe: null,
            ingredients: [
              {
                id: 71,
                ingredientId: 5,
                unitId: 7,
                quantity: "2",
                supplyName: "Harina",
                unit: "g",
              },
            ],
          },
        });
      return base(url, options);
    });
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Pizza guardada" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url, options]) =>
            url === "/api/menu/10" && options?.method === "PATCH",
        ),
      ).toBe(true),
    );
    const call = fetch.mock.calls.find(
      ([url, options]) => url === "/api/menu/10" && options?.method === "PATCH",
    )!;
    expect(JSON.parse(call[1].body)).toMatchObject({
      name: "Pizza guardada",
      price: 25000.5,
      categoryId: 2,
      ingredients: [{ id: 71, ingredientId: 5, unitId: 7, quantity: 2 }],
    });
  });
  it("searches and paginates API dishes while preserving filters across languages", async () => {
    const items = Array.from({ length: 8 }, (_, index) => ({
      ...dish,
      id: 101 + index,
      name: `Plato API ${index + 1}`,
      description: "Limón fresco",
      price: `$${index + 1}.000,50 COP`,
    }));
    const fetch = vi
      .fn()
      .mockResolvedValue(response([{ title: "Pizzas", items }]));
    vi.stubGlobal("fetch", fetch);
    render(<MenuPage navigate={vi.fn()} />);
    await screen.findByRole("img", { name: "Plato API 1" });
    expect(screen.getAllByRole("img")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(
      screen.getByRole("img", { name: "Plato API 8" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Buscar platos"), {
      target: { value: "limon" },
    });
    expect(screen.getByText("Página 1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Más filtros" }));
    fireEvent.change(screen.getByLabelText("Precio mínimo (COP)"), {
      target: { value: "3000.5" },
    });
    fireEvent.change(screen.getByLabelText("Precio máximo (COP)"), {
      target: { value: "6000.5" },
    });
    fireEvent.change(screen.getByLabelText("Ordenar por"), {
      target: { value: "price-desc" },
    });
    expect(
      screen.getAllByRole("img").map((image) => image.getAttribute("alt")),
    ).toEqual(["Plato API 6", "Plato API 5", "Plato API 4", "Plato API 3"]);
    act(() => setLocale("en"));
    expect(screen.getByLabelText("Search dishes")).toHaveValue("limon");
    expect(screen.getByLabelText("Minimum price (COP)")).toHaveValue(3000.5);
    act(() => setLocale("pt"));
    expect(screen.getByLabelText("Pesquisar pratos")).toHaveValue("limon");
    expect(screen.getAllByRole("img")).toHaveLength(4);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("combines connected panel search and availability without losing an edited draft", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/menu/management" && options?.method === "GET") {
        return response(
          Array.from({ length: 8 }, (_, index) => ({
            ...dish,
            id: 101 + index,
            name: `Plato API ${index + 1}`,
            description: "Limón fresco",
            category: "Pizzas",
            categoryId: 2,
            active: index !== 7,
            featured: false,
            showImage: false,
            recipe: null,
          })),
        );
      }
      return base(url, options);
    });
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Plato API 1");
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "My draft" },
    });
    fireEvent.change(screen.getByLabelText("Buscar platos"), {
      target: { value: "limon" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Más filtros" }));
    fireEvent.change(screen.getByLabelText("Disponibilidad"), {
      target: { value: "unavailable" },
    });
    expect(screen.getByText("Plato API 8")).toBeInTheDocument();
    expect(screen.queryByText("Plato API 1")).not.toBeInTheDocument();
    act(() => setLocale("en"));
    expect(screen.getByLabelText("Availability")).toHaveValue("unavailable");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue(
      "My draft",
    );
    act(() => setLocale("pt"));
    expect(screen.getByLabelText("Pesquisar pratos")).toHaveValue("limon");
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue(
      "My draft",
    );
    expect(
      fetch.mock.calls.every(([, options]) => options?.method === "GET"),
    ).toBe(true);
  });
  it("selects a position by name and submits its ID without changing account data", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) =>
      url === "/api/employees/positions"
        ? response([
            { id: 8, name: "Cocina" },
            { id: 91, name: "Sala" },
          ])
        : base(url, options),
    );
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Empleados" }));
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Gestionar cuenta: sara@example.test",
      }),
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Puesto" }), {
      target: { value: "91" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar datos" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url, options]) =>
            url === "/api/managed-users/91" && options?.method === "PATCH",
        ),
      ).toBe(true),
    );
    const call = fetch.mock.calls.find(
      ([url, options]) =>
        url === "/api/managed-users/91" && options?.method === "PATCH",
    )!;
    expect(JSON.parse(call[1].body)).toEqual({
      firstName: "Sara",
      lastName: "API",
      phone: "600123456",
      positionId: 91,
    });
  });
  it("shows table labels and submits the actual table ID for dine-in orders", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) =>
      options?.method === "POST"
        ? response(
            {
              id: 77,
              total: "25000.50",
              status: "queued",
              orderDate: "2026-11-01T12:00:00Z",
            },
            201,
          )
        : base(url, options),
    );
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(screen.getByRole("button", { name: "Anadir pedido" }));
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Cantidad Pizza API" }),
      { target: { value: "1" } },
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), {
      target: { value: "dine_in" },
    });
    expect(
      screen.getByRole("option", { name: "Terraza 7 · 4 plazas" }),
    ).toHaveValue("42");
    fireEvent.change(screen.getByRole("combobox", { name: "Mesa" }), {
      target: { value: "42" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url, options]) =>
            url === "/api/orders" && options?.method === "POST",
        ),
      ).toBe(true),
    );
    const call = fetch.mock.calls.find(
      ([url, options]) => url === "/api/orders" && options?.method === "POST",
    )!;
    expect(JSON.parse(call[1].body)).toMatchObject({
      type: "dine_in",
      tableId: 42,
    });
  });
  it("adds and edits a table from the orders panel and refreshes the order selector", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    let tables: { id: number; tableNumber: string; capacity: number }[] = [];
    fetch.mockImplementation(async (url: string, options?: RequestInit) => {
      if (url === "/api/tables" && options?.method === "GET")
        return response(tables);
      if (
        (url === "/api/tables" && options?.method === "POST") ||
        (url === "/api/tables/42" && options?.method === "PATCH")
      ) {
        tables = [{ id: 42, ...JSON.parse(options.body as string) }];
        return response(tables[0]);
      }
      return base(url, options);
    });
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(screen.getByText("Gestionar mesas"));
    const number = screen.getByRole("textbox", { name: "Número de mesa" });
    const capacity = screen.getByRole("spinbutton", {
      name: "Capacidad de la mesa",
    });
    fireEvent.change(number, { target: { value: "M-07" } });
    fireEvent.change(capacity, { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir mesa" }));
    await screen.findByRole("option", { name: "M-07" });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Mesa que quieres editar" }),
      { target: { value: "42" } },
    );
    expect(capacity).toHaveValue(4);
    fireEvent.change(capacity, { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar mesa" }));
    const addOrder = screen.getByRole("button", { name: "Anadir pedido" });
    await waitFor(() => expect(addOrder).toBeEnabled());
    fireEvent.click(addOrder);
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), {
      target: { value: "dine_in" },
    });
    expect(screen.getByRole("option", { name: "M-07 · 6 plazas" })).toHaveValue(
      "42",
    );
  });
  it("prevents a dine-in order when the table catalog is empty", async () => {
    const fetch = panelFetch();
    const base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) =>
      url === "/api/tables" ? response([]) : base(url, options),
    );
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(screen.getByRole("button", { name: "Anadir pedido" }));
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Cantidad Pizza API" }),
      { target: { value: "1" } },
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), {
      target: { value: "dine_in" },
    });
    expect(screen.getByRole("combobox", { name: "Mesa" })).toBeDisabled();
    expect(screen.getByText("No hay mesas disponibles.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pedido" }));
    await screen.findByRole("alert");
    expect(
      fetch.mock.calls.some(([, options]) => options?.method === "POST"),
    ).toBe(false);
  });
  it("unifies employee data and permissions behind employee selection", async () => {
    const fetch = panelFetch(),
      base = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (url: string, options?: RequestInit) =>
      url === "/api/managed-users"
        ? response([
            {
              id: 123,
              employeeId: 11,
              email: "ana@example.test",
              firstName: "Ana",
              lastName: "Prueba",
              position: "Sala",
              positionId: 8,
              phone: "123",
              active: true,
              employeeActive: true,
              role: "empleado",
              deletedAt: null,
              protectedAdmin: false,
            },
          ])
        : base(url, options),
    );
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    expect(
      screen.queryByRole("button", { name: "Cuentas y permisos" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Empleados" }));
    expect(
      screen.getByRole("heading", { name: "Dar acceso a un empleado" }),
    ).toBeVisible();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Gestionar cuenta: ana@example.test",
      }),
    );
    expect(screen.getByLabelText("Teléfono")).toHaveValue("123");
    expect(screen.getByLabelText("Puesto")).toHaveValue("8");
    expect(
      screen.getByRole("button", { name: "Cambiar permisos" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Desactivar empleado" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Bloquear cuenta" }),
    ).toBeVisible();
  });
  it("retains the selected table ID when switching English and Portuguese", async () => {
    const fetch = panelFetch();
    vi.stubGlobal("fetch", fetch);
    render(<BackendEmployeePanel />);
    await screen.findByText("Pizza API");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(screen.getByRole("button", { name: "Anadir pedido" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Tipo" }), {
      target: { value: "dine_in" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Mesa" }), {
      target: { value: "42" },
    });
    act(() => setLocale("en"));
    expect(screen.getByRole("combobox", { name: "Table" })).toHaveValue("42");
    expect(
      screen.getByRole("option", { name: "Terraza 7 · 4 seats" }),
    ).toHaveValue("42");
    act(() => setLocale("pt"));
    expect(screen.getByRole("combobox", { name: "Mesa" })).toHaveValue("42");
    expect(
      screen.getByRole("option", { name: "Terraza 7 · 4 lugares" }),
    ).toHaveValue("42");
    expect(
      fetch.mock.calls.every(([, options]) => options?.method === "GET"),
    ).toBe(true);
  });
});
