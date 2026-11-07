import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { panelRole } from "../auth/auth-context.service";
import type { StaffSession } from "../auth/permissions/access-policy";
import { ChatService } from "./chat.service";
import { SendMessageDto } from "./dto/send-message.dto";
@Injectable()
export class ChatAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
  ) {}
  async assertPeer(user: StaffSession, peerId: number) {
    const peer = await this.prisma.employee.findFirst({
      where: {
        userId: peerId,
        restaurantId: user.restaurantId,
        isActive: true,
        user: { isActive: true },
        restaurant: { isActive: true },
      },
      select: {
        user: { select: { role: { select: { systemKey: true, name: true } } } },
      },
    });
    if (!peer || !panelRole(peer.user.role.systemKey, peer.user.role.name))
      throw new NotFoundException("Conversation unavailable");
  }
  async send(user: StaffSession, dto: SendMessageDto) {
    await this.assertPeer(user, dto.receiverId);
    // Sender always comes from the authenticated principal, never the request body.
    return this.chat.sendMessage({
      receiverId: dto.receiverId,
      message: dto.message,
      senderId: user.userId,
    });
  }
  async conversation(user: StaffSession, userA: number, userB: number) {
    if (userA !== user.userId && userB !== user.userId)
      throw new ForbiddenException("Not a conversation participant");
    await this.assertPeer(user, userA === user.userId ? userB : userA);
    return this.chat.getConversation(userA, userB);
  }
}
