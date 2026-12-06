import { ForbiddenException } from "@nestjs/common";
import type { StaffSession } from "./access-policy";
export function restaurantScope<T extends { restaurantId?: number }>(
  query: T,
  user: StaffSession,
): T {
  if (
    query.restaurantId !== undefined &&
    query.restaurantId !== user.restaurantId
  )
    throw new ForbiddenException("Cannot access another restaurant");
  return { ...query, restaurantId: user.restaurantId };
}
