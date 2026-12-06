import { NotifyOnSuccess } from "../notifications/notification-events";
import {
  AllStaff,
  StaffRoles,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseIntPipe,
} from "@nestjs/common";
import { EmployeesService } from "./employees.service";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";
import { CreateEmployeeDto } from "./dto/create-employee.dto";

@AllStaff()
@Controller("employees")
export class EmployeesController {
  constructor(private readonly employeService: EmployeesService) {}

  @Get("positions")
  getPositions() {
    return this.employeService.getPositions();
  }

  @Get()
  getEmployees(@CurrentStaff() user: StaffSession) {
    return this.employeService.getEmployees(
      user.restaurantId,
      user.role === "admin",
    );
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("employee.created")
  @Post()
  createEmployee(
    @Body() createEmployeeData: CreateEmployeeDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.employeService.createEmployee(
      createEmployeeData,
      user.restaurantId,
    );
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("employee.updated")
  @Patch(":id")
  updateEmployee(
    @Param("id", ParseIntPipe) id: number,
    @Body() updateEmployeData: UpdateEmployeeDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.employeService.updateEmployee(
      id,
      updateEmployeData,
      user.restaurantId,
    );
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("employee.updated")
  @Patch(":id/activate")
  activateEmployee(
    @Param("id", ParseIntPipe) id: number,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.employeService.activateEmployee(id, user.restaurantId);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("employee.deleted")
  @Patch(":id/deactivate")
  deactivateEmployee(
    @Param("id", ParseIntPipe) id: number,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.employeService.deactivateEmployee(id, user.restaurantId);
  }
}
