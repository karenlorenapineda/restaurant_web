import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  CurrentStaff,
  StaffRoles,
  StaffSession,
} from "../auth/permissions/access-policy";
import { UserManagementService } from "./user-management.service";
import {
  ChangeUserRoleDto,
  TransferAdminDto,
  EditManagedUserDto,
} from "./user-management.dto";
@StaffRoles("admin")
@Controller("managed-users")
export class UserManagementController {
  constructor(private readonly users: UserManagementService) {}
  @Get() list(@CurrentStaff() actor: StaffSession) {
    return this.users.list(actor);
  }
  @Post("transfer") transfer(
    @CurrentStaff() actor: StaffSession,
    @Body() data: TransferAdminDto,
  ) {
    return this.users.transfer(actor, data.targetUserId);
  }
  @Get(":id") get(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.users.get(actor, id);
  }
  @Patch(":id") edit(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
    @Body() data: EditManagedUserDto,
  ) {
    return this.users.edit(actor, id, data);
  }
  @Patch(":id/role") role(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
    @Body() data: ChangeUserRoleDto,
  ) {
    return this.users.changeRole(actor, id, data.role);
  }
  @Post(":id/block") block(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.users.state(actor, id, "block");
  }
  @Post(":id/activate") activate(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.users.state(actor, id, "activate");
  }
  @Delete(":id") remove(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.users.state(actor, id, "delete");
  }
  @Post(":id/restore") restore(
    @CurrentStaff() actor: StaffSession,
    @Param("id", ParseIntPipe) id: number,
  ) {
    return this.users.state(actor, id, "restore");
  }
}
