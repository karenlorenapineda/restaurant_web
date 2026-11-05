import { AuthContextController } from "./auth-context.controller";
import { AuthContextService } from "./auth-context.service";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { PasswordHasher } from "./password/password-hasher";
import { SessionTokenService } from "./session/session-token.service";
import { AuthSessionService } from "./session/auth-session.service";
import { SessionAuthGuard } from "./guard/session-auth.guard";
import { AuthOriginGuard } from "./guard/auth-origin.guard";
import { AUTH_USER_REPOSITORY } from "./users/auth-user.repository";
import { AUTH_SESSION_REPOSITORY } from "./session/auth-session.repository";
import { PrismaAuthUserRepository } from "./users/prisma-auth-user.repository";
import { PrismaAuthSessionRepository } from "./session/prisma-auth-session.repository";
@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, AuthContextController],
  providers: [
    AuthService,
    AuthContextService,
    PasswordHasher,
    SessionTokenService,
    AuthSessionService,
    SessionAuthGuard,
    AuthOriginGuard,
    { provide: AUTH_USER_REPOSITORY, useClass: PrismaAuthUserRepository },
    { provide: AUTH_SESSION_REPOSITORY, useClass: PrismaAuthSessionRepository },
  ],
  exports: [AuthService, AuthSessionService, SessionAuthGuard],
})
export class AuthModule {}
