import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import NotificationsPage from "./NotificationsPage";
import { setLocale } from "../i18n";
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "authenticated", user: { id: "2" } }),
}));
afterEach(() => vi.unstubAllGlobals());

it("lists personal notifications and marks an item and the remaining inbox as read", async () => {
  setLocale("es");
  const fetcher = vi.fn().mockImplementation(async (url, options) =>
    options.method === "GET"
      ? {
          ok: true,
          status: 200,
          json: async () => ({
            unread: 2,
            next: null,
            items: [
              {
                id: 8,
                actionType: "friendship.received",
                isRead: false,
                createdAt: "2026-12-06T00:00:00Z",
              },
              {
                id: 7,
                actionType: "profile.updated",
                isRead: false,
                createdAt: "2026-12-06T00:00:00Z",
              },
            ],
          }),
        }
      : {
          ok: true,
          status: 200,
          json: async () => ({ unread: url.endsWith("read-all") ? 0 : 3 }),
        },
  );
  vi.stubGlobal("fetch", fetcher);
  render(<NotificationsPage navigate={vi.fn()} />);
  const row = (await screen.findByText(/Nueva solicitud de amistad/)).closest(
    "li",
  )!;
  fireEvent.click(
    within(row).getByRole("button", { name: "Marcar como leída" }),
  );
  // Another session received new notifications while this page was open.
  await screen.findByText("Sin leer (3)");
  expect(fetcher).toHaveBeenCalledWith(
    "/api/notifications/8/read",
    expect.objectContaining({ method: "PATCH" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Marcar todas como leídas" }),
  );
  await screen.findByText("Sin leer (0)");
  expect(
    screen.queryByRole("button", { name: "Marcar como leída" }),
  ).not.toBeInTheDocument();
});
