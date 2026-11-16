import { StaffAccessService } from "../../auth/permissions/staff-access.service";
import { assertSameOrigin } from "../../auth/guard/auth-origin.guard";
import { socketSessionCookie } from "../../chat/chat.gateway";
import { restaurantScope } from "../../auth/permissions/restaurant-scope";
import { ForbiddenException, HttpException } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { Namespace, Socket } from "socket.io";

import { AnalyticsSubscribeDto } from "../dto/subscribe-query.dto";
import {
  AnalyticsRealtimeService,
  DashboardSnapshot,
} from "./analytics-realtime.service";

export type SubscribeAck =
  | {
      status: "subscribed";
      room: string;
      refreshIntervalMs: number;
      snapshot: DashboardSnapshot;
    }
  | { status: "error"; message: string | string[] };

/**
 * Live dashboard over socket.io, namespace `/analytics`
 * (client: `io("<server>/analytics")`).
 *
 *   client -> "subscribe"   { from?, to?, restaurantId?, groupBy?, limit?, metric? }
 *             ack: { status: "subscribed", snapshot, ... } | { status: "error", message }
 *   server -> "analytics:update"   a new snapshot, only when the numbers changed
 *   client -> "refresh"     recompute now (ack: the snapshot)
 *   client -> "unsubscribe"
 *
 * Calling "subscribe" again with other filters replaces the previous one.
 *
 * Requires same-origin HTTPS and a current administrator session. Restaurant
 * scope is forced from the session and revalidated before every delivery.
 */
@WebSocketGateway({
  namespace: "analytics",
  cors: { origin: false },
})
export class AnalyticsGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly realtime: AnalyticsRealtimeService,
    private readonly access: StaffAccessService,
  ) {}

  afterInit(): void {
    this.server.use(async (client, next) => {
      try {
        await this.authorize(client);
        next();
      } catch {
        next(new Error("Authentication required"));
      }
    });
    this.realtime.setEmitter((room, event, payload) => {
      void this.deliver(room, event, payload);
    });
  }
  private async authorize(
    client: Pick<Socket, "handshake">,
    restaurantId?: number,
  ) {
    const headers = client.handshake.headers;
    assertSameOrigin({
      origin: headers.origin,
      host: headers.host,
      secFetchSite:
        typeof headers["sec-fetch-site"] === "string"
          ? headers["sec-fetch-site"]
          : undefined,
    });
    const user = await this.access.fromToken(
      socketSessionCookie(headers.cookie),
    );
    if (
      user.role !== "admin" ||
      (restaurantId !== undefined && user.restaurantId !== restaurantId)
    )
      throw new ForbiddenException("Administrator access required");
    return user;
  }
  private async deliver(
    room: string,
    event: string,
    payload: DashboardSnapshot,
  ) {
    try {
      const sockets = await this.server.in(room).fetchSockets();
      await Promise.all(
        sockets.map(async (socket) => {
          try {
            if (typeof socket.data.analyticsRestaurantId !== "number")
              throw Error("No subscription");
            await this.authorize(socket, socket.data.analyticsRestaurantId);
            socket.emit(event, payload);
          } catch {
            this.realtime.unsubscribe(socket.id);
            socket.disconnect(true);
          }
        }),
      );
    } catch {
      /* Delivery fails closed; no unvalidated room broadcast. */
    }
  }

  handleDisconnect(client: Socket): void {
    this.realtime.unsubscribe(client.id);
  }

  @SubscribeMessage("subscribe")
  async handleSubscribe(
    @MessageBody() body: unknown,
    @ConnectedSocket() client: Socket,
  ): Promise<SubscribeAck> {
    const dto = plainToInstance(AnalyticsSubscribeDto, body ?? {});
    const errors = await validate(dto, {
      forbidNonWhitelisted: true,
      whitelist: true,
    });

    if (errors.length > 0) {
      return {
        status: "error",
        message: errors.flatMap((e) => Object.values(e.constraints ?? {})),
      };
    }

    // Nothing is registered for a socket that is already gone: its disconnect
    // handler has run, so nobody would ever release the subscription.
    if (client.disconnected) {
      return { status: "error", message: "Socket disconnected" };
    }

    try {
      const user = await this.authorize(client);
      const scoped = restaurantScope(dto, user);
      const previous = this.roomOf(client);
      const { room, snapshot, requestVersion } = await this.realtime.subscribe(
        client.id,
        scoped,
      );

      // A later filter change or unsubscribe may have overtaken this query.
      if (!this.realtime.isCurrentRequest(client.id, requestVersion)) {
        return { status: "error", message: "Subscription request superseded" };
      }

      if (previous && previous !== room) {
        await client.leave(previous);
      }
      await client.join(room);

      // Recheck after socket operations, which are asynchronous. If a newer
      // request started meanwhile, do not leave this socket in the stale room.
      if (!this.realtime.isCurrentRequest(client.id, requestVersion)) {
        await client.leave(room);
        return { status: "error", message: "Subscription request superseded" };
      }

      // The socket may have dropped while it was joining the room.
      if (client.disconnected) {
        this.realtime.unsubscribe(client.id);
        return { status: "error", message: "Socket disconnected" };
      }

      await this.authorize(client, scoped.restaurantId);
      client.data.analyticsRestaurantId = scoped.restaurantId;
      return {
        status: "subscribed",
        room,
        refreshIntervalMs: this.realtime.refreshIntervalMs,
        snapshot,
      };
    } catch (error) {
      this.realtime.unsubscribe(client.id);
      return {
        status: "error",
        message:
          error instanceof HttpException
            ? error.message
            : "Could not subscribe to the live dashboard",
      };
    }
  }

  @SubscribeMessage("refresh")
  async handleRefresh(
    @ConnectedSocket() client: Socket,
  ): Promise<
    { status: "ok"; snapshot: DashboardSnapshot } | { status: "not_subscribed" }
  > {
    try {
      const expected = client.data.analyticsRestaurantId;
      if (typeof expected !== "number") return { status: "not_subscribed" };
      await this.authorize(client, expected);
      const snapshot = await this.realtime.refreshNow(client.id);
      await this.authorize(client, expected);
      return snapshot
        ? { status: "ok", snapshot }
        : { status: "not_subscribed" };
    } catch {
      this.realtime.unsubscribe(client.id);
      client.disconnect(true);
      return { status: "not_subscribed" };
    }
  }

  @SubscribeMessage("unsubscribe")
  async handleUnsubscribe(
    @ConnectedSocket() client: Socket,
  ): Promise<{ status: "unsubscribed" }> {
    const room = this.roomOf(client);
    delete client.data.analyticsRestaurantId;
    this.realtime.unsubscribe(client.id);
    if (room) {
      await client.leave(room);
    }

    return { status: "unsubscribed" };
  }

  /** The analytics room this socket is currently in, if any. */
  private roomOf(client: Socket): string | undefined {
    return [...client.rooms].find((room) => room.startsWith("analytics:"));
  }
}
