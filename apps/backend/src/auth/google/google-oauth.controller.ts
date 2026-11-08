import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  Header,
  UseGuards,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { PublicRoute } from "../permissions/access-policy";
import { AuthOriginGuard } from "../guard/auth-origin.guard";
import { ThrottleAuthentication } from "../rate-limit/auth-rate-limit.guard";
import { AuthService } from "../auth.service";
import { AuthSessionService } from "../session/auth-session.service";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
} from "../session/session-cookie";
import { GoogleOAuthConfig } from "./google-oauth.config";
import { GoogleOAuthService } from "./google-oauth.service";
import {
  OAuthTransactionService,
  OAUTH_COOKIE,
  OAUTH_COOKIE_OPTIONS,
  OAUTH_TTL_MS,
} from "./oauth-transaction.service";
@PublicRoute()
@Controller("auth")
export class GoogleOAuthController {
  private readonly google: GoogleOAuthService | null;
  constructor(
    private readonly config: GoogleOAuthConfig,
    private readonly transactions: OAuthTransactionService,
    private readonly auth: AuthService,
    private readonly sessions: AuthSessionService,
  ) {
    this.google = config.settings
      ? new GoogleOAuthService(config.settings)
      : null;
  }
  @Get("providers")
  @Header("Cache-Control", "no-store")
  providers() {
    return { google: !!this.google };
  }
  @Post("google/start")
  @UseGuards(AuthOriginGuard)
  @ThrottleAuthentication("oauth")
  @Header("Cache-Control", "no-store")
  async start(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (!this.google || !this.config.settings)
      throw new ServiceUnavailableException("Google sign-in is unavailable");
    if (request.get("host") !== new URL(this.config.settings.redirectUri).host)
      throw new ServiceUnavailableException(
        "Google sign-in is unavailable at this address",
      );
    try {
      const authorization = await this.google.createAuthorizationRequest();
      const browserToken = randomBytes(32).toString("base64url");
      await this.transactions.create(authorization.transaction, browserToken);
      response.cookie(OAUTH_COOKIE, browserToken, {
        ...OAUTH_COOKIE_OPTIONS,
        maxAge: OAUTH_TTL_MS,
      });
      return { url: authorization.url };
    } catch {
      throw new ServiceUnavailableException(
        "Google sign-in is temporarily unavailable",
      );
    }
  }
  @Get("google/callback")
  async callback(@Req() request: Request, @Res() response: Response) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    const fail = (reason: string) =>
      response.redirect(303, "/entrar?oauth=" + reason);
    if (!this.google || !this.config.settings) return fail("unavailable");
    if (request.get("host") !== new URL(this.config.settings.redirectUri).host)
      return fail("failed");
    const browserToken: unknown = request.cookies?.[OAUTH_COOKIE];
    try {
      const url = new URL(this.config.settings.redirectUri);
      url.search = request.originalUrl.includes("?")
        ? request.originalUrl.slice(request.originalUrl.indexOf("?"))
        : "";
      if (
        url.search.length > 8192 ||
        ["state", "code", "error"].some(
          (key) => url.searchParams.getAll(key).length > 1,
        )
      )
        return fail("failed");
      const transaction = await this.transactions.consume(
        url.searchParams.get("state"),
        browserToken,
      );
      if (!transaction) return fail("expired");
      response.clearCookie(OAUTH_COOKIE, OAUTH_COOKIE_OPTIONS);
      if (url.searchParams.has("error"))
        return fail(
          url.searchParams.get("error") === "access_denied"
            ? "cancelled"
            : "failed",
        );
      const code = url.searchParams.get("code");
      if (!code || code.length > 2048) return fail("failed");
      const identity = await this.google.exchangeCallback(url, transaction);
      const user = await this.auth.authenticateWithOAuth({
        provider: "google",
        subject: identity.subject,
        email: identity.email,
      });
      const session = await this.sessions.createForUser(user.id);
      response.cookie(SESSION_COOKIE_NAME, session.token, {
        ...SESSION_COOKIE_OPTIONS,
        expires: session.expiresAt,
      });
      return response.redirect(303, "/cuenta");
    } catch (error) {
      return fail(error instanceof ConflictException ? "existing" : "failed");
    }
  }
}
