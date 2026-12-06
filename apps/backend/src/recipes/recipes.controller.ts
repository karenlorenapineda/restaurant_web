import { NotifyOnSuccess } from "../notifications/notification-events";
import { AllStaff, StaffRoles } from "../auth/permissions/access-policy";
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseIntPipe,
} from "@nestjs/common";
import { RecipesService } from "./recipes.service";
import { CreateRecipeDto } from "./dto/create-recipe.dto";
import { UpdateRecipeDto } from "./dto/update-recipe.dto";
import { DeleteRecipeDto } from "./dto/delete-recipes.dto";

@AllStaff()
@Controller("recipes")
export class RecipesController {
  constructor(private readonly recipeService: RecipesService) {}

  @Get()
  getRecipes() {
    return this.recipeService.getRecipes();
  }

  @Get(":dishId")
  getRecipesDish(@Param("dishId", ParseIntPipe) dishId: number) {
    return this.recipeService.getRecipesDish(dishId);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("recipe.created")
  @Post()
  createRecipes(@Body() newRecipeData: CreateRecipeDto) {
    return this.recipeService.createRecipes(newRecipeData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("recipe.updated")
  @Patch()
  updateRecipes(@Body() updateRecipeData: UpdateRecipeDto) {
    return this.recipeService.updateRecipes(updateRecipeData);
  }

  @StaffRoles("admin")
  @NotifyOnSuccess("recipe.deleted")
  @Delete()
  deleteRecipes(@Body() deleteRecipeData: DeleteRecipeDto) {
    return this.recipeService.deleteRecipes(deleteRecipeData.ids);
  }
}
