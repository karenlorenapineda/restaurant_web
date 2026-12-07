import { FilesService } from "../files/files.service";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { EmployeeSocialService } from "./employee-social.service";
import { PrismaService } from "../database/prisma.service";
const staff = {
  userId: 30,
  employeeId: 20,
  restaurantId: 10,
  email: "a@test.local",
  name: "Ana",
  roleLabel: "Sala",
  role: "empleado" as const,
};
const employee = (userId: number, systemKey = "staff") => ({
  id: userId + 100,
  userId,
  firstName: "Ana",
  lastName: String(userId),
  position: { name: "Sala" },
  user: { role: { name: "Sala", systemKey } },
});
describe("Employee social access and friendships", () => {
  const db = {
    notification: { create: jest.fn() },
    authSession: { findMany: jest.fn() },
    employee: { findFirst: jest.fn(), findMany: jest.fn() },
    friendship: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const service = new EmployeeSocialService(
    db as unknown as PrismaService,
    new FilesService(),
  );
  beforeEach(() => {
    jest.resetAllMocks();
    db.$transaction.mockImplementation((action) => action(db));
    db.employee.findFirst.mockResolvedValue(employee(40));
    db.employee.findMany.mockResolvedValue([employee(30), employee(40)]);
    db.friendship.findMany.mockResolvedValue([]);
    db.friendship.deleteMany.mockResolvedValue({ count: 1 });
    db.authSession.findMany.mockResolvedValue([]);
  });
  it("exposes only profile fields and applies the active restaurant scope", async () => {
    const result = await service.getProfile(staff, 40);
    expect(result).toEqual({
      userId: 40,
      employeeId: 140,
      name: "Ana 40",
      position: "Sala",
      role: "Sala",
      avatarUrl: null,
    });
    expect(db.employee.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 40,
          restaurantId: 10,
          isActive: true,
          user: { isActive: true },
          restaurant: { isActive: true },
        },
      }),
    );
  });
  it("hides unavailable profiles and roles outside the staff policy", async () => {
    db.employee.findFirst.mockResolvedValue(null);
    await expect(service.getProfile(staff, 40)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    db.employee.findFirst.mockResolvedValue(employee(40, "unknown"));
    await expect(service.request(staff, 40)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(db.friendship.create).not.toHaveBeenCalled();
  });
  it.each([30, 0, -1, 1.5, 2147483648])(
    "rejects self friendship or invalid ID %s before writing",
    async (id) => {
      await expect(service.request(staff, id)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(db.friendship.create).not.toHaveBeenCalled();
    },
  );
  it("derives the requester from the session and locks a canonical pair", async () => {
    await service.request(staff, 40);
    expect(db.$queryRaw.mock.calls[0]!.slice(1)).toEqual([30, 40]);
    expect(db.friendship.create).toHaveBeenCalledWith({
      data: { requesterId: 30, addresseeId: 40, status: "pending" },
    });
  });
  it.each(["pending", "approved"])(
    "blocks an existing inverse %s relationship",
    async (status) => {
      db.friendship.findMany.mockResolvedValue([
        { requesterId: 40, addresseeId: 30, status },
      ]);
      await expect(service.request(staff, 40)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(db.friendship.create).not.toHaveBeenCalled();
    },
  );
  it("permits a new request after a rejection", async () => {
    db.friendship.findMany.mockResolvedValue([
      { requesterId: 40, addresseeId: 30, status: "rejected" },
    ]);
    await expect(service.request(staff, 40)).resolves.toEqual({
      status: "pending",
    });
  });
  it("does not let the sender or a third party accept a request", async () => {
    db.friendship.findFirst.mockResolvedValue(null);
    await expect(service.respond(staff, 40, "approved")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(db.friendship.findFirst).toHaveBeenCalledWith({
      where: { requesterId: 40, addresseeId: 30, status: "pending" },
    });
    expect(db.friendship.update).not.toHaveBeenCalled();
  });
  it.each(["approved", "rejected"] as const)(
    "allows the recipient to mark an incoming request %s",
    async (status) => {
      db.friendship.findFirst.mockResolvedValue({ id: 8 });
      await service.respond(staff, 40, status);
      expect(db.friendship.update).toHaveBeenCalledWith({
        where: { id: 8 },
        data: { status },
      });
    },
  );
  it("removes both directions for only the authenticated pair", async () => {
    await service.remove(staff, 40);
    expect(db.friendship.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { requesterId: 30, addresseeId: 40 },
          { requesterId: 40, addresseeId: 30 },
        ],
      },
    });
  });
  it("lists both friendship directions and excludes unknown or unavailable peers", async () => {
    db.employee.findMany.mockResolvedValue([
      employee(30),
      employee(40),
      employee(50),
      employee(60),
      employee(70, "customer"),
    ]);
    db.friendship.findMany.mockResolvedValue([
      { requesterId: 40, addresseeId: 30, status: "approved" },
      { requesterId: 30, addresseeId: 50, status: "pending" },
      { requesterId: 60, addresseeId: 30, status: "pending" },
      { requesterId: 80, addresseeId: 30, status: "approved" },
    ]);
    const result = await service.friends(staff);
    expect(result.friends.map((row) => row.userId)).toEqual([40]);
    expect(result.outgoing.map((row) => row.userId)).toEqual([50]);
    expect(result.incoming.map((row) => row.userId)).toEqual([60]);
  });
});
