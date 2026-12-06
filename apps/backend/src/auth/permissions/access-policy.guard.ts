import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { PanelRole } from "../auth-context.service";
import { AuthOriginGuard } from "../guard/auth-origin.guard";
import { SESSION_COOKIE_NAME } from "../session/session-cookie";
import { PUBLIC_ROUTE, STAFF_ROLES } from "./access-policy";
import { StaffAccessService } from "./staff-access.service";
@Injectable()
export class AccessPolicyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: StaffAccessService,
    private readonly origin: AuthOriginGuard,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Sockets authenticate separately at handshake, every action and every delivery.
    if (context.getType() !== "http") return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, targets))
      return true;
    const response = context.switchToHttp().getResponse();
    response.setHeader("Cache-Control", "no-store");
    const request = context.switchToHttp().getRequest();
    const staff = await this.access.fromToken(
      request.cookies?.[SESSION_COOKIE_NAME],
    );
    const roles = this.reflector.getAllAndOverride<PanelRole[]>(
      STAFF_ROLES,
      targets,
    );
    // Routes without a declared policy remain closed, including future controllers.
    if (!roles?.includes(staff.role))
      throw new ForbiddenException("Insufficient permissions");
    this.origin.canActivate(context);
    request.staff = staff;
    return true;
  }
}
