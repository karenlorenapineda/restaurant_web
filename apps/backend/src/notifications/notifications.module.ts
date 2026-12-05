import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { AuthModule } from "../auth/auth.module";
import { NotificationInterceptor } from "./notification.interceptor";
import { NotificationsController } from "./notifications.controller";
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: NotificationInterceptor }],
})
export class NotificationsModule {}
