import { Test, TestingModule } from "@nestjs/testing";
import {
  ConflictException,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { OrderStatus, Prisma, OrderType } from "@prisma/client";
import { OrdersService } from "./orders.service";
import { PrismaService } from "../database/prisma.service";

describe("OrdersService", () => {
  let service: OrdersService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      order: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $queryRaw: jest.fn(),
      orderDetailModification: { deleteMany: jest.fn() },
      orderDetail: { deleteMany: jest.fn() },
      orderStatusHistory: { deleteMany: jest.fn() },
      payment: { deleteMany: jest.fn() },
      bill: { deleteMany: jest.fn() },
      ingredient: {
        update: jest.fn(),
      },
    };

    prismaMock.$transaction = jest.fn((callback) => callback(prismaMock));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("deletes a cancelled order and its dependent rows within one transaction", async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ status: OrderStatus.cancelled }]);
    await service.deleteCancelledOrder(1, 10);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.$queryRaw).toHaveBeenCalledWith(expect.anything(), 1, 10);
    expect(prismaMock.orderDetailModification.deleteMany).toHaveBeenCalledWith({
      where: { orderDetail: { orderId: 1 } },
    });
    for (const table of [
      "orderDetail",
      "orderStatusHistory",
      "payment",
      "bill",
    ]) {
      const deleteMany = prismaMock[table].deleteMany;
      expect(deleteMany).toHaveBeenCalledWith({ where: { orderId: 1 } });
      expect(deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
        prismaMock.order.delete.mock.invocationCallOrder[0],
      );
    }
    expect(prismaMock.order.delete).toHaveBeenCalledWith({
      where: { id: 1, restaurantId: 10 },
    });
    expect(prismaMock.ingredient.update).not.toHaveBeenCalled();
  });

  it("does not delete active orders or orders outside the restaurant", async () => {
    prismaMock.$queryRaw
      .mockResolvedValueOnce([{ status: OrderStatus.ready }])
      .mockResolvedValueOnce([]);
    await expect(service.deleteCancelledOrder(1, 10)).rejects.toThrow(
      ConflictException,
    );
    await expect(service.deleteCancelledOrder(1, 20)).rejects.toThrow(
      NotFoundException,
    );
    expect(
      prismaMock.orderDetailModification.deleteMany,
    ).not.toHaveBeenCalled();
    expect(prismaMock.order.delete).not.toHaveBeenCalled();
  });

  describe("updateOrderStatus", () => {
    it("should throw ConflictException when the order status has already changed", async () => {
      prismaMock.order.findUnique.mockResolvedValue({
        id: 1,
        status: OrderStatus.queued,
        orderDetails: [],
      });

      prismaMock.order.updateMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        service.updateOrderStatus(1, OrderStatus.preparing, 10),
      ).rejects.toThrow(ConflictException);

      expect(prismaMock.ingredient.update).not.toHaveBeenCalled();
      expect(prismaMock.order.update).not.toHaveBeenCalled();
    });
  });
  it("should deduct ingredients and record history when moving an order to preparing", async () => {
    prismaMock.order.findUnique.mockResolvedValue({
      id: 1,
      status: OrderStatus.queued,
      orderDetails: [],
    });

    prismaMock.order.updateMany.mockResolvedValue({
      count: 1,
    });

    prismaMock.order.update.mockResolvedValue({
      id: 1,
      statusHistory: [{ status: OrderStatus.preparing }],
    });

    const result = await service.updateOrderStatus(
      1,
      OrderStatus.preparing,
      10,
    );

    expect(prismaMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 1,
        restaurantId: 10,
        status: OrderStatus.queued,
      },
      data: {
        status: OrderStatus.preparing,
      },
    });

    expect(prismaMock.order.update).toHaveBeenCalledWith({
      where: { id: 1, restaurantId: 10 },
      data: {
        statusHistory: {
          create: { status: OrderStatus.preparing },
        },
      },
      include: { statusHistory: true },
    });

    expect(result.statusHistory).toEqual([{ status: OrderStatus.preparing }]);
  });
  it("should deduct the correct ingredient quantity when moving an order to preparing", async () => {
    const unit = {
      id: 1,
      name: "gram",
      type: "weight",
      baseFactor: new Prisma.Decimal(1),
    };

    const recipe = {
      id: 10,
      ingredientId: 20,
      quantity: new Prisma.Decimal(50),
      unitId: 1,
      unit,
      ingredient: {
        id: 20,
        unit,
      },
    };

    prismaMock.order.findUnique.mockResolvedValue({
      id: 1,
      status: OrderStatus.queued,
      orderDetails: [
        {
          quantity: 2,
          modifications: [],
          item: {
            recipes: [recipe],
          },
        },
      ],
    });

    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });

    prismaMock.ingredient.update.mockResolvedValue({});
    prismaMock.order.update.mockResolvedValue({
      id: 1,
      statusHistory: [{ status: OrderStatus.preparing }],
    });

    await service.updateOrderStatus(1, OrderStatus.preparing, 10);

    expect(prismaMock.ingredient.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.ingredient.update).toHaveBeenCalledWith({
      where: { id: 20 },
      data: {
        currentStock: {
          decrement: new Prisma.Decimal(100),
        },
      },
    });
  });
  it("should not deduct ingredients excluded by order modifications", async () => {
    const unit = {
      id: 1,
      name: "gram",
      type: "weight",
      baseFactor: new Prisma.Decimal(1),
    };

    const recipe = {
      id: 10,
      ingredientId: 20,
      quantity: new Prisma.Decimal(50),
      unitId: 1,
      unit,
      ingredient: {
        id: 20,
        unit,
      },
    };

    prismaMock.order.findUnique.mockResolvedValue({
      id: 1,
      status: OrderStatus.queued,
      orderDetails: [
        {
          quantity: 2,
          modifications: [{ recipeId: 10 }],
          item: {
            recipes: [recipe],
          },
        },
      ],
    });

    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.update.mockResolvedValue({
      id: 1,
      statusHistory: [{ status: OrderStatus.preparing }],
    });

    await service.updateOrderStatus(1, OrderStatus.preparing, 10);

    expect(prismaMock.ingredient.update).not.toHaveBeenCalled();
  });
  it("should not record order history if ingredient deduction fails", async () => {
    const unit = {
      id: 1,
      name: "gram",
      type: "weight",
      baseFactor: new Prisma.Decimal(1),
    };

    const recipe = {
      id: 10,
      ingredientId: 20,
      quantity: new Prisma.Decimal(50),
      unitId: 1,
      unit,
      ingredient: {
        id: 20,
        unit,
      },
    };

    prismaMock.order.findUnique.mockResolvedValue({
      id: 1,
      status: OrderStatus.queued,
      orderDetails: [
        {
          quantity: 2,
          modifications: [],
          item: {
            recipes: [recipe],
          },
        },
      ],
    });

    prismaMock.order.updateMany.mockResolvedValue({ count: 1 });

    prismaMock.ingredient.update.mockRejectedValue(new Error("Database error"));

    await expect(
      service.updateOrderStatus(1, OrderStatus.preparing, 10),
    ).rejects.toThrow("Database error");

    expect(prismaMock.order.update).not.toHaveBeenCalled();
  });

  describe("create", () => {
    it("rejects an empty order before starting a transaction", async () => {
      await expect(
        service.create(1, {
          type: OrderType.takeaway,
          items: [],
        }),
      ).rejects.toThrow(
        new BadRequestException("Order must contain at least one item."),
      );

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });
  });
});
