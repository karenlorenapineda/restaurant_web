import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { AuthPage } from "../pages/AuthPage";
import { BackendEmployeePanel } from "../pages/BackendEmployeePanel";
import { App } from "../App";
import { setLocale } from "../i18n";
const customer = { id: "7", email: "ana@example.test", staff: null };
const staff = {
  ...customer,
  staff: {
    employeeId: 31,
    restaurantId: 1,
    name: "Ana García",
    role: "cocina",
    roleLabel: "Cocinero",
  },
};
const response = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: vi.fn().mockResolvedValue(body),
});
beforeEach(() => {
  setLocale("es");
  localStorage.clear();
  window.history.replaceState({}, "", "/entrar");
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  setLocale("es");
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.history.replaceState({}, "", "/");
});
function page(mode: "login" | "register" | "account" = "login") {
  return render(
    <AuthProvider>
      <AuthPage
        mode={mode}
        navigate={(path, event) => {
          event.preventDefault();
          window.history.pushState({}, "", path);
        }}
      />
    </AuthProvider>,
  );
}
async function ready() {
  await waitFor(() =>
    expect(screen.queryByText("Comprobando sesión…")).not.toBeInTheDocument(),
  );
}
function fill() {
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: " Ana@Example.test " },
  });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "A long password for tests!" },
  });
}
it("verifies the cookie session after login and sends credentials only to the auth endpoint", async () => {
  let authenticated = false;
  const fetch = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/auth/login") {
      authenticated = true;
      return response({ id: "7", email: customer.email });
    }
    return response(
      authenticated ? customer : { message: "Authentication required" },
      authenticated ? 200 : 401,
    );
  });
  vi.stubGlobal("fetch", fetch);
  page();
  await ready();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  expect(
    await screen.findByRole("heading", { name: "Tu cuenta" }),
  ).toBeInTheDocument();
  const call = fetch.mock.calls.find(([url]) => url === "/api/auth/login")!;
  expect(JSON.parse(String(call[1]?.body))).toEqual({
    email: customer.email,
    password: "A long password for tests!",
  });
  expect(call[1]?.credentials).toBe("same-origin");
  expect(call[1]?.cache).toBe("no-store");
  expect(
    fetch.mock.calls.filter(([url]) => url === "/api/auth/session"),
  ).toHaveLength(2);
  expect(JSON.stringify(localStorage)).not.toContain("ana@example.test");
  expect(JSON.stringify(localStorage)).not.toContain("password");
});
it("does not claim login success when the secure session cookie is missing", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/auth/login"
        ? response({ id: "7", email: customer.email })
        : response({}, 401),
    ),
  );
  page();
  await ready();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo mantener la sesión",
  );
  expect(screen.queryByText("Sesión iniciada")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Contraseña")).toHaveValue("");
});
it.each([
  [401, "Correo o contraseña incorrectos."],
  [409, "Ya existe una cuenta"],
  [503, "No se pudo conectar"],
])(
  "shows a translated error for %s and retains only the email",
  async (status, message) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/auth/login"
          ? response({ message: "backend detail" }, status)
          : response({}, 401),
      ),
    );
    page();
    await ready();
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Correo electrónico")).toHaveValue(
      "Ana@Example.test",
    );
  },
);
it("rejects invalid registration and a mismatched confirmation before making a write", async () => {
  const fetch = vi.fn(async () => response({}, 401));
  vi.stubGlobal("fetch", fetch);
  page("register");
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
  expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  fill();
  fireEvent.change(screen.getByLabelText("Repetir contraseña"), {
    target: { value: "Different password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
  expect(screen.getByText("Las contraseñas no coinciden.")).toBeInTheDocument();
  expect(
    fetch.mock.calls.filter(
      (call) =>
        (call as unknown as [string, RequestInit])[1]?.method === "POST",
    ),
  ).toHaveLength(0);
});
it("submits registration once and never sends the password confirmation", async () => {
  let finish!: (value: unknown) => void;
  let done = false;
  const fetch = vi.fn((url: string, _options?: RequestInit) =>
    url === "/api/auth/register"
      ? new Promise((resolve) => {
          finish = resolve;
        })
      : Promise.resolve(response(done ? customer : {}, done ? 200 : 401)),
  );
  vi.stubGlobal("fetch", fetch);
  page("register");
  await ready();
  fill();
  fireEvent.change(screen.getByLabelText("Repetir contraseña"), {
    target: { value: "A long password for tests!" },
  });
  const submit = screen.getByRole("button", { name: "Crear cuenta" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(
    fetch.mock.calls.filter(([url]) => url === "/api/auth/register"),
  ).toHaveLength(1);
  const call = fetch.mock.calls.find(([url]) => url === "/api/auth/register")!;
  expect(Object.keys(JSON.parse(String(call[1]?.body))).sort()).toEqual([
    "email",
    "password",
  ]);
  await act(async () => {
    done = true;
    finish(response({ id: "7", email: customer.email }, 201));
  });
  expect(await screen.findByText("Sesión iniciada")).toBeInTheDocument();
});
it("restores a session and accepts a 204 logout without parsing JSON", async () => {
  const noContent = response(undefined, 204);
  let ended = false;
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/auth/logout") {
      ended = true;
      return noContent;
    }
    return response(ended ? {} : customer, ended ? 401 : 200);
  });
  vi.stubGlobal("fetch", fetch);
  page("account");
  expect(await screen.findByText(customer.email)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  expect(
    await screen.findByRole("heading", { name: "Accede a tu cuenta" }),
  ).toBeInTheDocument();
  expect(noContent.json).not.toHaveBeenCalled();
  expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
});
it("retains the signed-in state when server logout fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/auth/logout" ? response({}, 503) : response(customer),
    ),
  );
  page("account");
  await screen.findByText(customer.email);
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo cerrar la sesión",
  );
  expect(screen.getByText(customer.email)).toBeInTheDocument();
});
it("clears an expired session when the tab regains focus", async () => {
  let expired = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response(expired ? {} : customer, expired ? 401 : 200)),
  );
  page("account");
  await screen.findByText(customer.email);
  expired = true;
  fireEvent.focus(window);
  expect(
    await screen.findByRole("heading", { name: "Accede a tu cuenta" }),
  ).toBeInTheDocument();
  expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
});
it.each([null, customer])(
  "does not request business data for an anonymous or customer session",
  async (session) => {
    const fetch = vi.fn(async (_url: string) =>
      response(session ?? {}, session ? 200 : 401),
    );
    vi.stubGlobal("fetch", fetch);
    render(
      <AuthProvider>
        <BackendEmployeePanel />
      </AuthProvider>,
    );
    await screen.findByRole("heading", {
      name: session
        ? "Esta cuenta no tiene acceso al panel de empleados."
        : "Accede a tu cuenta",
    });
    expect(
      fetch.mock.calls.every(([url]) =>
        ["/api/auth/session", "/api/auth/providers"].includes(url),
      ),
    ).toBe(true);
    expect(
      screen.queryByText("Vista de administrador"),
    ).not.toBeInTheDocument();
  },
);
it("uses the authenticated staff identity without a runtime role selector", async () => {
  const fetch = vi.fn(async (url: string) =>
    url === "/api/auth/session" ? response(staff) : response([]),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <AuthProvider>
      <BackendEmployeePanel />
    </AuthProvider>,
  );
  expect(
    await screen.findByRole("heading", { name: "Ana García", level: 1 }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Vista de administrador/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Empleados" }),
  ).not.toBeInTheDocument();
});
describe.each([
  ["es", "Accede a tu cuenta", "Correo electrónico", "Contraseña"],
  ["en", "Sign in to your account", "Email address", "Password"],
  ["pt", "Aceda à sua conta", "Endereço de email", "Palavra-passe"],
] as const)("auth form in %s", (locale, title, email, password) => {
  it("renders labels in the selected language", async () => {
    setLocale(locale);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => response({}, 401)),
    );
    page();
    await screen.findByLabelText(email);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.getByLabelText(password)).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });
});
it("preserves entered values when switching languages", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({}, 401)),
  );
  page();
  await ready();
  fill();
  act(() => setLocale("en"));
  expect(screen.getByLabelText("Email address")).toHaveValue(
    "Ana@Example.test",
  );
  expect(screen.getByLabelText("Password")).toHaveValue(
    "A long password for tests!",
  );
});
it("opens sign-in and account from the app navigation", async () => {
  vi.stubEnv("VITE_DATA_MODE", "api");
  let done = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url === "/api/auth/login") {
        done = true;
        return response({ id: "7", email: customer.email });
      }
      if (url === "/api/auth/session")
        return response(done ? customer : {}, done ? 200 : 401);
      return response({ status: "ok", services: { database: "up" } });
    }),
  );
  window.history.replaceState({}, "", "/");
  render(<App />);
  fireEvent.click(screen.getByRole("link", { name: "EMPLEADOS" }));
  await ready();
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByText("Sesión iniciada");
  expect(window.location.pathname).toBe("/cuenta");
  expect(screen.getByRole("link", { name: "EMPLEADOS" })).toHaveAttribute(
    "href",
    "/cuenta",
  );
});

