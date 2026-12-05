import { SetMetadata } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

export const NOTIFICATION_EVENT = Symbol("notification event");
type Action = "created" | "updated" | "deleted";
type Resource =
  | "account"
  | "profile"
  | "employee"
  | "menu"
  | "inventory"
  | "supply"
  | "recipe"
  | "order"
  | "friendship"
  | "message";
export type NotificationEvent =
  | `${Resource}.${Action}`
  | "friendship.accepted"
  | "friendship.rejected"
  | "friendship.received";
export const NotifyOnSuccess = (event: NotificationEvent) =>
  SetMetadata(NOTIFICATION_EVENT, event);

export async function createNotification(
  db: Pick<Prisma.TransactionClient, "notification">,
  userId: number,
  event: NotificationEvent,
) {
  await db.notification.create({
    data: { userId, actionType: event, message: event },
  });
}
