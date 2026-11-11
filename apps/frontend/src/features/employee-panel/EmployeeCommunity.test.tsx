import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmployeeCommunity } from "./EmployeeCommunity";
import { setLocale } from "../../i18n";
import type { EmployeeProfile, Relationship } from "../../api/employeeSocial";
const person = (
  userId: number,
  name: string,
  relationship: Relationship,
): EmployeeProfile => ({
  userId,
  employeeId: userId + 100,
  name,
  relationship,
  position: "Camarero",
  role: "Sala",
});
const self = person(1, "Ana", "self");
const response = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => value,
});
let people: EmployeeProfile[];
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  setLocale("es");
  people = [self, person(2, "Bruno", "none")];
  fetchMock = vi.fn().mockImplementation(async (_url, options) => {
    if (options.method === "GET") return response(people);
    return response({}, options.method === "DELETE" ? 204 : 200);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
const renderCommunity = (onOpenChat = vi.fn()) =>
  render(
    <EmployeeCommunity
      currentUserId={1}
      initialProfileUserId={2}
      onOpenChat={onOpenChat}
    />,
  );
describe("Employee community", () => {
  it("shows a colleague profile and opens the chat using the user ID", async () => {
    const open = vi.fn();
    renderCommunity(open);
    const profile = screen.getByRole("region", { name: "Perfil del empleado" });
    expect(
      await within(profile).findByRole("heading", { name: "Bruno" }),
    ).toBeVisible();
    expect(within(profile).getByText("Camarero")).toBeVisible();
    fireEvent.click(
      within(profile).getByRole("button", { name: "Abrir chat" }),
    );
    expect(open).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole("button", { name: "Ver perfil: Ana" }));
    expect(within(profile).queryByRole("button")).not.toBeInTheDocument();
  });
  it("sends a request once, reloads persisted state and supports cancellation", async () => {
    renderCommunity();
    const add = await screen.findByRole("button", { name: "Añadir amigo" });
    people = [self, person(2, "Bruno", "outgoing")];
    fireEvent.click(add);
    fireEvent.click(add);
    const cancel = await screen.findByRole("button", {
      name: "Cancelar solicitud",
    });
    expect(
      fetchMock.mock.calls.filter(([, options]) => options.method === "POST"),
    ).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/employee-social/friends/2",
      expect.objectContaining({ method: "POST", credentials: "same-origin" }),
    );
    people = [self, person(2, "Bruno", "none")];
    fireEvent.click(cancel);
    expect(
      await screen.findByRole("button", { name: "Añadir amigo" }),
    ).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/employee-social/friends/2",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
  it("accepts received requests and shows the friend list", async () => {
    people = [self, person(2, "Bruno", "incoming")];
    renderCommunity();
    const accept = await screen.findByRole("button", {
      name: "Aceptar solicitud",
    });
    people = [self, person(2, "Bruno", "friends")];
    fireEvent.click(accept);
    expect(
      await screen.findByRole("button", { name: "Eliminar amigo" }),
    ).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/employee-social/friends/2/accept",
      expect.objectContaining({ method: "PATCH" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Amigos (1)" }));
    expect(
      screen.getByRole("button", { name: "Ver perfil: Bruno" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Ver perfil: Ana" }),
    ).not.toBeInTheDocument();
  });
  it("rejects a request and removes an accepted friend", async () => {
    people = [self, person(2, "Bruno", "incoming")];
    renderCommunity();
    fireEvent.click(
      await screen.findByRole("button", { name: "Rechazar solicitud" }),
    );
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/employee-social/friends/2/reject",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    people = [self, person(2, "Bruno", "friends")];
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Actualizar" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    const remove = await screen.findByRole("button", {
      name: "Eliminar amigo",
    });
    people = [self, person(2, "Bruno", "none")];
    fireEvent.click(remove);
    expect(
      await screen.findByRole("button", { name: "Añadir amigo" }),
    ).toBeVisible();
  });
  it("keeps the last state when a write fails and allows retry", async () => {
    renderCommunity();
    const add = await screen.findByRole("button", { name: "Añadir amigo" });
    fetchMock.mockResolvedValueOnce(response({ message: "Conflict" }, 409));
    fireEvent.click(add);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.getByRole("button", { name: "Añadir amigo" })).toBeEnabled();
    expect(screen.queryByText("Solicitud enviada")).not.toBeInTheDocument();
  });
  it("rejects malformed API data and offers refresh", async () => {
    fetchMock.mockResolvedValueOnce(response([{ userId: 2 }]));
    renderCommunity();
    expect(await screen.findByRole("alert")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }));
    expect(
      await screen.findByRole("button", { name: "Añadir amigo" }),
    ).toBeVisible();
  });
  it("discards a directory response after unmount", async () => {
    let finish!: (value: unknown) => void;
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const view = renderCommunity();
    view.unmount();
    await act(async () => finish(response(people)));
    expect(screen.queryByText("Bruno")).not.toBeInTheDocument();
  });
  it("translates the section while preserving the selected profile", async () => {
    renderCommunity();
    await screen.findByRole("button", { name: "Añadir amigo" });
    act(() => setLocale("en"));
    expect(screen.getByRole("button", { name: "Add friend" })).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Employee profile" }),
    ).toHaveTextContent("Bruno");
    act(() => setLocale("pt"));
    expect(
      screen.getByRole("button", { name: "Adicionar amigo" }),
    ).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Perfil do funcionário" }),
    ).toHaveTextContent("Bruno");
  });
});
