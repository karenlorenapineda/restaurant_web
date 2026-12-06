const staff = {
  userId: 30,
  employeeId: 20,
  restaurantId: 10,
  email: "staff@example.test",
  name: "Test Staff",
  roleLabel: "Admin",
  role: "admin" as const,
};
import { Test, TestingModule } from "@nestjs/testing";
import { ChatController } from "./chat.controller";
import { ChatAccessService } from "./chat-access.service";

describe("ChatController", () => {
  let controller: ChatController;

  const chatServiceMock = {
    send: jest.fn(),
    conversation: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ChatController],
      providers: [{ provide: ChatAccessService, useValue: chatServiceMock }],
    }).compile();

    controller = module.get<ChatController>(ChatController);
  });

  describe("sendMessage", () => {
    it("passes the message data to the service and returns its result", async () => {
      const dto = {
        senderId: 1,
        receiverId: 2,
        message: "Hello",
      };
      const message = {
        id: 10,
        ...dto,
        sentAt: new Date("2026-10-16T12:00:00Z"),
      };

      chatServiceMock.send.mockResolvedValue(message);

      await expect(controller.sendMessage(dto, staff)).resolves.toEqual(
        message,
      );

      expect(chatServiceMock.send).toHaveBeenCalledTimes(1);
      expect(chatServiceMock.send).toHaveBeenCalledWith(staff, dto);
    });

    it("propagates service errors", async () => {
      const error = new Error("Message sending failed");
      chatServiceMock.send.mockRejectedValue(error);

      await expect(
        controller.sendMessage(
          {
            receiverId: 2,
            message: "Hello",
          },
          staff,
        ),
      ).rejects.toBe(error);
    });
  });

  describe("getConversation", () => {
    it("passes both user IDs and returns the conversation", async () => {
      const messages = [{ id: 10, message: "Hello" }];
      chatServiceMock.conversation.mockResolvedValue(messages);

      await expect(controller.getConversation(1, 2, staff)).resolves.toEqual(
        messages,
      );

      expect(chatServiceMock.conversation).toHaveBeenCalledTimes(1);
      expect(chatServiceMock.conversation).toHaveBeenCalledWith(staff, 1, 2);
    });

    it("returns an empty conversation", async () => {
      chatServiceMock.conversation.mockResolvedValue([]);

      await expect(controller.getConversation(1, 2, staff)).resolves.toEqual(
        [],
      );
    });

    it("propagates service errors", async () => {
      const error = new Error("Conversation retrieval failed");
      chatServiceMock.conversation.mockRejectedValue(error);

      await expect(controller.getConversation(1, 2, staff)).rejects.toBe(error);
    });
  });
});
