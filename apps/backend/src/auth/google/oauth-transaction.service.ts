import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { PrismaService } from "../../database/prisma.service";
import type { GoogleOAuthTransaction } from "./google-oauth.service";
export const OAUTH_COOKIE = "__Host-picasso_oauth";
export const OAUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};
export const OAUTH_TTL_MS = 10 * 60 * 1000;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
@Injectable()
export class OAuthTransactionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OAuthTransactionService.name);
  private timer?: ReturnType<typeof setInterval>;
  constructor(private readonly prisma: PrismaService) {}
  onModuleInit() {
    void this.cleanup();
    this.timer = setInterval(() => void this.cleanup(), 5 * 60 * 1000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  async cleanup() {
    try {
      await this.prisma
        .$executeRaw`DELETE FROM oauth_transactions WHERE state_hash IN (SELECT state_hash FROM oauth_transactions WHERE expires_at <= statement_timestamp() ORDER BY expires_at LIMIT 1000)`;
    } catch {
      this.logger.warn("Could not clean expired OAuth transactions");
    }
  }
  async create(transaction: GoogleOAuthTransaction, browserToken: string) {
    await this.prisma.oAuthTransaction.create({
      data: {
        stateHash: hash(transaction.state),
        browserHash: hash(browserToken),
        codeVerifier: transaction.codeVerifier,
        nonce: transaction.nonce,
        expiresAt: new Date(Date.now() + OAUTH_TTL_MS),
      },
    });
  }
  async consume(
    state: unknown,
    browserToken: unknown,
  ): Promise<GoogleOAuthTransaction | null> {
    if (
      typeof state !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(state) ||
      typeof browserToken !== "string" ||
      !/^[A-Za-z0-9_-]{43}$/.test(browserToken)
    )
      return null;
    const rows = await this.prisma.$queryRaw<
      { codeVerifier: string; nonce: string }[]
    >`
   DELETE FROM oauth_transactions WHERE state_hash = ${hash(state)} AND browser_hash = ${hash(browserToken)} AND expires_at > statement_timestamp()
   RETURNING code_verifier AS "codeVerifier", nonce
  `;
    return rows[0] ? { ...rows[0], state } : null;
  }
}
