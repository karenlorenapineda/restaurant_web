import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import type { PanelRole } from "../auth-context.service";
export const PUBLIC_ROUTE = "auth:public";
export const STAFF_ROLES = "auth:staff-roles";
export const PublicRoute = () => SetMetadata(PUBLIC_ROUTE, true);
export const StaffRoles = (...roles: PanelRole[]) =>
  SetMetadata(STAFF_ROLES, roles);
export const AllStaff = () => StaffRoles("admin", "empleado", "cocina");
export interface StaffSession {
  userId: number;
  email: string;
  employeeId: number;
  restaurantId: number;
  role: PanelRole;
  roleLabel: string;
  name: string;
}
export const CurrentStaff = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): StaffSession => {
    const staff = ctx.switchToHttp().getRequest().staff;
    if (!staff) throw new UnauthorizedException("Authentication required");
    return staff;
  },
);
