import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { prismaUserId } from "../prisma-auth-id";
import {
  AuthSessionRepository,
  CreateAuthSession,
} from "./auth-session.repository";
@Injectable()
export class PrismaAuthSessionRepository implements AuthSessionRepository {
  constructor(private readonly prisma: PrismaService) {}
  async createSession(input: CreateAuthSession) {
    const userId = prismaUserId(input.userId);
    if (userId === null)
      throw new UnauthorizedException("Authentication required");
    const session = await this.prisma.authSession.create({
      data: { ...input, userId },
    });
    return {
      id: session.id,
      userId: String(session.userId),
      tokenHash: session.tokenHash,
      expiresAt: session.expiresAt,
    };
  }
  async findByTokenHash(tokenHash: string) {
    const row = await this.prisma.authSession.findUnique({
      where: { tokenHash },
      include: { user: { select: { isActive: true } } },
    });
    if (!row) return null;
    if (!row.user.isActive) {
      await this.deleteByTokenHash(tokenHash);
      return null;
    }
    return {
      id: row.id,
      userId: String(row.userId),
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
    };
  }
  async deleteByTokenHash(tokenHash: string) {
    await this.prisma.authSession.deleteMany({ where: { tokenHash } });
  }
}
