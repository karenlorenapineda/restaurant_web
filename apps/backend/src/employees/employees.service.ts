import { panelRole } from "../auth/auth-context.service";
import { Prisma } from "@prisma/client";
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { isPrismaNotFoundError } from "../common/utils/prisma-error.util";

@Injectable()
export class EmployeesService {
  constructor(private readonly prisma: PrismaService) {}

  async getPositions() {
    return this.prisma.employeePosition.findMany({
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  }

  async getEmployees(restaurantId: number, management: boolean) {
    const employees = await this.prisma.employee.findMany({
      where: {
        restaurantId,
        ...(!management ? { isActive: true, user: { isActive: true } } : {}),
      },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        positionId: true,
        restaurantId: true,
        isActive: true,
        phone: management,
        user: {
          select: {
            isActive: true,
            email: management,
            role: { select: { name: true, systemKey: true } },
          },
        },
        position: { select: { name: true } },
      },
    });
    const admins = employees.filter(
      (e) =>
        e.isActive &&
        e.user.isActive &&
        panelRole(e.user.role.systemKey, e.user.role.name) === "admin",
    );
    return employees.map((employee) => ({
      ...(management && admins.length === 1 && admins[0]!.id === employee.id
        ? { protectedAdmin: true }
        : {}),
      id: employee.id,
      userId: employee.userId,
      firstName: employee.firstName,
      lastName: employee.lastName,
      positionId: employee.positionId,
      restaurantId: employee.restaurantId,
      name: `${employee.firstName} ${employee.lastName}`,
      active: employee.isActive,
      position: employee.position.name,
      role: employee.user.role.name,
      ...(management
        ? { phone: employee.phone, email: employee.user.email }
        : {}),
    }));
  }

  async createEmployee(data: CreateEmployeeDto, restaurantId: number) {
    if (data.restaurantId !== restaurantId)
      throw new ForbiddenException("Cannot assign another restaurant");
    const user = await this.prisma.user.findFirst({
      where: { id: data.userId, isActive: true, employee: null },
      select: { id: true },
    });
    if (!user)
      throw new ConflictException("An active unassigned account is required");
    return this.prisma.employee.create({ data: { ...data, restaurantId } });
  }

  private async protectLastAdmin(
    db: Prisma.TransactionClient,
    id: number,
    restaurantId: number,
    positionId?: number,
  ) {
    await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(14881, ${restaurantId}::int)`;
    const employees = await db.employee.findMany({
      where: {
        restaurantId,
        isActive: true,
        user: { isActive: true },
        restaurant: { isActive: true },
      },
      include: { user: { include: { role: true } } },
    });
    const admins = employees.filter(
      (e) => panelRole(e.user.role.systemKey, e.user.role.name) === "admin",
    );
    if (
      admins.length === 1 &&
      admins[0]!.id === id &&
      (positionId === undefined || positionId !== admins[0]!.positionId)
    )
      throw new ConflictException(
        "El último administrador activo no puede cambiar de puesto ni darse de baja. Debe existir otro administrador activo.",
      );
  }

  async updateEmployee(
    id: number,
    data: UpdateEmployeeDto,
    restaurantId: number,
  ) {
    try {
      return await this.prisma.$transaction(async (db) => {
        if (data.positionId !== undefined)
          await this.protectLastAdmin(db, id, restaurantId, data.positionId);
        return db.employee.update({ where: { id, restaurantId }, data });
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundException(`Employee id ${id} not found`);
      }
      throw error;
    }
  }

  async activateEmployee(id: number, restaurantId: number) {
    try {
      return await this.prisma.employee.update({
        where: { id, restaurantId, user: { isActive: true, deletedAt: null } },
        data: {
          isActive: true,
          terminationDate: null,
        },
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundException(`Employee id ${id} not found`);
      }
      throw error;
    }
  }

  async deactivateEmployee(id: number, restaurantId: number) {
    try {
      return await this.prisma.$transaction(async (db) => {
        await this.protectLastAdmin(db, id, restaurantId);
        return db.employee.update({
          where: { id, restaurantId },
          data: { isActive: false, terminationDate: new Date() },
        });
      });
    } catch (error) {
      if (isPrismaNotFoundError(error)) {
        throw new NotFoundException(`Employee id ${id} not found`);
      }
      throw error;
    }
  }
}
