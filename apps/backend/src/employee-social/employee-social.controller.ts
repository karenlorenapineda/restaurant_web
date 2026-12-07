import { FileInterceptor } from "@nestjs/platform-express";
import { MAX_FILE_SIZE_BYTES } from "../files/files.constants";
import { NotifyOnSuccess } from "../notifications/notification-events";
import type { Request } from "express";
import { SESSION_COOKIE_NAME } from "../auth/session/session-cookie";
import { SessionTokenService } from "../auth/session/session-token.service";
import { EditOwnProfileDto } from "./own-profile.dto";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  Header,
} from "@nestjs/common";
import {
  StaffRoles,
  AllStaff,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { EmployeeSocialService } from "./employee-social.service";

import { FindStaffAccountDto, EnrollStaffDto } from "./staff-enrollment.dto";

@AllStaff()
@Controller("employee-social")
export class EmployeeSocialController {
  constructor(
    private readonly social: EmployeeSocialService,
    private readonly tokens: SessionTokenService,
  ) {}

  @Post("me/presence")
  @HttpCode(204)
  presence(@CurrentStaff() user: StaffSession, @Req() request: Request) {
    const token: unknown = request.cookies?.[SESSION_COOKIE_NAME];
    if (typeof token !== "string" || !token) throw new UnauthorizedException();
    return this.social.markPresent(user, this.tokens.hash(token));
  }

  @StaffRoles("admin")
  @Post("accounts/find")
  findAccount(@Body() data: FindStaffAccountDto) {
    return this.social.findAccount(data.email);
  }
  @StaffRoles("admin")
  @NotifyOnSuccess("employee.created")
  @Post("accounts/enroll")
  enroll(@CurrentStaff() user: StaffSession, @Body() data: EnrollStaffDto) {
    return this.social.enroll(user, data);
  }
  @Get("me")
  ownProfile(@CurrentStaff() user: StaffSession) {
    return this.social.ownProfile(user);
  }
  @NotifyOnSuccess("profile.updated")
  @Patch("me")
  editOwnProfile(
    @CurrentStaff() user: StaffSession,
    @Body() data: EditOwnProfileDto,
  ) {
    return this.social.editOwnProfile(user, data);
  }
  @Post("me/avatar")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  uploadAvatar(
    @CurrentStaff() user: StaffSession,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.social.uploadAvatar(user, file);
  }

  @Delete("me/avatar")
  removeAvatar(@CurrentStaff() user: StaffSession) {
    return this.social.removeAvatar(user);
  }

  @Get("profiles/:userId/avatar/:filename")
  @Header("X-Content-Type-Options", "nosniff")
  async avatar(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
    @Param("filename") filename: string,
  ) {
    const { stream, length, type } = await this.social.avatar(
      user,
      peerId,
      filename,
    );
    return new StreamableFile(stream, { length, type });
  }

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
  @NotifyOnSuccess("friendship.created")
  @Post("friends/:userId")
  request(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.request(user, peerId);
  }
  @NotifyOnSuccess("friendship.accepted")
  @Patch("friends/:userId/accept")
  accept(
    @CurrentStaff() user: StaffSession,
    @Param("userId", ParseIntPipe) peerId: number,
  ) {
    return this.social.respond(user, peerId, "approved");
  }
  @NotifyOnSuccess("friendship.rejected")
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
