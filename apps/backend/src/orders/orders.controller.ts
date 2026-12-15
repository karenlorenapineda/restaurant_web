import { NotifyOnSuccess } from "../notifications/notification-events";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  UseGuards,
} from "@nestjs/common";
import {
  AllStaff,
  PublicRoute,
  StaffRoles,
} from "../auth/permissions/access-policy";
import { AuthOriginGuard } from "../auth/guard/auth-origin.guard";
import { ThrottleAttempts } from "../auth/rate-limit/auth-rate-limit.guard";
import { CreateOnlineOrderDto } from "./dto/create-online-order.dto";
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
  @PublicRoute()
  @ThrottleAttempts("online-order")
  @UseGuards(AuthOriginGuard)
  @Post("online")
  createOnlineOrder(@Body() dto: CreateOnlineOrderDto) {
    return this.ordersService.createOnline(dto);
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

  @StaffRoles("admin")
  @NotifyOnSuccess("order.deleted")
  @Delete(":id")
  @HttpCode(204)
  deleteCancelledOrder(
    @Param("id", ParseIntPipe) id: number,
    @CurrentUser() user: UserSessionPayload,
  ) {
    return this.ordersService.deleteCancelledOrder(id, user.restaurantId);
  }
}
