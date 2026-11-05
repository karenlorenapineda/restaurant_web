import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { Request } from "express";
// Cookie-based auth must not accept browser mutations from another origin.
@Injectable()
export class AuthOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;
    if (request.get("sec-fetch-site") === "cross-site")
      throw new ForbiddenException(
        "Cross-site authentication requests are not allowed",
      );
    const origin = request.get("origin");
    if (origin) {
      try {
        const url = new URL(origin);
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.origin !== origin ||
          url.host !== request.get("host")
        )
          throw new Error("Invalid origin");
      } catch {
        throw new ForbiddenException(
          "Cross-origin authentication requests are not allowed",
        );
      }
    }
    return true;
  }
}
