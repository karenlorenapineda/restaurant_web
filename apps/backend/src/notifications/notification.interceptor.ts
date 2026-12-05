import { Injectable, Logger } from "@nestjs/common";
import type {
  CallHandler,
  ExecutionContext,
  NestInterceptor,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { concatMap } from "rxjs";
import { PrismaService } from "../database/prisma.service";
import type { StaffSession } from "../auth/permissions/access-policy";
import { createNotification, NOTIFICATION_EVENT } from "./notification-events";
import type { NotificationEvent } from "./notification-events";

@Injectable()
export class NotificationInterceptor implements NestInterceptor {
  private readonly logger = new Logger(NotificationInterceptor.name);
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== "http") return next.handle();
    const event = this.reflector.get<NotificationEvent | undefined>(
      NOTIFICATION_EVENT,
      context.getHandler(),
    );
    const staff = context
      .switchToHttp()
      .getRequest<{ staff?: StaffSession }>().staff;
    if (!event || !staff) return next.handle();
    // These are confirmations of work already committed by the domain service.
    // A failed confirmation must not make the client retry a successful write.
    return next.handle().pipe(
      concatMap(async (result: unknown) => {
        try {
          await createNotification(this.prisma, staff.userId, event);
        } catch {
          this.logger.error(`Could not record notification for ${event}`);
        }
        return result;
      }),
    );
  }
}
