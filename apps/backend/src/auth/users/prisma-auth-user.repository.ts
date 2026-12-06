import { createNotification } from "../../notifications/notification-events";
import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { prismaUserId } from "../prisma-auth-id";
import {
  AuthUser,
  AuthUserRepository,
  CreateLocalAuthUser,
  CreateOAuthAuthUser,
  OAuthProvider,
} from "./auth-user.repository";

const fields = {
  id: true,
  email: true,
  passwordHash: true,
  isActive: true,
} satisfies Prisma.UserSelect;
type Row = Prisma.UserGetPayload<{ select: typeof fields }>;
const domainUser = (row: Row | null): AuthUser | null =>
  row ? { ...row, id: String(row.id) } : null;

@Injectable()
export class PrismaAuthUserRepository implements AuthUserRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findById(id: string) {
    const key = prismaUserId(id);
    return key === null
      ? null
      : domainUser(
          await this.prisma.user.findUnique({
            where: { id: key },
            select: fields,
          }),
        );
  }
  async findByEmail(email: string) {
    return domainUser(
      await this.prisma.user.findFirst({
        where: {
          email: { equals: email.trim().toLowerCase(), mode: "insensitive" },
        },
        select: fields,
      }),
    );
  }
  async findByOAuthIdentity(provider: OAuthProvider, subject: string) {
    return domainUser(
      await this.prisma.user.findUnique({
        where: {
          oauthProvider_oauthId: { oauthProvider: provider, oauthId: subject },
        },
        select: fields,
      }),
    );
  }
  createLocalUser(input: CreateLocalAuthUser): Promise<AuthUser> {
    return this.createAccount({
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
    });
  }
  createOAuthUser(input: CreateOAuthAuthUser): Promise<AuthUser> {
    return this.createAccount({
      email: input.email.trim().toLowerCase(),
      oauthProvider: input.provider,
      oauthId: input.subject,
      emailVerified: true,
    });
  }
  private async createAccount(
    data: Omit<Prisma.UserUncheckedCreateInput, "roleId" | "languageId">,
  ): Promise<AuthUser> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Share the bootstrap lock with the explicit administrator command.
        // Count all accounts, including inactive/deleted ones: never reopen bootstrap.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(14242, 1)`;
        const firstAccount = (await tx.user.count()) === 0;
        const [role, language] = await Promise.all([
          firstAccount
            ? tx.userRole.upsert({
                where: { systemKey: "admin" },
                create: { systemKey: "admin", name: "Administrador" },
                update: {},
                select: { id: true },
              })
            : tx.userRole.findUnique({
                where: { systemKey: "public_customer" },
                select: { id: true },
              }),
          tx.language.findFirst({
            where: { code: "es" },
            orderBy: { id: "asc" },
            select: { id: true },
          }),
        ]);
        if (!role || !language)
          throw new ServiceUnavailableException(
            "Authentication defaults are unavailable; apply database migrations",
          );
        const user = await tx.user.create({
          data: { ...data, roleId: role.id, languageId: language.id },
          select: fields,
        });
        if (firstAccount) {
          const restaurants = await tx.restaurant.findMany({ take: 2 });
          if (restaurants.length > 1 || restaurants[0]?.isActive === false)
            throw new ServiceUnavailableException(
              "Initial administrator restaurant is ambiguous or inactive",
            );
          const restaurant =
            restaurants[0] ??
            (await tx.restaurant.create({
              data: { name: "Picasso", address: "" },
            }));
          const position =
            (await tx.employeePosition.findFirst({
              where: { name: "Administrador" },
              orderBy: { id: "asc" },
            })) ??
            (await tx.employeePosition.create({
              data: { name: "Administrador" },
            }));
          await tx.employee.create({
            data: {
              userId: user.id,
              restaurantId: restaurant.id,
              positionId: position.id,
              firstName: "Administrador",
              lastName: "Inicial",
            },
          });
        }
        await createNotification(tx, user.id, "account.created");
        return domainUser(user)!;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new ConflictException("Email or identity is already registered");
      throw error;
    }
  }
}
