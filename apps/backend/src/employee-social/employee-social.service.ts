import { FilesService } from "../files/files.service";
import { isAvatarFilename } from "../files/files.constants";
import { createNotification } from "../notifications/notification-events";
import { EditOwnProfileDto } from "./own-profile.dto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { panelRole } from "../auth/auth-context.service";
import type { StaffSession } from "../auth/permissions/access-policy";
import { PrismaService } from "../database/prisma.service";

import { EnrollStaffDto } from "./staff-enrollment.dto";

const PRESENCE_WINDOW_MS = 75_000;

const profileSelect = {
  id: true,
  userId: true,
  firstName: true,
  lastName: true,
  position: { select: { name: true } },
  user: {
    select: {
      profilePicture: true,
      role: { select: { name: true, systemKey: true } },
    },
  },
} satisfies Prisma.EmployeeSelect;
type ProfileRow = Prisma.EmployeeGetPayload<{ select: typeof profileSelect }>;
type Database = Prisma.TransactionClient;
export type Relationship =
  "self" | "none" | "incoming" | "outgoing" | "friends";

function avatarUrl(userId: number, filename: unknown) {
  return isAvatarFilename(filename)
    ? `/api/employee-social/profiles/${userId}/avatar/${filename}`
    : null;
}

function visibleProfile(row: ProfileRow) {
  return {
    userId: row.userId,
    employeeId: row.id,
    name: `${row.firstName} ${row.lastName}`,
    position: row.position.name,
    role: row.user.role.name,
    avatarUrl: avatarUrl(row.userId, row.user.profilePicture),
  };
}

