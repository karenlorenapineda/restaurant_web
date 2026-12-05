import { NotifyOnSuccess } from "../notifications/notification-events";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
} from "@nestjs/common";
import { AllStaff, StaffRoles } from "../auth/permissions/access-policy";
import { OrdersService } from "./orders.service";
import { CreateOrderDto } from "./dto/create-order.dto";
import { UpdateOrderDto } from "./dto/update-order.dto";
import {
  CurrentUser,
  UserSessionPayload,
} from "./common/decorators/current-user.decorator";
@AllStaff()
@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}
  @Get()
  getOrders(@CurrentUser() user: UserSessionPayload) {
    return this.ordersService.getOrders(user.restaurantId);
  }
  @Get(":id")
  getOrder(
    @Param("id", ParseIntPipe) id: number,
    @CurrentUser() user: UserSessionPayload,
  ) {
    return this.ordersService.getOrder(id, user.restaurantId);
  }
  @StaffRoles("admin", "empleado")
  @NotifyOnSuccess("order.created")
  @Post()
  createOrder(
    @CurrentUser() user: UserSessionPayload,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.create(user.restaurantId, dto, user.employeeId);
  }
  @NotifyOnSuccess("order.updated")
  @Patch(":id/status")
  updateOrderStatus(
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: UpdateOrderDto,
    @CurrentUser() user: UserSessionPayload,
  ) {
    return this.ordersService.updateOrderStatus(
      id,
      dto.status,
      user.restaurantId,
    );
  }
}
