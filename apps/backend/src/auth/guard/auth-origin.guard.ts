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
    assertSameOrigin({
      origin: request.get("origin"),
      host: request.get("host"),
      secFetchSite: request.get("sec-fetch-site"),
    });
    return true;
  }
}

export function assertSameOrigin(headers: {
  origin?: string;
  host?: string;
  secFetchSite?: string;
}) {
  if (headers.secFetchSite === "cross-site")
    throw new ForbiddenException("Cross-site requests are not allowed");
  const origin = headers.origin;
  if (origin) {
    try {
      const url = new URL(origin);
      if (
        !["https:", "http:"].includes(url.protocol) ||
        url.origin !== origin ||
        url.host !== headers.host
      )
        throw new Error("Invalid origin");
    } catch {
      throw new ForbiddenException("Cross-origin requests are not allowed");
    }
  }
}
