import { Transform } from "class-transformer";
import {
  IsIn,
  IsOptional,
  ValidateIf,
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Max,
  MaxLength,
} from "class-validator";
export class ChangeUserRoleDto {
  @IsIn(["admin", "staff", "kitchen"]) role: "admin" | "staff" | "kitchen";
}
export class TransferAdminDto {
  @IsInt() @IsPositive() @Max(2147483647) targetUserId: number;
}
export class EditManagedUserDto {
  @IsOptional() @IsString() @MaxLength(255) phone?: string;
  @ValidateIf((_o, value) => value !== undefined)
  @IsInt()
  @IsPositive()
  @Max(2147483647)
  positionId?: number;
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  firstName: string;
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  lastName: string;
}
