import { AllStaff, StaffRoles } from "../auth/permissions/access-policy";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from "@nestjs/common";
import { TablesService } from "./tables.service";
import { SaveTableDto } from "./save-table.dto";
@AllStaff()
@Controller("tables")
export class TablesController {
  constructor(private readonly tables: TablesService) {}
  @Get()
  getTables() {
    return this.tables.getTables();
  }

  @StaffRoles("admin")
  @Post()
  createTable(@Body() data: SaveTableDto) {
    return this.tables.saveTable(data);
  }

  @StaffRoles("admin")
  @Patch(":id")
  updateTable(
    @Param("id", ParseIntPipe) id: number,
    @Body() data: SaveTableDto,
  ) {
    return this.tables.saveTable(data, id);
  }
}
