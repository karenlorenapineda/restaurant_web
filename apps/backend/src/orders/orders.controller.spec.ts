const staff = {
  userId: 30,
  employeeId: 20,
  restaurantId: 10,
  email: "staff@example.test",
  name: "Test Staff",
  roleLabel: "Admin",
  role: "admin" as const,
};
import { OrderType, OrderStatus } from "@prisma/client";
import { Test, TestingModule } from "@nestjs/testing";
import { AuthRateLimitService } from "../auth/rate-limit/auth-rate-limit.service";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";

describe("OrdersController", () => {
  let controller: OrdersController;
  let ordersService: {
    getOrders: jest.Mock;
    getOrder: jest.Mock;
    create: jest.Mock;
    createOnline: jest.Mock;
    updateOrderStatus: jest.Mock;
  };

  beforeEach(async () => {
    ordersService = {
      getOrders: jest.fn(),
      getOrder: jest.fn(),
      create: jest.fn(),
      createOnline: jest.fn(),
      updateOrderStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [
        { provide: AuthRateLimitService, useValue: { reserve: jest.fn() } },
        {
          provide: OrdersService,
          useValue: ordersService,
        },
      ],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it("should be defined", () => {
    expect(controller).toBeDefined();
  });

  describe("getOrders", () => {
    it("should call the service and return its result", async () => {
      const orders = [{ id: 1 }, { id: 2 }];
      ordersService.getOrders.mockResolvedValue(orders);

      await expect(controller.getOrders(staff)).resolves.toEqual(orders);
      expect(ordersService.getOrders).toHaveBeenCalledTimes(1);
    });
  });

  describe("getOrder", () => {
    it("should call the service with the order ID", async () => {
      const order = { id: 5 };
      ordersService.getOrder.mockResolvedValue(order);

      await expect(controller.getOrder(5, staff)).resolves.toEqual(order);
      expect(ordersService.getOrder).toHaveBeenCalledWith(5, 10);
    });
  });

  describe("createOrder", () => {
    it("should pass the user session and DTO to the service", async () => {
      const user = {
        userId: 30,
        email: "test@example.com",
        role: "admin" as const,
        roleLabel: "Admin",
        name: "Test",
        restaurantId: 10,
        employeeId: 20,
      };

      const dto = {
        type: OrderType.takeaway,
        items: [
          {
            itemId: 1,
            quantity: 2,
          },
        ],
      };

      const createdOrder = { id: 1 };

      ordersService.create.mockResolvedValue(createdOrder);

      await expect(controller.createOrder(user, dto)).resolves.toEqual(
        createdOrder,
      );

      expect(ordersService.create).toHaveBeenCalledWith(10, dto, 20);
    });
  });

  it("passes the online checkout payload to the public order service", async () => {
    const checkout = {
      type: OrderType.takeaway,
      customerName: "Online customer",
      customerPhone: "600123456",
      items: [{ itemId: 1, quantity: 2 }],
    };
    const receipt = { id: 1, total: "7.00", status: OrderStatus.queued };
    ordersService.createOnline.mockResolvedValue(receipt);

    await expect(controller.createOnlineOrder(checkout)).resolves.toEqual(
      receipt,
    );
    expect(ordersService.createOnline).toHaveBeenCalledWith(checkout);
    expect(ordersService.create).not.toHaveBeenCalled();
  });

  describe("updateOrderStatus", () => {
    it("should pass the order ID and new status to the service", async () => {
      const result = {
        id: 1,
        status: OrderStatus.preparing,
      };

      ordersService.updateOrderStatus.mockResolvedValue(result);

      await expect(
        controller.updateOrderStatus(
          1,
          {
            status: OrderStatus.preparing,
          },
          staff,
        ),
      ).resolves.toEqual(result);

      expect(ordersService.updateOrderStatus).toHaveBeenCalledWith(
        1,
        OrderStatus.preparing,
        10,
      );
    });
  });
});
