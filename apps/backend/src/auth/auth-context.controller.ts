import { PublicRoute } from "./permissions/access-policy";
import { Controller, Get, Header, HttpStatus, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthContextService } from "./auth-context.service";
import { AuthSessionService } from "./session/auth-session.service";
import { SESSION_COOKIE_NAME } from "./session/session-cookie";
@PublicRoute()
@Controller("auth")
export class AuthContextController {
  constructor(
    private readonly context: AuthContextService,
    private readonly sessions: AuthSessionService,
  ) {}
  @Header("Cache-Control", "no-store")
  @Get("session")
  async session(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token: unknown = request.cookies?.[SESSION_COOKIE_NAME];
    const userId =
      typeof token === "string" && token
        ? await this.sessions.resolveUserId(token)
        : null;
    if (!userId) {
      response.status(HttpStatus.NO_CONTENT);
      return;
    }
    return this.context.getSession(userId);
  }
}
