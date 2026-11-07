import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { AuthPage } from "../pages/AuthPage";
import { authCopy } from "./authCopy";
import { setLocale } from "../i18n";
import { ApiError, request } from "../api/client";
function response(body: unknown, status: number, retry?: string) {
  return {
    ok: status < 400,
    status,
    headers: new Headers(retry === undefined ? {} : { "Retry-After": retry }),
    json: async () => body,
  };
}
beforeEach(() => {
  setLocale("es");
  window.history.replaceState({}, "", "/entrar");
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setLocale("es");
});
async function page() {
  await act(async () => {
    render(
      <AuthProvider>
        <AuthPage
          mode="login"
          navigate={(_path, event) => event.preventDefault()}
        />
      </AuthProvider>,
    );
  });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: "ana@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "A valid test password!" },
  });
}
it.each(["es", "en", "pt"] as const)(
  "shows a translated cooldown in %s and prevents repeated submissions",
  async (locale) => {
    const fetch = vi.fn(async (url: string) =>
      url === "/api/auth/session"
        ? response({}, 401)
        : response({ message: "Too many authentication attempts" }, 429, "3"),
    );
    vi.stubGlobal("fetch", fetch);
    await page();
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    });
    act(() => setLocale(locale));
    expect(screen.getByRole("alert")).toHaveTextContent(
      authCopy[locale].rate.replace("{seconds}", "3"),
    );
    expect(
      screen.getByRole("button", { name: authCopy[locale].submitLogin }),
    ).toBeDisabled();
    await act(async () => {
      fireEvent.submit(
        screen
          .getByRole("button", { name: authCopy[locale].submitLogin })
          .closest("form")!,
      );
    });
    expect(
      fetch.mock.calls.filter(([url]) => url === "/api/auth/login"),
    ).toHaveLength(1);
    expect(screen.getByLabelText(authCopy[locale].email)).toHaveValue(
      "ana@example.test",
    );
    expect(screen.getByLabelText(authCopy[locale].password)).toHaveValue("");
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(
      screen.getByRole("button", { name: authCopy[locale].submitLogin }),
    ).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      fetch.mock.calls.filter(([url]) => url === "/api/auth/login"),
    ).toHaveLength(1);
  },
);
it.each([
  [undefined, 60],
  ["bad", 60],
  ["-1", 60],
  ["0", 1],
  ["99999", 3600],
  ["17", 17],
])("bounds Retry-After %s as %s seconds", async (header, expected) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => response({}, 429, header as string | undefined)),
  );
  let caught: unknown;
  try {
    await request("auth/login", { method: "POST" });
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ApiError);
  expect((caught as ApiError).retryAfterSeconds).toBe(expected);
});
