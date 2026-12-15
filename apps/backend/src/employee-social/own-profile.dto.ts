import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from "class-validator";
export class EditOwnProfileDto {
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
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @ValidateIf((_profile, value) => value !== undefined)
  @IsString()
  @MaxLength(255)
  phone?: string;
}