it("opens notifications inside the employee panel and keeps old links working", async () => {
  vi.stubEnv("VITE_DATA_MODE", "api");
  window.history.replaceState({}, "", "/empleados");
  const fetch = vi.fn(async (url: string) => {
    if (url === "/api/auth/session") return response(staff);
    if (url === "/api/health")
      return response({ status: "ok", services: { database: "up" } });
    if (url === "/api/notifications")
      return response({ items: [], unread: 0, next: null });
    return response([]);
  });
  vi.stubGlobal("fetch", fetch);
  render(<App />);

  const notifications = await screen.findByRole("button", {
    name: "Notificaciones",
  });
  expect(screen.queryByRole("link", { name: "Notificaciones" })).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url === "/api/notifications")).toBe(
    false,
  );
  fireEvent.click(notifications);

  expect(window.location.pathname).toBe("/empleados/notificaciones");
  expect(notifications).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText("Panel de empleados")).toBeVisible();
  expect(
    await screen.findByText("Todavía no tienes notificaciones."),
  ).toBeVisible();
  expect(screen.getAllByRole("button", { name: "Actualizar" })).toHaveLength(1);

  fireEvent.click(screen.getByRole("button", { name: "Insumos" }));
  expect(window.location.pathname).toBe("/empleados");
  expect(screen.queryByRole("region", { name: "Notificaciones" })).toBeNull();

  act(() => {
    window.history.replaceState({}, "", "/notificaciones");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(
    await screen.findByRole("region", { name: "Notificaciones" }),
  ).toBeVisible();
  expect(screen.getByText("Panel de empleados")).toBeVisible();
});

