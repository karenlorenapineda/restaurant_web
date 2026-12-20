import { ApiError, request } from "./client";
export interface AuthSession {
  id: string;
  email: string;
  staff: null | {
    employeeId: number;
    restaurantId: number;
    name: string;
    roleLabel: string;
    role: "admin" | "empleado" | "cocina";
  };
}
const id = (value: unknown) =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value > 0 &&
  value <= 2147483647;
export function parseSession(value: unknown): AuthSession {
  if (!value || typeof value !== "object")
    throw new ApiError(502, "Invalid session response");
  const user = value as AuthSession;
  if (
    typeof user.id !== "string" ||
    !/^[1-9]\d*$/.test(user.id) ||
    Number(user.id) > 2147483647 ||
    typeof user.email !== "string" ||
    !user.email ||
    !(
      user.staff === null ||
      (user.staff &&
        id(user.staff.employeeId) &&
        id(user.staff.restaurantId) &&
        typeof user.staff.name === "string" &&
        typeof user.staff.roleLabel === "string" &&
        ["admin", "empleado", "cocina"].includes(user.staff.role))
    )
  )
    throw new ApiError(502, "Invalid session response");
  return {
    id: user.id,
    email: user.email,
    staff: user.staff
      ? {
          employeeId: user.staff.employeeId,
          restaurantId: user.staff.restaurantId,
          name: user.staff.name,
          role: user.staff.role,
          roleLabel: user.staff.roleLabel,
        }
      : null,
  };
}
export async function fetchSession(
  signal?: AbortSignal,
): Promise<AuthSession | null> {
  try {
    const session = await request<unknown>("auth/session", { signal });
    return session === undefined ? null : parseSession(session);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}
export async function authenticate(
  mode: "login" | "register",
  email: string,
  password: string,
) {
  await request("auth/" + mode, {
    method: "POST",
    body: { email: email.trim().toLowerCase(), password },
  });
  const session = await fetchSession();
  if (!session) throw new ApiError(428, "Session cookie unavailable");
  return session;
}
export function endSession() {
  return request<void>("auth/logout", { method: "POST" });
}
