import { HttpException, UsePipes, ValidationPipe } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { StaffAccessService } from "../auth/permissions/staff-access.service";
import { assertSameOrigin } from "../auth/guard/auth-origin.guard";
import { SESSION_COOKIE_NAME } from "../auth/session/session-cookie";
import type { StaffSession } from "../auth/permissions/access-policy";
import { ChatAccessService } from "./chat-access.service";
import { SendMessageDto, JoinChatDto } from "./dto/send-message.dto";
export function socketSessionCookie(
  header: string | undefined,
): string | undefined {
  const matches = (header ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(SESSION_COOKIE_NAME + "="));
  if (matches.length !== 1) return undefined;
  try {
    return decodeURIComponent(
      matches[0]!.slice(SESSION_COOKIE_NAME.length + 1),
    );
  } catch {
    return undefined;
  }
}
@WebSocketGateway({ cors: { origin: false } })
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: () => new WsException("Invalid chat data"),
  }),
)
export class ChatGateway implements OnGatewayInit {
  @WebSocketServer() server: Server;
  constructor(
    private readonly chat: ChatAccessService,
    private readonly access: StaffAccessService,
  ) {}
  afterInit(server: Server) {
    server.use(async (client, next) => {
      try {
        await this.principal(client);
        next();
      } catch {
        next(new Error("Authentication required"));
      }
    });
  }
  private async principal(
    client: Pick<Socket, "handshake">,
  ): Promise<StaffSession> {
    const headers = client.handshake.headers;
    assertSameOrigin({
      origin: headers.origin,
      host: headers.host,
      secFetchSite:
        typeof headers["sec-fetch-site"] === "string"
          ? headers["sec-fetch-site"]
          : undefined,
    });
    return this.access.fromToken(socketSessionCookie(headers.cookie));
  }
  private async authorized(client: Socket) {
    try {
      return await this.principal(client);
    } catch {
      client.disconnect(true);
      throw new WsException("Authentication required");
    }
  }
  @SubscribeMessage("join")
  async handleJoin(
    @MessageBody() dto: JoinChatDto,
    @ConnectedSocket() client: Socket,
  ) {
    const user = await this.authorized(client);
    if (dto.userId !== user.userId)
      throw new WsException("Cannot join another user room");
    const room = `user_${user.userId}`;
    await client.join(room);
    return { status: "joined", room };
  }
  @SubscribeMessage("sendMessage")
  async handleSendMessage(
    @MessageBody() dto: SendMessageDto,
    @ConnectedSocket() client: Socket,
  ) {
    const user = await this.authorized(client);
    const message = await this.chat.send(user, dto).catch((error: unknown) => {
      if (error instanceof HttpException) throw new WsException(error.message);
      throw error;
    });
    // A room membership can outlive logout, expiry or a restaurant/role change.
    // Revalidate each destination immediately before delivering any private data.
    const recipients = await this.server
      .in(`user_${dto.receiverId}`)
      .fetchSockets();
    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          const target = await this.principal(recipient);
          if (
            target.userId !== dto.receiverId ||
            target.restaurantId !== user.restaurantId
          ) {
            recipient.disconnect(true);
            return;
          }
          await this.chat.assertPeer(target, user.userId);
          recipient.emit("newMessage", message);
        } catch {
          recipient.disconnect(true);
        }
      }),
    );
    return message;
  }
}