it.each([null, customer])(
  "protects the notifications section with the employee panel session check",
  async (session) => {
    vi.stubEnv("VITE_DATA_MODE", "api");
    window.history.replaceState({}, "", "/empleados/notificaciones");
    const fetch = vi.fn(async (url: string) => {
      if (url === "/api/auth/session")
        return response(session ?? {}, session ? 200 : 401);
      if (url === "/api/health")
        return response({ status: "ok", services: { database: "up" } });
      return response([]);
    });
    vi.stubGlobal("fetch", fetch);
    render(<App />);

    expect(
      await screen.findByRole("heading", {
        name: session
          ? "Esta cuenta no tiene acceso al panel de empleados."
          : "Accede a tu cuenta",
      }),
    ).toBeVisible();
    expect(fetch.mock.calls.some(([url]) => url === "/api/notifications")).toBe(
      false,
    );
  },
);

it("fails closed on malformed staff context without requesting panel data", async () => {
  const fetch = vi.fn(async (_url: string) =>
    response({ ...staff, staff: { ...staff.staff, role: "superadmin" } }),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <AuthProvider>
      <BackendEmployeePanel />
    </AuthProvider>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo conectar",
  );
  expect(
    fetch.mock.calls.every(([url]) =>
      ["/api/auth/session", "/api/auth/providers"].includes(url),
    ),
  ).toBe(true);
});
it("does not restore an old session when a pending refresh finishes after logout", async () => {
  let finish!: (value: unknown) => void;
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url === "/api/auth/logout")
        return Promise.resolve(response(undefined, 204));
      calls++;
      if (calls === 2)
        return new Promise((resolve) => {
          finish = resolve;
        });
      return Promise.resolve(response(customer));
    }),
  );
  page("account");
  await screen.findByText(customer.email);
  fireEvent.focus(window);
  fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  await screen.findByRole("heading", { name: "Accede a tu cuenta" });
  await act(async () => finish(response(customer)));
  expect(screen.queryByText(customer.email)).not.toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Accede a tu cuenta" }),
  ).toBeInTheDocument();
});
it("opens the production panel only after verifying the real staff session", async () => {
  vi.stubEnv("DEV", false);
  vi.stubEnv("VITE_ENABLE_DEV_PANEL", "false");
  const fetch = vi.fn(async (url: string) =>
    response(url === "/api/auth/session" ? staff : []),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <AuthProvider>
      <BackendEmployeePanel />
    </AuthProvider>,
  );
  expect(
    await screen.findByRole("heading", { name: "Ana García" }),
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(
      fetch.mock.calls.some(([url]) => url === "/api/menu/management"),
    ).toBe(true),
  );
  expect(
    screen.queryByRole("combobox", { name: /rol/i }),
  ).not.toBeInTheDocument();
});
it("loads a read-only directory without requiring coworkers' private contact details", async () => {
  const fetch = vi.fn(async (url: string) =>
    response(
      url === "/api/auth/session"
        ? staff
        : url === "/api/employees"
          ? [
              {
                id: 31,
                userId: 7,
                restaurantId: 1,
                name: "Ana García",
                position: "Cocina",
                role: "Cocinero",
                active: true,
              },
            ]
          : [],
    ),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <AuthProvider>
      <BackendEmployeePanel />
    </AuthProvider>,
  );
  await screen.findByRole("heading", { name: "Ana García" });
  await waitFor(() =>
    expect(fetch.mock.calls.some(([url]) => url === "/api/employees")).toBe(
      true,
    ),
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeEnabled(),
  );
  expect(screen.queryByText("Invalid API response")).not.toBeInTheDocument();
});
