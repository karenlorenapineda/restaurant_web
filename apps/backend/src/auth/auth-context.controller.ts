import { PublicRoute } from "./permissions/access-policy";
import { Header } from "@nestjs/common";
import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { AuthContextService } from "./auth-context.service";
import {
  AuthenticatedRequest,
  SessionAuthGuard,
} from "./guard/session-auth.guard";
@PublicRoute()
@Controller("auth")
export class AuthContextController {
  constructor(private readonly context: AuthContextService) {}
  @Header("Cache-Control", "no-store")
  @Get("session")
  @UseGuards(SessionAuthGuard)
  session(@Req() request: AuthenticatedRequest) {
    return this.context.getSession(request.auth.userId);
  }
}
