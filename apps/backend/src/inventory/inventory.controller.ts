import { NotifyOnSuccess } from "../notifications/notification-events";
import { AllStaff, StaffRoles } from "../auth/permissions/access-policy";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
} from "@nestjs/common";
import { InventoryService } from "./inventory.service";
import { CreateInventoryItemDto } from "./dto/create-inventory-item.dto";
import { UpdateInventoryItemDto } from "./dto/update-inventory-item.dto";

@AllStaff()
@Controller("inventory")
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  getInventoryItems() {
    return this.inventoryService.getInventoryItems();
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("inventory.created")
  @Post()
  createInventoryItem(@Body() newItemData: CreateInventoryItemDto) {
    return this.inventoryService.createInventoryItem(newItemData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("inventory.updated")
  @Patch(":id")
  updateInventoryItem(
    @Param("id", ParseIntPipe) id: number,
    @Body() updateData: UpdateInventoryItemDto,
  ) {
    return this.inventoryService.updateInventoryItem(id, updateData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("inventory.deleted")
  @Delete(":id")
  deleteInventoryItem(@Param("id", ParseIntPipe) id: number) {
    return this.inventoryService.deleteInventoryItem(id);
  }
}
