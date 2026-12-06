import { createNotification } from "../notifications/notification-events";
import {
  Injectable,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../database/prisma.service";
import { panelRole } from "../auth/auth-context.service";
import { StaffSession } from "../auth/permissions/access-policy";
import { EditManagedUserDto } from "./user-management.dto";
const fields = {
  id: true,
  email: true,
  isActive: true,
  deletedAt: true,
  role: { select: { name: true, systemKey: true } },
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      isActive: true,
      restaurantId: true,
      positionId: true,
      phone: true,
      hireDate: true,
      birthDate: true,
      position: { select: { name: true } },
    },
  },
} satisfies Prisma.UserSelect;
@Injectable()
export class UserManagementService {
  constructor(private readonly prisma: PrismaService) {}
  private scope(restaurantId: number) {
    return { employee: { is: { restaurantId } } };
  }
  private view(user: Prisma.UserGetPayload<{ select: typeof fields }>) {
    return {
      id: user.id,
      email: user.email,
      active: user.isActive,
      deletedAt: user.deletedAt,
      role: panelRole(user.role.systemKey, user.role.name),
      employeeId: user.employee!.id,
      firstName: user.employee!.firstName,
      lastName: user.employee!.lastName,
      employeeActive: user.employee!.isActive,
      position: user.employee!.position.name,
      positionId: user.employee!.positionId,
      phone: user.employee!.phone,
      hireDate: user.employee!.hireDate,
      birthDate: user.employee!.birthDate,
    };
  }
  async list(actor: StaffSession) {
    const users = await this.prisma.user.findMany({
      where: this.scope(actor.restaurantId),
      select: fields,
      orderBy: { id: "asc" },
    });
    const admins = users.filter(
      (u) =>
        u.isActive &&
        !u.deletedAt &&
        u.employee!.isActive &&
        panelRole(u.role.systemKey, u.role.name) === "admin",
    );
    return users.map((u) => ({
      ...this.view(u),
      protectedAdmin: admins.length === 1 && admins[0]!.id === u.id,
    }));
  }
  async get(actor: StaffSession, id: number) {
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647)
      throw new BadRequestException("Invalid user ID");
    const user = await this.prisma.user.findFirst({
      where: { id, ...this.scope(actor.restaurantId) },
      select: fields,
    });
    if (!user) throw new NotFoundException("Account unavailable");
    return this.view(user);
  }
  private async locked<T>(
    actor: StaffSession,
    work: (db: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.prisma.$transaction(async (db) => {
      // Same restaurant lock as employee deactivation/position changes.
      await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(14881, ${actor.restaurantId}::int)`;
      const current = await db.user.findFirst({
        where: {
          id: actor.userId,
          isActive: true,
          deletedAt: null,
          employee: {
            is: {
              restaurantId: actor.restaurantId,
              isActive: true,
              restaurant: { isActive: true },
            },
          },
        },
        include: { role: true },
      });
      if (
        !current ||
        panelRole(current.role.systemKey, current.role.name) !== "admin"
      )
        throw new ForbiddenException("Active administrator required");
      return work(db);
    });
  }
  private async target(
    db: Prisma.TransactionClient,
    actor: StaffSession,
    id: number,
  ) {
    if (!Number.isInteger(id) || id <= 0 || id > 2147483647)
      throw new BadRequestException("Invalid user ID");
    const target = await db.user.findFirst({
      where: { id, ...this.scope(actor.restaurantId) },
      select: fields,
    });
    if (!target) throw new NotFoundException("Account unavailable");
    return target;
  }
  private async protect(
    db: Prisma.TransactionClient,
    actor: StaffSession,
    id: number,
  ) {
    const admins = await db.user.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        employee: {
          is: {
            restaurantId: actor.restaurantId,
            isActive: true,
            restaurant: { isActive: true },
          },
        },
      },
      include: { role: true },
    });
    const recognized = admins.filter(
      (u) => panelRole(u.role.systemKey, u.role.name) === "admin",
    );
    if (recognized.length === 1 && recognized[0]!.id === id)
      throw new ConflictException("Last active administrator is protected");
  }
  private role(
    db: Prisma.TransactionClient,
    key: "admin" | "staff" | "kitchen",
  ) {
    return db.userRole.upsert({
      where: { systemKey: key },
      create: {
        systemKey: key,
        name:
          key === "admin"
            ? "Administrador"
            : key === "staff"
              ? "Sala"
              : "Cocina",
      },
      update: {},
    });
  }
  async edit(actor: StaffSession, id: number, data: EditManagedUserDto) {
    return this.locked(actor, async (db) => {
      const target = await this.target(db, actor, id);
      if (target.deletedAt)
        throw new ConflictException("Restore this account first");
      if (
        data.positionId !== undefined &&
        data.positionId !== target.employee!.positionId
      ) {
        await this.protect(db, actor, id);
        if (
          !(await db.employeePosition.findUnique({
            where: { id: data.positionId },
          }))
        )
          throw new BadRequestException("Invalid position");
      }
      await db.employee.update({ where: { id: target.employee!.id }, data });
      if (id !== actor.userId)
        await createNotification(db, id, "account.updated");
      return { id };
    });
  }
  async changeRole(
    actor: StaffSession,
    id: number,
    key: "admin" | "staff" | "kitchen",
  ) {
    return this.locked(actor, async (db) => {
      const target = await this.target(db, actor, id);
      if (!target.isActive || target.deletedAt || !target.employee!.isActive)
        throw new ConflictException("Active employee required");
      if (key !== "admin") await this.protect(db, actor, id);
      if (
        panelRole(target.role.systemKey, target.role.name) ===
        ({ staff: "empleado", kitchen: "cocina", admin: "admin" } as const)[key]
      )
        return { id };
      const role = await this.role(db, key);
      await db.user.update({ where: { id }, data: { roleId: role.id } });
      await db.authSession.deleteMany({ where: { userId: id } });
      if (id !== actor.userId)
        await createNotification(db, id, "account.updated");
      return { id };
    });
  }
  async transfer(actor: StaffSession, id: number) {
    return this.locked(actor, async (db) => {
      if (id === actor.userId)
        throw new BadRequestException("Choose another employee");
      const target = await this.target(db, actor, id);
      if (!target.isActive || target.deletedAt || !target.employee!.isActive)
        throw new ConflictException("Active employee required");
      const admin = await this.role(db, "admin"),
        staff = await this.role(db, "staff");
      await db.user.update({ where: { id }, data: { roleId: admin.id } });
      await db.user.update({
        where: { id: actor.userId },
        data: { roleId: staff.id },
      });
      await db.authSession.deleteMany({
        where: { userId: { in: [id, actor.userId] } },
      });
      await createNotification(db, id, "account.updated");
      return { id };
    });
  }
  async state(
    actor: StaffSession,
    id: number,
    action: "block" | "activate" | "delete" | "restore",
  ) {
    return this.locked(actor, async (db) => {
      const target = await this.target(db, actor, id);
      if (action === "block" || action === "delete") {
        await this.protect(db, actor, id);
        await db.user.update({
          where: { id },
          data: {
            isActive: false,
            ...(action === "delete"
              ? { deletedAt: target.deletedAt ?? new Date() }
              : {}),
          },
        });
        if (action === "delete")
          await db.employee.update({
            where: { id: target.employee!.id },
            data: { isActive: false, terminationDate: new Date() },
          });
      } else if (action === "restore") {
        if (!target.deletedAt)
          throw new ConflictException("Account is not deleted");
        const role = await this.role(db, "staff");
        await db.user.update({
          where: { id },
          data: { isActive: true, deletedAt: null, roleId: role.id },
        });
        await db.employee.update({
          where: { id: target.employee!.id },
          data: { isActive: false },
        });
        // Restore a minimal role. Staff reactivation is a separate, explicit action.
      } else {
        if (target.deletedAt)
          throw new ConflictException("Restore this account first");
        await db.user.update({ where: { id }, data: { isActive: true } });
      }
      await db.authSession.deleteMany({ where: { userId: id } });
      if (id !== actor.userId)
        await createNotification(
          db,
          id,
          action === "delete" ? "account.deleted" : "account.updated",
        );
      return { id };
    });
  }
}
