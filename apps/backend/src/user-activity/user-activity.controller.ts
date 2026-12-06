import {
  StaffRoles,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { restaurantScope } from "../auth/permissions/restaurant-scope";
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";

import { AnalyticsQueryDto } from "../analytics/dto/analytics-query.dto";
import { TimeSeriesQueryDto } from "./dto/time-series-query.dto";
import { TopUsersQueryDto } from "./dto/top-users-query.dto";
import { UserActivityExportQueryDto } from "./dto/user-activity-export-query.dto";
import { UserActivityService } from "./user-activity.service";

@StaffRoles("admin")
@Controller("user-activity")
export class UserActivityController {
  constructor(private readonly service: UserActivityService) {}

  @Get("summary")
  getSummary(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getSummary(restaurantScope(query, actor));
  }

  @Get("signups-over-time")
  getSignupsOverTime(
    @Query() query: TimeSeriesQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getSignupsOverTime(restaurantScope(query, actor));
  }

  @Get("chat-activity-over-time")
  getChatActivityOverTime(
    @Query() query: TimeSeriesQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getChatActivityOverTime(restaurantScope(query, actor));
  }

  @Get("users-by-role")
  getUsersByRole(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getUsersByRole(restaurantScope(query, actor));
  }

  @Get("top-active-users")
  getTopActiveUsers(
    @Query() query: TopUsersQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getTopActiveUsers(restaurantScope(query, actor));
  }

  @Get("insights")
  getInsights(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() actor: StaffSession,
  ) {
    return this.service.getInsights(restaurantScope(query, actor));
  }

  @Get("export/csv")
  async exportCsv(
    @Query() query: UserActivityExportQueryDto,
    @CurrentStaff() actor: StaffSession,
    @Res() res: Response,
  ) {
    const { filename, content } = await this.service.exportCsv(
      restaurantScope(query, actor),
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Get("export/pdf")
  async exportPdf(
    @Query() query: UserActivityExportQueryDto,
    @CurrentStaff() actor: StaffSession,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.service.exportPdf(
      restaurantScope(query, actor),
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
