import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { GoogleSignIn } from "./GoogleSignIn";
import { redirectToGoogle } from "./oauthNavigation";
import { authCopy } from "./authCopy";
import { AuthPage } from "../pages/AuthPage";
import { AuthProvider } from "./AuthProvider";
import { setLocale } from "../i18n";
vi.mock("./oauthNavigation", () => ({ redirectToGoogle: vi.fn() }));
const response = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  headers: new Headers(),
  json: async () => body,
});
beforeEach(() => {
  vi.clearAllMocks();
  setLocale("es");
  window.history.replaceState({}, "", "/entrar");
});
afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("es");
});
it.each(["es", "en", "pt"] as const)(
  "starts Google in %s without sending password or user identifiers",
  async (locale) => {
    setLocale(locale);
    const fetch = vi.fn(async (url: string) =>
      response(
        url === "/api/auth/providers"
          ? { google: true }
          : {
              url: "https://accounts.google.com/o/oauth2/v2/auth?state=public",
            },
      ),
    );
    vi.stubGlobal("fetch", fetch);
    render(<GoogleSignIn />);
    fireEvent.click(
      await screen.findByRole("button", { name: authCopy[locale].google }),
    );
    await waitFor(() =>
      expect(redirectToGoogle).toHaveBeenCalledWith(
        expect.stringContaining("https://accounts.google.com/"),
      ),
    );
    const call = fetch.mock.calls.find(
      ([url]) => url === "/api/auth/google/start",
    )!;
    expect(
      JSON.parse(String((call as unknown as [string, RequestInit])[1].body)),
    ).toEqual({});
  },
);
it("hides Google when no application is configured", async () => {
  const fetch = vi.fn(async () => response({ google: false }));
  vi.stubGlobal("fetch", fetch);
  render(<GoogleSignIn />);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
it("does not follow an old response after leaving the page", async () => {
  let finish!: (value: unknown) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url === "/api/auth/providers"
        ? Promise.resolve(response({ google: true }))
        : new Promise((resolve) => {
            finish = resolve;
          }),
    ),
  );
  const view = render(<GoogleSignIn />);
  fireEvent.click(
    await screen.findByRole("button", { name: authCopy.es.google }),
  );
  view.unmount();
  await act(async () =>
    finish(response({ url: "https://accounts.google.com/auth" })),
  );
  expect(redirectToGoogle).not.toHaveBeenCalled();
});
it.each(
  (["es", "en", "pt"] as const).flatMap((locale) =>
    ["cancelled", "existing", "expired", "unavailable", "failed"].map(
      (status) => ({ locale, status }),
    ),
  ),
)(
  "shows translated callback result $status in $locale and removes it from the address",
  async ({ locale, status }) => {
    setLocale(locale);
    window.history.replaceState({}, "", "/entrar?oauth=" + status);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/auth/providers"
          ? response({ google: false })
          : response({}, 401),
      ),
    );
    render(
      <AuthProvider>
        <AuthPage mode="login" navigate={vi.fn()} />
      </AuthProvider>,
    );
    const copy = authCopy[locale];
    const messages: Record<string, string> = {
      cancelled: copy.oauthCancelled,
      existing: copy.oauthExisting,
      expired: copy.oauthExpired,
      unavailable: copy.oauthUnavailable,
      failed: copy.oauthFailed,
    };
    expect(await screen.findByRole("alert")).toHaveTextContent(
      messages[status]!,
    );
    expect(window.location.search).toBe("");
  },
);

it("prevents duplicate starts while waiting for the provider URL", async () => {
  let finish!: (value: unknown) => void;
  const fetch = vi.fn((url: string) =>
    url === "/api/auth/providers"
      ? Promise.resolve(response({ google: true }))
      : new Promise((resolve) => {
          finish = resolve;
        }),
  );
  vi.stubGlobal("fetch", fetch);
  render(<GoogleSignIn />);
  const button = await screen.findByRole("button", {
    name: authCopy.es.google,
  });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(
    fetch.mock.calls.filter(([url]) => url === "/api/auth/google/start"),
  ).toHaveLength(1);
  await act(async () =>
    finish(response({ url: "https://accounts.google.com/auth" })),
  );
});
it("keeps sign-in on this page when Google is unavailable", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      response(
        url === "/api/auth/providers"
          ? { google: true }
          : { message: "unavailable" },
        url === "/api/auth/providers" ? 200 : 503,
      ),
    ),
  );
  render(<GoogleSignIn />);
  fireEvent.click(
    await screen.findByRole("button", { name: authCopy.es.google }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    authCopy.es.oauthFailed,
  );
  expect(redirectToGoogle).not.toHaveBeenCalled();
});

it("allows starting again after returning from Google with browser Back", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      response(
        url === "/api/auth/providers"
          ? { google: true }
          : { url: "https://accounts.google.com/auth" },
      ),
    ),
  );
  render(<GoogleSignIn />);
  const button = await screen.findByRole("button", {
    name: authCopy.es.google,
  });
  fireEvent.click(button);
  await waitFor(() => expect(redirectToGoogle).toHaveBeenCalledTimes(1));
  expect(button).toBeDisabled();
  const restored = new Event("pageshow");
  Object.defineProperty(restored, "persisted", { value: true });
  fireEvent(window, restored);
  expect(button).toBeEnabled();
  fireEvent.click(button);
  await waitFor(() => expect(redirectToGoogle).toHaveBeenCalledTimes(2));
});
