import {
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthContextService } from "../auth-context.service";
import { AuthSessionService } from "../session/auth-session.service";
import type { StaffSession } from "./access-policy";
@Injectable()
export class StaffAccessService {
  constructor(
    private readonly sessions: AuthSessionService,
    private readonly context: AuthContextService,
  ) {}
  async fromToken(token: unknown): Promise<StaffSession> {
    if (typeof token !== "string" || !token)
      throw new UnauthorizedException("Authentication required");
    const id = await this.sessions.resolveUserId(token);
    if (!id) throw new UnauthorizedException("Authentication required");
    const user = await this.context.getSession(id);
    if (!user.staff)
      throw new ForbiddenException("Active staff access required");
    return { userId: Number(user.id), email: user.email, ...user.staff };
  }
}
