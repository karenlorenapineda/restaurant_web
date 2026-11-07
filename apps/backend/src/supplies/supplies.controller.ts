import { AllStaff, StaffRoles } from "../auth/permissions/access-policy";
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  ParseIntPipe,
} from "@nestjs/common";
import { SuppliesService } from "./supplies.service";
import { CreateIngredientDto } from "../supplies/dto/create-ingredient.dto";
import { UpdateIngredientDto } from "../supplies/dto/update-ingredient.dto";

@AllStaff()
@Controller("supplies")
export class SuppliesController {
  constructor(private readonly suppliesService: SuppliesService) {}
  @Get()
  getIngredients() {
    return this.suppliesService.getIngredients();
  }

  @StaffRoles("admin")
  @Post()
  createIngredient(@Body() newIngredientData: CreateIngredientDto) {
    return this.suppliesService.createIngredient(newIngredientData);
  }

  @StaffRoles("admin")
  @Patch(":id")
  updateIngredient(
    @Param("id", ParseIntPipe) id: number,
    @Body() updateIngredientData: UpdateIngredientDto,
  ) {
    return this.suppliesService.updateIngredient(id, updateIngredientData);
  }

  @StaffRoles("admin")
  @Delete(":id")
  deleteIngredient(@Param("id", ParseIntPipe) id: number) {
    return this.suppliesService.deleteIngredient(id);
  }
}
