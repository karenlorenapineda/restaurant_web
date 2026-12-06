import { PrismaAuthUserRepository } from "./prisma-auth-user.repository";
import { PrismaService } from "../../database/prisma.service";

describe("first account administrator", () => {
  function setup(count = 0) {
    const tx = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      user: {
        count: jest.fn().mockResolvedValue(count),
        create: jest.fn().mockImplementation(({ data }) => ({
          id: 1,
          isActive: true,
          ...data,
        })),
      },
      userRole: {
        upsert: jest.fn().mockResolvedValue({ id: 10 }),
        findUnique: jest.fn().mockResolvedValue({ id: 20 }),
      },
      language: { findFirst: jest.fn().mockResolvedValue({ id: 1 }) },
      restaurant: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 3 }),
      },
      employeePosition: {
        findFirst: jest.fn().mockResolvedValue({ id: 4 }),
        create: jest.fn(),
      },
      employee: { create: jest.fn().mockResolvedValue({ id: 5 }) },
      notification: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = { $transaction: jest.fn(async (callback) => callback(tx)) };
    const repository = new PrismaAuthUserRepository(
      prisma as unknown as PrismaService,
    );
    return { repository, tx };
  }

  it.each(["password", "google"])(
    "provisions the first %s account with a restaurant and employee",
    async (method) => {
      const { repository, tx } = setup();
      if (method === "password")
        await repository.createLocalUser({
          email: "admin@example.com",
          passwordHash: "hash",
        });
      else
        await repository.createOAuthUser({
          email: "admin@example.com",
          provider: "google",
          subject: "123",
        });
      expect(tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
        tx.user.count.mock.invocationCallOrder[0]!,
      );
      expect(tx.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ roleId: 10 }),
        }),
      );
      expect(tx.employee.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId: 1,
          restaurantId: 3,
          positionId: 4,
        }),
      });
    },
  );

  it("keeps later accounts public even when existing accounts are inactive", async () => {
    const { repository, tx } = setup(1);
    await repository.createLocalUser({
      email: "next@example.com",
      passwordHash: "hash",
    });
    expect(tx.user.count).toHaveBeenCalledWith();
    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ roleId: 20 }),
      }),
    );
    expect(tx.userRole.upsert).not.toHaveBeenCalled();
    expect(tx.employee.create).not.toHaveBeenCalled();
  });

  it("rejects an ambiguous restaurant instead of choosing one", async () => {
    const { repository, tx } = setup();
    tx.restaurant.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }] as never);
    await expect(
      repository.createLocalUser({
        email: "admin@example.com",
        passwordHash: "hash",
      }),
    ).rejects.toThrow("ambiguous");
    expect(tx.employee.create).not.toHaveBeenCalled();
  });
});
