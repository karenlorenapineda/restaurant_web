import { ApiError, request } from "./client";

export type Relationship =
  "self" | "none" | "incoming" | "outgoing" | "friends";
export interface EmployeeProfile {
  userId: number;
  employeeId: number;
  name: string;
  position: string;
  role: string;
  relationship: Relationship;
  online?: boolean;
  avatarUrl?: string | null;
}
export function isEmployeeAvatarUrl(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\/api\/employee-social\/profiles\/[1-9][0-9]*\/avatar\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(png|jpg|gif|webp)$/.test(
      value,
    )
  );
}

export async function fetchEmployeeDirectory(signal?: AbortSignal) {
  const value = await request<unknown>("employee-social/directory", { signal });
  if (
    !Array.isArray(value) ||
    !value.every(
      (row) =>
        row &&
        Number.isSafeInteger(row.userId) &&
        row.userId > 0 &&
        Number.isSafeInteger(row.employeeId) &&
        row.employeeId > 0 &&
        [row.name, row.position, row.role].every(
          (text) => typeof text === "string",
        ) &&
        ["self", "none", "incoming", "outgoing", "friends"].includes(
          row.relationship,
        ) &&
        (row.avatarUrl == null || isEmployeeAvatarUrl(row.avatarUrl)) &&
        (row.online === undefined ||
          (row.relationship === "friends" && typeof row.online === "boolean")),
    )
  )
    throw new ApiError(502, "Invalid employee directory");
  return value as EmployeeProfile[];
}
export type FriendshipAction = "request" | "accept" | "reject" | "remove";
export function changeFriendship(userId: number, action: FriendshipAction) {
  return request(
    `employee-social/friends/${userId}${action === "accept" || action === "reject" ? `/${action}` : ""}`,
    {
      method:
        action === "request"
          ? "POST"
          : action === "remove"
            ? "DELETE"
            : "PATCH",
    },
  );
}

export function markEmployeePresent(signal: AbortSignal) {
  return request<void>("employee-social/me/presence", {
    method: "POST",
    signal,
  });
}
