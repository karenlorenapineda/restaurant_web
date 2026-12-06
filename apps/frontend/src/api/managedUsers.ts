import { ApiError, request } from "./client";
export interface ManagedUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  employeeActive: boolean;
  employeeId: number;
  position: string;
  positionId?: number;
  phone?: string | null;
  hireDate?: string;
  birthDate?: string | null;
  role: "admin" | "empleado" | "cocina" | null;
  deletedAt: string | null;
  protectedAdmin: boolean;
}
export async function listManagedUsers(signal?: AbortSignal) {
  const data = await request<unknown>("managed-users", { signal });
  if (
    !Array.isArray(data) ||
    !data.every(
      (r) =>
        r &&
        Number.isSafeInteger(r.id) &&
        r.id > 0 &&
        Number.isSafeInteger(r.employeeId) &&
        r.employeeId > 0 &&
        ["email", "firstName", "lastName", "position"].every(
          (k) => typeof r[k] === "string",
        ) &&
        ["active", "employeeActive", "protectedAdmin"].every(
          (k) => typeof r[k] === "boolean",
        ) &&
        ["admin", "empleado", "cocina", null].includes(r.role) &&
        (r.deletedAt === null || typeof r.deletedAt === "string"),
    )
  )
    throw new ApiError(502, "Invalid accounts");
  return data as ManagedUser[];
}
