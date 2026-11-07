import { PublicRoute } from "../auth/permissions/access-policy";
import { Controller, Get } from "@nestjs/common";

import { HealthService } from "./health.service";

@PublicRoute()
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check() {
    return this.healthService.check();
  }
}
