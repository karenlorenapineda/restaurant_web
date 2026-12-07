import { Module } from "@nestjs/common";
import { FilesModule } from "../files/files.module";
import { EmployeeSocialController } from "./employee-social.controller";
import { EmployeeSocialService } from "./employee-social.service";
@Module({
  imports: [FilesModule],
  controllers: [EmployeeSocialController],
  providers: [EmployeeSocialService],
})
export class EmployeeSocialModule {}
