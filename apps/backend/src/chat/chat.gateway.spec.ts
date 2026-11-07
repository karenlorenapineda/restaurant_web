import { NotFoundException } from "@nestjs/common";
import { WsException } from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { ChatGateway, socketSessionCookie } from "./chat.gateway";
import { ChatAccessService } from "./chat-access.service";
import { StaffAccessService } from "../auth/permissions/staff-access.service";
const staff = {
  userId: 1,
  employeeId: 10,
  restaurantId: 20,
  email: "a@example.test",
  name: "Staff",
  roleLabel: "Sala",
  role: "empleado" as const,
};
function client(cookie = "sender") {
  return {
    handshake: {
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        cookie: "picasso_session=" + cookie,
      },
    },
    join: jest.fn(),
    disconnect: jest.fn(),
    emit: jest.fn(),
  } as unknown as Socket;
}
describe("Authenticated chat gateway", () => {
  const chat = { send: jest.fn(), assertPeer: jest.fn() },
    access = { fromToken: jest.fn() };
  const recipient = client("recipient");
  const fetchSockets = jest.fn(),
    inRoom = jest.fn();
  let gateway: ChatGateway;
  beforeEach(() => {
    jest.resetAllMocks();
    access.fromToken.mockImplementation(async (token) =>
      token === "recipient" ? { ...staff, userId: 2 } : staff,
    );
    gateway = new ChatGateway(
      chat as unknown as ChatAccessService,
      access as unknown as StaffAccessService,
    );
    fetchSockets.mockResolvedValue([recipient]);
    inRoom.mockReturnValue({ fetchSockets });
    gateway.server = { in: inRoom } as unknown as Server;
  });
  it("joins only its own verified room", async () => {
    const socket = client();
    await expect(gateway.handleJoin({ userId: 1 }, socket)).resolves.toEqual({
      status: "joined",
      room: "user_1",
    });
    expect(socket.join).toHaveBeenCalledWith("user_1");
  });
  it("rejects joining someone else even with a valid session", async () => {
    const socket = client();
    await expect(
      gateway.handleJoin({ userId: 2 }, socket),
    ).rejects.toBeInstanceOf(WsException);
    expect(socket.join).not.toHaveBeenCalled();
  });
  it("persists then delivers to a freshly authorized recipient", async () => {
    const dto = { receiverId: 2, message: "Hello" },
      message = { id: 1, senderId: 1, ...dto };
    chat.send.mockResolvedValue(message);
    await expect(gateway.handleSendMessage(dto, client())).resolves.toEqual(
      message,
    );
    expect(chat.send).toHaveBeenCalledWith(staff, dto);
    expect(inRoom).toHaveBeenCalledWith("user_2");
    expect(chat.assertPeer).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 2 }),
      1,
    );
    expect(recipient.emit).toHaveBeenCalledWith("newMessage", message);
  });
  it("never delivers to a socket that logged out while still joined", async () => {
    chat.send.mockResolvedValue({ id: 1 });
    access.fromToken.mockImplementation(async (token) => {
      if (token === "recipient") throw new Error("Revoked");
      return staff;
    });
    await gateway.handleSendMessage(
      { receiverId: 2, message: "Hello" },
      client(),
    );
    expect(recipient.emit).not.toHaveBeenCalled();
    expect(recipient.disconnect).toHaveBeenCalledWith(true);
  });
  it("never delivers after a recipient changes restaurant", async () => {
    access.fromToken.mockImplementation(async (token) =>
      token === "recipient"
        ? { ...staff, userId: 2, restaurantId: 999 }
        : staff,
    );
    chat.send.mockResolvedValue({ id: 1 });
    await gateway.handleSendMessage({ receiverId: 2, message: "Hi" }, client());
    expect(recipient.emit).not.toHaveBeenCalled();
  });
  it("rejects expired sessions on each new action", async () => {
    access.fromToken.mockRejectedValue(new Error("Expired"));
    const socket = client();
    await expect(
      gateway.handleSendMessage({ receiverId: 2, message: "Hi" }, socket),
    ).rejects.toBeInstanceOf(WsException);
    expect(chat.send).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });
  it("returns a chat error for a forbidden peer without saving or delivering", async () => {
    chat.send.mockRejectedValue(
      new NotFoundException("Conversation unavailable"),
    );
    await expect(
      gateway.handleSendMessage({ receiverId: 99, message: "Hi" }, client()),
    ).rejects.toBeInstanceOf(WsException);
    expect(inRoom).not.toHaveBeenCalled();
  });
  it("does not emit when persistence fails", async () => {
    chat.send.mockRejectedValue(new Error("Write failed"));
    await expect(
      gateway.handleSendMessage({ receiverId: 2, message: "Hi" }, client()),
    ).rejects.toThrow("Write failed");
    expect(inRoom).not.toHaveBeenCalled();
  });
  it("rejects a cross-origin handshake even with a cookie", async () => {
    const socket = client();
    socket.handshake.headers.origin = "https://foreign.example";
    let middleware: any;
    gateway.afterInit({
      use: (fn) => {
        middleware = fn;
      },
    } as Server);
    const next = jest.fn();
    await middleware(socket, next);
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(access.fromToken).not.toHaveBeenCalled();
  });
  it.each([
    undefined,
    "",
    "other=x",
    "picasso_session=%ZZ",
    "picasso_session=a; picasso_session=b",
  ])("rejects malformed session cookies: %s", (cookie) =>
    expect(socketSessionCookie(cookie)).toBeUndefined(),
  );
});
