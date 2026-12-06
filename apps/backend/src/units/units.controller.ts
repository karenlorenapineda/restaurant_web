import { AllStaff } from "../auth/permissions/access-policy";
import { Controller, Get } from "@nestjs/common";
import { UnitsService } from "./units.service";

@AllStaff()
@Controller("units")
export class UnitsController {
  constructor(private readonly unitService: UnitsService) {}
  @Get()
  getUnits() {
    return this.unitService.getUnits();
  }
}
