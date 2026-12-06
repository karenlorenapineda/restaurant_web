import {
  StaffRoles,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { restaurantScope } from "../auth/permissions/restaurant-scope";
import { Controller, Get, Query, Res } from "@nestjs/common";
import type { Response } from "express";

import { AnalyticsService } from "./analytics.service";
import { AnalyticsQueryDto } from "./dto/analytics-query.dto";
import { ExportQueryDto } from "./dto/export-query.dto";
import { RevenueOverTimeQueryDto } from "./dto/revenue-over-time-query.dto";
import { TopMenuItemsQueryDto } from "./dto/top-menu-items-query.dto";

@StaffRoles("admin")
@Controller("analytics")
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get("summary")
  getSummary(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getSummary(restaurantScope(query, user));
  }

  @Get("revenue-over-time")
  getRevenueOverTime(
    @Query() query: RevenueOverTimeQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getRevenueOverTime(
      restaurantScope(query, user),
    );
  }

  @Get("orders-by-status")
  getOrdersByStatus(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getOrdersByStatus(
      restaurantScope(query, user),
    );
  }

  @Get("top-menu-items")
  getTopMenuItems(
    @Query() query: TopMenuItemsQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getTopMenuItems(restaurantScope(query, user));
  }

  @Get("sales-by-category")
  getSalesByCategory(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getSalesByCategory(
      restaurantScope(query, user),
    );
  }

  @Get("payment-methods")
  getPaymentMethodsBreakdown(
    @Query() query: AnalyticsQueryDto,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.analyticsService.getPaymentMethodsBreakdown(
      restaurantScope(query, user),
    );
  }

  @Get("export/csv")
  async exportCsv(
    @Query() query: ExportQueryDto,
    @CurrentStaff() user: StaffSession,
    @Res() res: Response,
  ) {
    const { filename, content } = await this.analyticsService.exportCsv(
      restaurantScope(query, user),
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Get("export/pdf")
  async exportPdf(
    @Query() query: ExportQueryDto,
    @CurrentStaff() user: StaffSession,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.analyticsService.exportPdf(
      restaurantScope(query, user),
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(buffer);
  }
}
