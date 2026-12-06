import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { AuthContextService } from "../auth/auth-context.service";
import { AuthOriginGuard } from "../auth/guard/auth-origin.guard";
import {
  AuthenticatedRequest,
  SessionAuthGuard,
} from "../auth/guard/session-auth.guard";
import { PublicRoute } from "../auth/permissions/access-policy";
import { PrismaService } from "../database/prisma.service";

class NotificationPageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  before?: number;
}
const PAGE_SIZE = 25;

// Active customer accounts can see their own notifications as well as employees.
@PublicRoute()
@UseGuards(SessionAuthGuard, AuthOriginGuard)
@Controller("notifications")
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthContextService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async list(
    @Req() request: AuthenticatedRequest,
    @Query() query: NotificationPageQuery,
  ) {
    const userId = Number((await this.auth.getSession(request.auth.userId)).id);
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: {
          userId,
          ...(query.before ? { id: { lt: query.before } } : {}),
        },
        orderBy: { id: "desc" },
        take: PAGE_SIZE + 1,
        select: { id: true, actionType: true, isRead: true, createdAt: true },
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    const items = rows.slice(0, PAGE_SIZE);
    return {
      items,
      unread,
      next: rows.length > PAGE_SIZE ? items.at(-1)!.id : null,
    };
  }

  @Patch("read-all")
  async readAll(@Req() request: AuthenticatedRequest) {
    const userId = Number((await this.auth.getSession(request.auth.userId)).id);
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return {
      unread: await this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    };
  }

  @Patch(":id/read")
  async read(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseIntPipe) id: number,
  ) {
    const userId = Number((await this.auth.getSession(request.auth.userId)).id);
    if (id < 1 || id > 2147483647) throw new NotFoundException();
    const result = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { isRead: true },
    });
    if (!result.count) throw new NotFoundException();
    return {
      unread: await this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    };
  }
}
