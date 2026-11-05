import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { prismaUserId } from "./prisma-auth-id";
export type PanelRole = "admin" | "cocina" | "empleado";
// View selection only. Endpoint authorization is a separate, pending integration.
export function panelRole(
  systemKey: string | null,
  name: string,
): PanelRole | null {
  const key = (systemKey ?? name).trim().toLowerCase();
  if (["admin", "administrator", "administrador"].includes(key)) return "admin";
  if (["kitchen", "cocina", "cocinero"].includes(key)) return "cocina";
  if (["staff", "empleado", "camarero", "waiter"].includes(key))
    return "empleado";
  return null;
}
@Injectable()
export class AuthContextService {
  constructor(private readonly prisma: PrismaService) {}
  async getSession(userId: string) {
    const id = prismaUserId(userId);
    if (id === null) throw new UnauthorizedException("Authentication required");
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        isActive: true,
        role: { select: { name: true, systemKey: true } },
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            isActive: true,
            restaurantId: true,
            restaurant: { select: { isActive: true } },
          },
        },
      },
    });
    if (!user?.isActive)
      throw new UnauthorizedException("Authentication required");
    const role = panelRole(user.role.systemKey, user.role.name);
    const employee = user.employee;
    return {
      id: String(user.id),
      email: user.email,
      staff:
        employee?.isActive && employee.restaurant.isActive && role
          ? {
              employeeId: employee.id,
              restaurantId: employee.restaurantId,
              role,
              roleLabel: user.role.name,
              name: `${employee.firstName} ${employee.lastName}`,
            }
          : null,
    };
  }
}
