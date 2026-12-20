import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";
import type { SaveTableDto } from "./save-table.dto";
@Injectable()
export class TablesService {
  constructor(private readonly prisma: PrismaService) {}
  getTables() {
    return this.prisma.table.findMany({
      select: { id: true, tableNumber: true, capacity: true },
      orderBy: [{ tableNumber: "asc" }, { id: "asc" }],
    });
  }

  saveTable({ tableNumber, capacity }: SaveTableDto, id?: number) {
    return this.prisma.$transaction(async (db) => {
      // Serialize catalog writes so concurrent requests cannot reuse a number.
      await db.$executeRaw`LOCK TABLE "tables" IN SHARE ROW EXCLUSIVE MODE`;
      if (id !== undefined && !(await db.table.findUnique({ where: { id } })))
        throw new NotFoundException("Table not found");

      const duplicate = await db.table.findFirst({
        where: {
          tableNumber: { equals: tableNumber, mode: "insensitive" },
          ...(id === undefined ? {} : { id: { not: id } }),
        },
      });
      if (duplicate) throw new ConflictException("Table number already exists");

      const data = { tableNumber, capacity };
      return id === undefined
        ? db.table.create({ data })
        : db.table.update({ where: { id }, data });
    });
  }
}
