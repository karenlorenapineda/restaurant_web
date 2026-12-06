import {
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { lastValueFrom, of, throwError } from "rxjs";
import { AuthRateLimitGuard } from "./auth-rate-limit.guard";
import { AuthRateLimitInterceptor } from "./auth-rate-limit.interceptor";
import {
  AuthQuotaExceeded,
  AuthRateLimitService,
  authLimitKey,
  limitEmail,
} from "./auth-rate-limit.service";
import { PrismaService } from "../../database/prisma.service";
describe("Authentication throttling boundary", () => {
  const limits = { reserve: jest.fn(), releaseSuccessfulLogin: jest.fn() };
  let context: any, request: any, response: any;
  beforeEach(() => {
    jest.resetAllMocks();
    request = {
      ip: "::ffff:192.0.2.1",
      headers: { "x-forwarded-for": "forged" },
      body: { email: "Ana@Example.test", password: "never record this" },
    };
    response = { setHeader: jest.fn() };
    context = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
      getHandler: () => ({}),
    };
    limits.reserve.mockResolvedValue([]);
    limits.releaseSuccessfulLogin.mockResolvedValue(undefined);
  });
  const reflector = { get: () => "login" } as unknown as Reflector;
  it("uses only Express client IP and never an untrusted forwarded header", async () => {
    const guard = new AuthRateLimitGuard(
      limits as unknown as AuthRateLimitService,
      reflector,
    );
    await guard.canActivate(context);
    expect(limits.reserve).toHaveBeenCalledWith(
      "login",
      "192.0.2.1",
      "Ana@Example.test",
    );
    expect(response.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "no-store",
    );
  });
  it("counts malformed credentials before DTO validation", async () => {
    request.body = undefined;
    const guard = new AuthRateLimitGuard(
      limits as unknown as AuthRateLimitService,
      reflector,
    );
    await guard.canActivate(context);
    expect(limits.reserve).toHaveBeenCalledWith(
      "login",
      "192.0.2.1",
      undefined,
    );
  });
  it("returns generic 429 and Retry-After without indicating account existence or scope", async () => {
    limits.reserve.mockRejectedValue(new AuthQuotaExceeded(123));
    const guard = new AuthRateLimitGuard(
      limits as unknown as AuthRateLimitService,
      reflector,
    );
    try {
      await guard.canActivate(context);
      throw new Error("Expected 429");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect((error as HttpException).getResponse()).toEqual({
        statusCode: 429,
        message: "Too many authentication attempts",
        retryAfter: 123,
      });
    }
    expect(response.setHeader).toHaveBeenCalledWith("Retry-After", "123");
  });
  it("leaves failed/in-flight reservations charged on authentication failure", async () => {
    request.authReservations = [{ key: "hash", resetAt: new Date() }];
    const interceptor = new AuthRateLimitInterceptor(
      limits as unknown as AuthRateLimitService,
    );
    await expect(
      lastValueFrom(
        interceptor.intercept(context, {
          handle: () => throwError(() => new UnauthorizedException()),
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(limits.releaseSuccessfulLogin).not.toHaveBeenCalled();
  });
  it("releases only the successful login reservation and preserves its response", async () => {
    request.authReservations = [{ key: "hash", resetAt: new Date() }];
    const interceptor = new AuthRateLimitInterceptor(
      limits as unknown as AuthRateLimitService,
    );
    await expect(
      lastValueFrom(
        interceptor.intercept(context, { handle: () => of({ id: "1" }) }),
      ),
    ).resolves.toEqual({ id: "1" });
    expect(limits.releaseSuccessfulLogin).toHaveBeenCalledWith(
      request.authReservations,
    );
  });
});
describe("Shared authentication limits", () => {
  it("normalizes equivalent account identifiers without querying accounts", () => {
    expect(limitEmail(" ANA@Example.test ")).toBe("ana@example.test");
    expect(authLimitKey("account", limitEmail(" ANA@Example.test ")!)).toBe(
      authLimitKey("account", "ana@example.test"),
    );
    expect(authLimitKey("pair", "ip", "mail")).toMatch(/^[0-9a-f]{64}$/);
  });
  it.each([undefined, null, {}, "bad", "a".repeat(1025)])(
    "does not allocate arbitrary account buckets for invalid email %s",
    (value) => expect(limitEmail(value)).toBeUndefined(),
  );
  it("fails closed with a generic 503 when the counter store is unavailable", async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error("private DB details")),
    } as unknown as PrismaService;
    await expect(
      new AuthRateLimitService(prisma).reserve("login", "ip", "a@example.test"),
    ).rejects.toThrow(
      new ServiceUnavailableException("Authentication temporarily unavailable"),
    );
  });
});