@Injectable()
export class EmployeeSocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  private async eligibleAccount(db: Database, email: string) {
    const accounts = await db.user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      take: 2,
      select: {
        id: true,
        email: true,
        emailVerified: true,
        isActive: true,
        deletedAt: true,
        passwordHash: true,
        oauthProvider: true,
        oauthId: true,
        employee: { select: { id: true } },
        role: { select: { systemKey: true } },
      },
    });
    const [account] = accounts;
    if (
      accounts.length !== 1 ||
      !account ||
      !account.isActive ||
      account.deletedAt ||
      account.employee ||
      account.role.systemKey !== "public_customer" ||
      (!account.passwordHash &&
        !(
          account.emailVerified &&
          account.oauthProvider === "google" &&
          account.oauthId
        ))
    ) {
      throw new NotFoundException("No eligible registered account");
    }
    return account;
  }
  async findAccount(email: string) {
    const account = await this.eligibleAccount(this.prisma, email);
    return { email: account.email, emailVerified: account.emailVerified };
  }
  async enroll(user: StaffSession, data: EnrollStaffDto) {
    return this.prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(14881, ${user.restaurantId}::int)`;
      const actor = await db.user.findFirst({
        where: {
          id: user.userId,
          isActive: true,
          employee: {
            is: {
              restaurantId: user.restaurantId,
              isActive: true,
              restaurant: { isActive: true },
            },
          },
        },
        include: { role: true },
      });
      if (
        !actor ||
        panelRole(actor.role.systemKey, actor.role.name) !== "admin"
      )
        throw new ForbiddenException("Active administrator required");
      const account = await this.eligibleAccount(db, data.email);
      await db.$queryRaw`SELECT user_id FROM users WHERE user_id = ${account.id} FOR UPDATE`;
      const lockedAccount = await this.eligibleAccount(db, data.email);
      if (lockedAccount.id !== account.id)
        throw new ConflictException("Account changed during enrollment");
      const restaurant = await db.restaurant.findFirst({
        where: { id: user.restaurantId, isActive: true },
      });
      const position = await db.employeePosition.findUnique({
        where: { id: data.positionId },
      });
      if (!restaurant || !position)
        throw new BadRequestException("Invalid restaurant or position");
      const role = await db.userRole.upsert({
        where: { systemKey: data.role },
        create: {
          systemKey: data.role,
          name: data.role === "staff" ? "Sala" : "Cocina",
        },
        update: {},
      });
      const employee = await db.employee.create({
        data: {
          userId: account.id,
          restaurantId: user.restaurantId,
          positionId: data.positionId,
          firstName: data.firstName,
          lastName: data.lastName,
        },
      });
      await db.user.update({
        where: { id: account.id },
        data: { roleId: role.id },
      });
      await createNotification(db, account.id, "employee.created");
      return { employeeId: employee.id };
    });
  }

  async ownProfile(user: StaffSession) {
    const employee = await this.prisma.employee.findFirst({
      where: { id: user.employeeId, userId: user.userId, ...this.scope(user) },
      select: {
        firstName: true,
        lastName: true,
        phone: true,
        birthDate: true,
        hireDate: true,
        position: { select: { name: true } },
        restaurant: { select: { name: true } },
        user: {
          select: {
            email: true,
            profilePicture: true,
            role: { select: { name: true } },
            language: { select: { name: true } },
          },
        },
      },
    });
    if (!employee) throw new NotFoundException("Employee unavailable");
    return {
      firstName: employee.firstName,
      lastName: employee.lastName,
      phone: employee.phone,
      birthDate: employee.birthDate,
      hireDate: employee.hireDate,
      position: employee.position.name,
      restaurant: employee.restaurant.name,
      email: employee.user.email,
      role: employee.user.role.name,
      language: employee.user.language.name,
      avatarUrl: avatarUrl(user.userId, employee.user.profilePicture),
    };
  }
  async editOwnProfile(user: StaffSession, data: EditOwnProfileDto) {
    const result = await this.prisma.employee.updateMany({
      where: { id: user.employeeId, userId: user.userId, ...this.scope(user) },
      data,
    });
    if (result.count !== 1) throw new NotFoundException("Employee unavailable");
    return this.ownProfile(user);
  }

  async uploadAvatar(
    user: StaffSession,
    file: Express.Multer.File | undefined,
  ) {
    const filename = await this.files.storeAvatar(file);
    try {
      return await this.replaceAvatar(user, filename);
    } catch (error) {
      await this.files.removeAvatar(filename);
      throw error;
    }
  }

  removeAvatar(user: StaffSession) {
    return this.replaceAvatar(user, null);
  }

  async avatar(user: StaffSession, peerId: number, filename: string) {
    const profile = await this.getProfile(user, peerId);
    if (
      !isAvatarFilename(filename) ||
      profile.avatarUrl !== avatarUrl(peerId, filename)
    )
      throw new NotFoundException("Avatar not found");
    return this.files.openAvatar(filename);
  }

  private async replaceAvatar(user: StaffSession, filename: string | null) {
    const where = {
      id: user.userId,
      isActive: true,
      employee: {
        is: {
          id: user.employeeId,
          restaurantId: user.restaurantId,
          isActive: true,
          restaurant: { isActive: true },
        },
      },
    };
    const previous = await this.prisma.$transaction(async (db) => {
      const account = await db.user.findFirst({
        where,
        select: { profilePicture: true },
      });
      if (!account) throw new NotFoundException("Employee unavailable");
      if (account.profilePicture !== filename) {
        const updated = await db.user.updateMany({
          where: { ...where, profilePicture: account.profilePicture },
          data: { profilePicture: filename },
        });
        if (updated.count !== 1)
          throw new ConflictException("Avatar changed in another session");
        await createNotification(db, user.userId, "profile.updated");
      }
      return account.profilePicture;
    });
    if (previous !== filename) await this.files.removeAvatar(previous);
    return { avatarUrl: avatarUrl(user.userId, filename) };
  }

  async markPresent(user: StaffSession, tokenHash: string) {
    const now = new Date();
    await this.prisma.authSession.updateMany({
      where: {
        userId: user.userId,
        tokenHash,
        expiresAt: { gt: now },
        OR: [
          { lastSeenAt: null },
          { lastSeenAt: { lt: new Date(now.getTime() - 15_000) } },
        ],
      },
      data: { lastSeenAt: now },
    });
  }

  private scope(user: StaffSession) {
    return {
      restaurantId: user.restaurantId,
      isActive: true,
      user: { isActive: true },
      restaurant: { isActive: true },
    };
  }

  private pair(userId: number, peerId: number) {
    return {
      OR: [
        { requesterId: userId, addresseeId: peerId },
        { requesterId: peerId, addresseeId: userId },
      ],
    };
  }

  private async profile(db: Database, user: StaffSession, peerId: number) {
    if (!Number.isSafeInteger(peerId) || peerId <= 0 || peerId > 2147483647)
      throw new BadRequestException("Invalid user ID");
    const row = await db.employee.findFirst({
      where: { ...this.scope(user), userId: peerId },
      select: profileSelect,
    });
    if (!row || !panelRole(row.user.role.systemKey, row.user.role.name))
      throw new NotFoundException("Employee unavailable");
    return visibleProfile(row);
  }

  async directory(user: StaffSession) {
    const rows = await this.prisma.employee.findMany({
      where: this.scope(user),
      select: profileSelect,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { id: "asc" }],
    });
    const people = rows
      .filter((row) => panelRole(row.user.role.systemKey, row.user.role.name))
      .map(visibleProfile);
    const relations = await this.prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: user.userId }, { addresseeId: user.userId }],
      },
    });
    const directory = people.map((person) => {
      const between = relations.filter(
        (row) =>
          row.requesterId === person.userId ||
          row.addresseeId === person.userId,
      );
      // Tolerate legacy inverse rows; approved relationships take precedence.
      const relation =
        between.find((row) => row.status === "approved") ??
        between.find((row) => row.status === "pending");
      const relationship: Relationship =
        person.userId === user.userId
          ? "self"
          : relation?.status === "approved"
            ? "friends"
            : relation?.status === "pending"
              ? relation.addresseeId === user.userId
                ? "incoming"
                : "outgoing"
              : "none";
      return { ...person, relationship };
    });
    const friendIds = directory
      .filter((person) => person.relationship === "friends")
      .map((person) => person.userId);
    if (!friendIds.length) return directory;
    const now = new Date();
    const active = await this.prisma.authSession.findMany({
      where: {
        userId: { in: friendIds },
        expiresAt: { gt: now },
        lastSeenAt: { gt: new Date(now.getTime() - PRESENCE_WINDOW_MS) },
      },
      select: { userId: true },
      distinct: ["userId"],
    });
    const online = new Set(active.map((session) => session.userId));
    return directory.map((person) =>
      person.relationship === "friends"
        ? { ...person, online: online.has(person.userId) }
        : person,
    );
  }

  getProfile(user: StaffSession, peerId: number) {
    return this.profile(this.prisma, user, peerId);
  }

  async friends(user: StaffSession) {
    const people = await this.directory(user);
    return {
      friends: people.filter((person) => person.relationship === "friends"),
      incoming: people.filter((person) => person.relationship === "incoming"),
      outgoing: people.filter((person) => person.relationship === "outgoing"),
    };
  }

  private async withPair<T>(
    user: StaffSession,
    peerId: number,
    action: (db: Database) => Promise<T>,
  ) {
    if (!Number.isSafeInteger(peerId) || peerId <= 0 || peerId > 2147483647)
      throw new BadRequestException("Invalid user ID");
    if (peerId === user.userId)
      throw new BadRequestException("Cannot add yourself");
    return this.prisma.$transaction(async (db) => {
      // Serialize both directions of a pair, including simultaneous A→B / B→A.
      const low = Math.min(user.userId, peerId),
        high = Math.max(user.userId, peerId);
      await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(${low}::int, ${high}::int)`;
      await this.profile(db, user, peerId);
      return action(db);
    });
  }

  request(user: StaffSession, peerId: number) {
    return this.withPair(user, peerId, async (db) => {
      const existing = await db.friendship.findMany({
        where: this.pair(user.userId, peerId),
      });
      if (existing.some((row) => row.status !== "rejected"))
        throw new ConflictException("Friendship or request already exists");
      await db.friendship.deleteMany({ where: this.pair(user.userId, peerId) });
      await db.friendship.create({
        data: {
          requesterId: user.userId,
          addresseeId: peerId,
          status: "pending",
        },
      });
      await createNotification(db, peerId, "friendship.received");
      return { status: "pending" as const };
    });
  }

  respond(user: StaffSession, peerId: number, status: "approved" | "rejected") {
    return this.withPair(user, peerId, async (db) => {
      const incoming = await db.friendship.findFirst({
        where: {
          requesterId: peerId,
          addresseeId: user.userId,
          status: "pending",
        },
      });
      if (!incoming) throw new ForbiddenException("No incoming request");
      await db.friendship.update({
        where: { id: incoming.id },
        data: { status },
      });
      await createNotification(
        db,
        peerId,
        status === "approved" ? "friendship.accepted" : "friendship.rejected",
      );
      return { status };
    });
  }

  remove(user: StaffSession, peerId: number) {
    return this.withPair(user, peerId, async (db) => {
      const removed = await db.friendship.deleteMany({
        where: this.pair(user.userId, peerId),
      });
      if (removed.count) {
        await createNotification(db, user.userId, "friendship.deleted");
        await createNotification(db, peerId, "friendship.deleted");
      }
    });
  }
}
