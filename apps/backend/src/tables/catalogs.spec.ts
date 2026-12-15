import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { STAFF_ROLES } from "../auth/permissions/access-policy";
import { PrismaService } from "../database/prisma.service";
import { TablesController } from "./tables.controller";
import { TablesService } from "./tables.service";
import { EmployeesController } from "../employees/employees.controller";
import { EmployeesService } from "../employees/employees.service";

describe("employee and table catalogs", () => {
  let app: INestApplication;
  const positions = jest.fn();
  const tables = jest.fn();
  const createTable = jest.fn();
  const updateTable = jest.fn();
  const findDuplicate = jest.fn();
  beforeEach(async () => {
    positions.mockReset();
    tables.mockReset();
    createTable.mockReset();
    updateTable.mockReset();
    findDuplicate.mockReset();
    const module = await Test.createTestingModule({
      controllers: [TablesController, EmployeesController],
      providers: [
        TablesService,
        EmployeesService,
        {
          provide: PrismaService,
          useValue: {
            employeePosition: { findMany: positions },
            table: { findMany: tables },
            $transaction: async (run: (tx: unknown) => Promise<unknown>) =>
              run({
                $executeRaw: jest.fn(),
                table: {
                  findUnique: jest.fn().mockResolvedValue({ id: 42 }),
                  findFirst: findDuplicate,
                  create: createTable,
                  update: updateTable,
                },
              }),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0, "127.0.0.1");
  });
  afterEach(async () => {
    await app.close();
  });
  it("serves positions without fetching user account information", async () => {
    positions.mockResolvedValue([{ id: 9, name: "Sala" }]);
    const response = await fetch(
      `${await app.getUrl()}/api/employees/positions`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([{ id: 9, name: "Sala" }]);
    expect(positions).toHaveBeenCalledWith({
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
  });
  it("serves table IDs, display numbers and capacity without order history", async () => {
    tables.mockResolvedValue([
      { id: 42, tableNumber: "Terraza 7", capacity: 4 },
    ]);
    const response = await fetch(`${await app.getUrl()}/api/tables`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      { id: 42, tableNumber: "Terraza 7", capacity: 4 },
    ]);
    expect(tables).toHaveBeenCalledWith({
      select: { id: true, tableNumber: true, capacity: true },
      orderBy: [{ tableNumber: "asc" }, { id: "asc" }],
    });
  });
  it("returns empty catalogs rather than inventing records", async () => {
    tables.mockResolvedValue([]);
    positions.mockResolvedValue([]);
    for (const path of ["tables", "employees/positions"]) {
      const response = await fetch(`${await app.getUrl()}/api/${path}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual([]);
    }
  });
  it.each([
    ["DELETE", "tables/42"],
    ["POST", "employees/positions"],
  ])(
    "does not expose a catalog mutation through %s /api/%s",
    async (method, path) => {
      const response = await fetch(`${await app.getUrl()}/api/${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Injected",
          tableNumber: "Injected",
          capacity: 4,
        }),
      });
      expect(response.status).toBe(404);
      expect(positions).not.toHaveBeenCalled();
      expect(tables).not.toHaveBeenCalled();
    },
  );

  it("restricts table mutations to administrators and keeps table IDs on edit", async () => {
    const reflector = new Reflector();
    for (const handler of [
      TablesController.prototype.createTable,
      TablesController.prototype.updateTable,
    ])
      expect(
        reflector.getAllAndOverride(STAFF_ROLES, [handler, TablesController]),
      ).toEqual(["admin"]);

    const response = await fetch(`${await app.getUrl()}/api/tables/42`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableNumber: " Terraza 7 ", capacity: 6 }),
    });
    expect(response.status).toBe(200);
    expect(updateTable).toHaveBeenCalledWith({
      where: { id: 42 },
      data: { tableNumber: "Terraza 7", capacity: 6 },
    });
  });

  it("rejects invalid capacities and duplicate table numbers before writing", async () => {
    findDuplicate.mockResolvedValue({ id: 42 });
    for (const [capacity, status] of [
      [0, 400],
      [4, 409],
    ]) {
      const response = await fetch(`${await app.getUrl()}/api/tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber: "terraza 7", capacity }),
      });
      expect(response.status).toBe(status);
    }
    expect(createTable).not.toHaveBeenCalled();
  });
});
