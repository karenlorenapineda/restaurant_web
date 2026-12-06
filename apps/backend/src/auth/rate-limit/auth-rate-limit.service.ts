import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { isEmail } from "class-validator";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
export const AUTH_WINDOW_SECONDS = 15 * 60;
export type AuthAction = "login" | "register" | "oauth" | "online-order";
export interface AttemptReservation {
  key: string;
  resetAt: Date;
}
export class AuthQuotaExceeded extends Error {
  constructor(readonly retryAfter: number) {
    super("Too many authentication attempts");
  }
}
interface Counter {
  key: string;
  resetAt: Date;
}
export function authLimitKey(scope: string, ...values: string[]): string {
  return createHash("sha256")
    .update(JSON.stringify(["auth-rate-v1", scope, ...values]))
    .digest("hex");
}
export function limitEmail(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 1024) return undefined;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && isEmail(email) ? email : undefined;
}
@Injectable()
export class AuthRateLimitService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthRateLimitService.name);
  private cleanupTimer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService) {}
  onModuleInit() {
    void this.cleanupExpired();
    this.cleanupTimer = setInterval(
      () => void this.cleanupExpired(),
      15 * 60 * 1000,
    );
    this.cleanupTimer.unref();
  }
  onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }
  async cleanupExpired() {
    try {
      // Bounded work; retain no source/account hashes longer than needed for maintenance.
      await this.prisma.$executeRaw(Prisma.sql`
    DELETE FROM auth_rate_limits WHERE "key" IN (
     SELECT "key" FROM auth_rate_limits WHERE reset_at < statement_timestamp() - interval '24 hours'
     ORDER BY reset_at LIMIT 1000
    )
   `);
    } catch {
      this.logger.warn("Could not clean expired authentication counters");
    }
  }
  async reserve(
    action: AuthAction,
    origin: string,
    rawEmail: unknown,
  ): Promise<AttemptReservation[]> {
    try {
      if (action === "online-order") {
        await this.take(
          this.prisma,
          authLimitKey("online-order-source", origin),
          10,
        );
        return [];
      }
      // Always charge the source, including invalid DTOs and rejected account quotas.
      await this.take(this.prisma, authLimitKey("source", origin), 60);
      if (action === "register") {
        await this.take(
          this.prisma,
          authLimitKey("register-source", origin),
          10,
        );
        return [];
      }
      if (action === "oauth") {
        await this.take(this.prisma, authLimitKey("oauth-source", origin), 10);
        return [];
      }
      const email = limitEmail(rawEmail);
      if (!email) return []; // DTO validation still rejects it; the source quota was charged.
      return await this.prisma.$transaction(async (tx) => [
        await this.take(tx, authLimitKey("login-pair", origin, email), 5),
        await this.take(tx, authLimitKey("login-account", email), 30),
      ]);
    } catch (error) {
      if (error instanceof AuthQuotaExceeded) throw error;
      // Never continue to password hashing when the shared limiter is unavailable.
      throw new ServiceUnavailableException(
        action === "online-order"
          ? "Online ordering temporarily unavailable"
          : "Authentication temporarily unavailable",
      );
    }
  }
  private async take(
    db: Prisma.TransactionClient,
    key: string,
    limit: number,
  ): Promise<AttemptReservation> {
    const rows = await db.$queryRaw<Counter[]>(Prisma.sql`
   INSERT INTO auth_rate_limits ("key", attempts, reset_at)
   VALUES (${key}, 1, statement_timestamp() + ${AUTH_WINDOW_SECONDS} * interval '1 second')
   ON CONFLICT ("key") DO UPDATE SET
    attempts = CASE WHEN auth_rate_limits.reset_at <= statement_timestamp() THEN 1 ELSE auth_rate_limits.attempts + 1 END,
    reset_at = CASE WHEN auth_rate_limits.reset_at <= statement_timestamp() THEN EXCLUDED.reset_at ELSE auth_rate_limits.reset_at END
   WHERE auth_rate_limits.reset_at <= statement_timestamp() OR auth_rate_limits.attempts < ${limit}
   RETURNING "key", reset_at AS "resetAt"
  `);
    if (rows[0]) return rows[0];
    const blocked = await db.$queryRaw<{ retryAfter: number }[]>(Prisma.sql`
   SELECT GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - statement_timestamp()))))::int AS "retryAfter"
   FROM auth_rate_limits WHERE "key" = ${key}
  `);
    throw new AuthQuotaExceeded(blocked[0]?.retryAfter ?? 1);
  }
  async releaseSuccessfulLogin(
    reservations: AttemptReservation[],
  ): Promise<void> {
    if (!reservations.length) return;
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const reservation of reservations) {
          // A late successful request must not release an attempt in a newer window.
          await tx.$executeRaw(Prisma.sql`
      UPDATE auth_rate_limits SET attempts = GREATEST(0, attempts - 1)
      WHERE "key" = ${reservation.key} AND reset_at = ${reservation.resetAt}
     `);
        }
      });
    } catch {
      // A valid login stays successful; unreleased reservations expire naturally.
      this.logger.warn("Could not release a successful authentication attempt");
    }
  }
}
