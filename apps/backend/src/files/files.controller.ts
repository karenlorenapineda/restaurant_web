import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";
import {
  CurrentStaff,
  PublicRoute,
  StaffRoles,
  type StaffSession,
} from "../auth/permissions/access-policy";
import { StaffAccessService } from "../auth/permissions/staff-access.service";
import { SESSION_COOKIE_NAME } from "../auth/session/session-cookie";
import { PrismaService } from "../database/prisma.service";

import { MAX_FILE_SIZE_BYTES } from "./files.constants";
import { FilesService, fileContentUrl } from "./files.service";
import { OwnerId } from "./owner-id.decorator";

// RFC 5987 encoding for non-ASCII names in Content-Disposition.
function encodeFilename(name: string): string {
  return encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

// TODO (after merging authentication): add @UseGuards(<auth guard>) here,
// unless the auth branch registers a global guard.
@Controller("files")
export class FilesController {
  constructor(
    private readonly filesService: FilesService,
    private readonly prisma: PrismaService,
    private readonly staffAccess: StaffAccessService,
  ) {}

  @StaffRoles("admin")
  @Post("menu-images")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  uploadMenuImage(
    @CurrentStaff() staff: StaffSession,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.filesService.uploadMenuImage(staff.userId, file);
  }

  // No `storage` option => multer keeps the upload in memory, which lets the
  // service check the magic bytes before anything touches the disk.
  @Post()
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
    }),
  )
  upload(
    @OwnerId() ownerId: number,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.filesService.upload(ownerId, file);
  }

  @Get()
  list(@OwnerId() ownerId: number) {
    return this.filesService.list(ownerId);
  }

  @Get(":id")
  get(@OwnerId() ownerId: number, @Param("id", ParseUUIDPipe) id: string) {
    return this.filesService.get(ownerId, id);
  }

  @PublicRoute()
  @Get(":id/content")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async content(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("download") download?: string,
  ): Promise<StreamableFile> {
    const dish = await this.prisma.menuItem.findFirst({
      where: { imageUrl: fileContentUrl(id) },
      orderBy: { isAvailable: "desc" },
      select: { isAvailable: true },
    });

    let draftOwnerId: number | undefined;
    if (!dish?.isAvailable) {
      const staff = await this.staffAccess.fromToken(
        request.cookies?.[SESSION_COOKIE_NAME],
      );
      if (!dish) {
        if (staff.role !== "admin")
          throw new NotFoundException("Menu image not found");
        draftOwnerId = staff.userId;
      }
    }

    const { metadata, size, stream } = await this.filesService.openMenuImage(
      id,
      draftOwnerId,
    );
    const disposition = download === "1" ? "attachment" : "inline";
    return new StreamableFile(stream, {
      type: metadata.mimeType,
      length: size,
      disposition: `${disposition}; filename*=UTF-8''${encodeFilename(metadata.originalName)}`,
    });
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(
    @OwnerId() ownerId: number,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.filesService.remove(ownerId, id);
  }
}
