import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ChatAccessService } from "./chat-access.service";
import { PrismaService } from "../database/prisma.service";
import { ChatService } from "./chat.service";
const staff = {
  userId: 30,
  employeeId: 20,
  restaurantId: 10,
  email: "staff@example.test",
  name: "Staff",
  roleLabel: "Sala",
  role: "empleado" as const,
};
describe("Conversation access", () => {
  const prisma = { employee: { findFirst: jest.fn() } },
    chat = { sendMessage: jest.fn(), getConversation: jest.fn() };
  const service = new ChatAccessService(
    prisma as unknown as PrismaService,
    chat as unknown as ChatService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.employee.findFirst.mockResolvedValue({
      user: { role: { systemKey: "staff", name: "Sala" } },
    });
  });
  it("derives the sender even if a direct caller supplies a forged sender", async () => {
    await service.send(staff, {
      receiverId: 40,
      message: "Hi",
      senderId: 999,
    } as any);
    expect(chat.sendMessage).toHaveBeenCalledWith({
      senderId: 30,
      receiverId: 40,
      message: "Hi",
    });
  });
  it("never reads a conversation between other people", async () => {
    await expect(service.conversation(staff, 40, 50)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(chat.getConversation).not.toHaveBeenCalled();
    expect(prisma.employee.findFirst).not.toHaveBeenCalled();
  });
  it.each(["missing", "foreign", "inactive"])(
    "rejects a %s peer before reading or writing messages",
    async () => {
      prisma.employee.findFirst.mockResolvedValue(null);
      await expect(
        service.send(staff, { receiverId: 40, message: "Hi" }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.conversation(staff, 40, 30)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(chat.sendMessage).not.toHaveBeenCalled();
      expect(chat.getConversation).not.toHaveBeenCalled();
    },
  );
  it("rejects an unknown staff role", async () => {
    prisma.employee.findFirst.mockResolvedValue({
      user: { role: { systemKey: null, name: "Gerente" } },
    });
    await expect(service.assertPeer(staff, 40)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it("allows a participant in either path order within their own restaurant", async () => {
    await service.conversation(staff, 40, 30);
    expect(chat.getConversation).toHaveBeenCalledWith(40, 30);
    expect(prisma.employee.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          restaurantId: 10,
          userId: 40,
          isActive: true,
          user: { isActive: true },
        }),
      }),
    );
  });
});
