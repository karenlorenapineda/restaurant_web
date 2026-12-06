import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import {
  AuthAction,
  AttemptReservation,
  AuthQuotaExceeded,
  AuthRateLimitService,
} from "./auth-rate-limit.service";
import { clientOrigin } from "./client-origin";
import { AuthRateLimitInterceptor } from "./auth-rate-limit.interceptor";
const AUTH_ACTION = "auth:rate-action";
export interface AuthAttemptRequest extends Request {
  authReservations?: AttemptReservation[];
}
export const ThrottleAttempts = (action: AuthAction) =>
  applyDecorators(
    SetMetadata(AUTH_ACTION, action),
    UseGuards(AuthRateLimitGuard),
    UseInterceptors(AuthRateLimitInterceptor),
  );
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(
    private readonly limits: AuthRateLimitService,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthAttemptRequest>();
    const response = context.switchToHttp().getResponse();
    response.setHeader("Cache-Control", "no-store");
    const action = this.reflector.get<AuthAction>(
      AUTH_ACTION,
      context.getHandler(),
    );
    if (
      action !== "login" &&
      action !== "register" &&
      action !== "oauth" &&
      action !== "online-order"
    )
      throw new Error("Missing authentication rate policy");
    try {
      request.authReservations = await this.limits.reserve(
        action,
        clientOrigin(request.ip ?? request.socket.remoteAddress),
        request.body?.email,
      );
      return true;
    } catch (error) {
      if (!(error instanceof AuthQuotaExceeded)) throw error;
      response.setHeader("Retry-After", String(error.retryAfter));
      throw new HttpException(
        {
          statusCode: 429,
          message:
            action === "online-order"
              ? "Too many online order attempts"
              : "Too many authentication attempts",
          retryAfter: error.retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
