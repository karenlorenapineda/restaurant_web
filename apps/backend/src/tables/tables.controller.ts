import { AllStaff } from "../auth/permissions/access-policy";
import { Controller, Get } from "@nestjs/common";
import { TablesService } from "./tables.service";
@AllStaff()
@Controller("tables")
export class TablesController {
  constructor(private readonly tables: TablesService) {}
  @Get()
  getTables() {
    return this.tables.getTables();
  }
}
