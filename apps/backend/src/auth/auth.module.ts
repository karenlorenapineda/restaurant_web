import { GoogleOAuthController } from "./google/google-oauth.controller";
import { GoogleOAuthConfig } from "./google/google-oauth.config";
import { OAuthTransactionService } from "./google/oauth-transaction.service";
import { AuthRateLimitService } from "./rate-limit/auth-rate-limit.service";
import { AuthRateLimitGuard } from "./rate-limit/auth-rate-limit.guard";
import { AuthRateLimitInterceptor } from "./rate-limit/auth-rate-limit.interceptor";
import { APP_GUARD } from "@nestjs/core";
import { AccessPolicyGuard } from "./permissions/access-policy.guard";
import { StaffAccessService } from "./permissions/staff-access.service";
import { AuthContextController } from "./auth-context.controller";
import { AuthContextService } from "./auth-context.service";
import { Global, Module } from "@nestjs/common";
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
@Global()
@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, AuthContextController, GoogleOAuthController],
  providers: [
    AuthService,
    GoogleOAuthConfig,
    OAuthTransactionService,
    AuthRateLimitService,
    AuthRateLimitGuard,
    AuthRateLimitInterceptor,
    StaffAccessService,
    { provide: APP_GUARD, useClass: AccessPolicyGuard },
    AuthContextService,
    PasswordHasher,
    SessionTokenService,
    AuthSessionService,
    SessionAuthGuard,
    AuthOriginGuard,
    { provide: AUTH_USER_REPOSITORY, useClass: PrismaAuthUserRepository },
    { provide: AUTH_SESSION_REPOSITORY, useClass: PrismaAuthSessionRepository },
  ],
  exports: [
    AuthRateLimitService,
    AuthRateLimitGuard,
    AuthRateLimitInterceptor,
    AuthContextService,
    AuthOriginGuard,
    SessionTokenService,
    AuthService,
    AuthSessionService,
    SessionAuthGuard,
    StaffAccessService,
  ],
})
export class AuthModule {}
