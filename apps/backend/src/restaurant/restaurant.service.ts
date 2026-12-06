import { Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service";

@Injectable()
export class RestaurantService {
  constructor(private readonly prisma: PrismaService) {}

  async getRestaurants(restaurantId: number) {
    return await this.prisma.restaurant.findMany({
      where: { id: restaurantId, isActive: true },
    });
  }
}
