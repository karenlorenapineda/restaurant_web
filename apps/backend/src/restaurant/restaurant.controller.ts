import { Controller, Get } from "@nestjs/common";
import {
  AllStaff,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { RestaurantService } from "./restaurant.service";
@AllStaff()
@Controller("restaurant")
export class RestaurantController {
  constructor(private readonly restaurantService: RestaurantService) {}
  @Get()
  getRestaurants(@CurrentStaff() user: StaffSession) {
    return this.restaurantService.getRestaurants(user.restaurantId);
  }
}
