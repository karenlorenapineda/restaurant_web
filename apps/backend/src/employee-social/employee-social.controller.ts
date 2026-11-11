import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  AllStaff,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { EmployeeSocialService } from "./employee-social.service";

@AllStaff()
@Controller("employee-social")
export class EmployeeSocialController {
  constructor(private readonly social: EmployeeSocialService) {}
  @Get("directory")
  directory(@CurrentStaff() user: StaffSession) {
    return this.social.directory(user);
  }
  @Get("profiles/:userId")
  profile(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.getProfile(user, peerId);
  }
  @Get("friends")
  friends(@CurrentStaff() user: StaffSession) {
    return this.social.friends(user);
  }
  @Post("friends/:userId")
  request(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.request(user, peerId);
  }
  @Patch("friends/:userId/accept")
  accept(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.respond(user, peerId, "approved");
  }
  @Patch("friends/:userId/reject")
  reject(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.respond(user, peerId, "rejected");
  }
  @Delete("friends/:userId")
  @HttpCode(204)
  remove(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.remove(user, peerId);
  }
}
