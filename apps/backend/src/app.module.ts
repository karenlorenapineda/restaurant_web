import { NotificationsModule } from "./notifications/notifications.module";
import { UserManagementModule } from "./user-management/user-management.module";
import { AuthModule } from "./auth/auth.module";
import { TablesModule } from "./tables/tables.module";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { AnalyticsModule } from "./analytics/analytics.module";
import { UserActivityModule } from "./user-activity/user-activity.module";
import { DatabaseModule } from "./database/database.module";
import { FilesModule } from "./files/files.module";
import { HealthModule } from "./health/health.module";
import { MenuModule } from "./menu/menu.module";
import { InventoryModule } from "./inventory/inventory.module";
import { SuppliesModule } from "./supplies/supplies.module";
import { UnitsModule } from "./units/units.module";
import { RecipesModule } from "./recipes/recipes.module";
import { CategoriesModule } from "./categories/categories.module";
import { EmployeesModule } from "./employees/employees.module";
import { OrdersModule } from "./orders/orders.module";
import { RestaurantModule } from "./restaurant/restaurant.module";
import { ChatModule } from "./chat/chat.module";
import { EmployeeSocialModule } from "./employee-social/employee-social.module";
import { SharedOrdersModule } from "./shared-orders/shared-orders.module";

function validateEnvironment(config: Record<string, unknown>) {
  const databaseUrl = config.DATABASE_URL;

  if (typeof databaseUrl !== "string" || databaseUrl.length === 0) {
    throw new Error("DATABASE_URL is required");
  }

  return config;
}

@Module({
  imports: [
    UserManagementModule,
    ConfigModule.forRoot({
      cache: true,
      isGlobal: true,
      validate: validateEnvironment,
    }),
    DatabaseModule,
    AuthModule,
    NotificationsModule,
    HealthModule,
    FilesModule,
    MenuModule,
    InventoryModule,
    SuppliesModule,
    UnitsModule,
    RecipesModule,
    CategoriesModule,
    EmployeesModule,
    TablesModule,
    OrdersModule,
    RestaurantModule,
    ChatModule,
    EmployeeSocialModule,
    AnalyticsModule,
    UserActivityModule,
    SharedOrdersModule,
  ],
})
export class AppModule {}
