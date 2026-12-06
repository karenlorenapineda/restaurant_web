import { NotifyOnSuccess } from "../notifications/notification-events";
import {
  AllStaff,
  StaffRoles,
  PublicRoute,
} from "../auth/permissions/access-policy";
import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
} from "@nestjs/common";
import { MenuService } from "./menu.service";
import { CreateMenuItemDto } from "./dto/create-menu-item.dto";
import { UpdateMenuItemDto } from "./dto/update-menu-item.dto";

@AllStaff()
@Controller("menu")
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @PublicRoute()
  @Get()
  getMenuSections() {
    return this.menuService.getMenuSections();
  }

  @PublicRoute()
  @Get("featured")
  getFeaturedMenuItems() {
    return this.menuService.getFeaturedMenuItems();
  }

  @Get("management")
  getManagementMenuData() {
    return this.menuService.getManagementMenuData();
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("menu.created")
  @Post()
  createMenuItem(@Body() newDishData: CreateMenuItemDto) {
    return this.menuService.createMenuItem(newDishData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("menu.updated")
  @Patch(":id")
  updateMenuItem(
    @Param("id", ParseIntPipe) id: number,
    @Body() updateData: UpdateMenuItemDto,
  ) {
    return this.menuService.updateMenuItem(id, updateData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("menu.deleted")
  @Delete(":id")
  deleteMenuItem(@Param("id", ParseIntPipe) id: number) {
    return this.menuService.deleteMenuItem(id);
  }
}
