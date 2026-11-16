import { Transform } from "class-transformer";
import {
  IsEmail,
  IsInt,
  IsIn,
  IsNotEmpty,
  IsPositive,
  IsString,
  MaxLength,
} from "class-validator";
export class FindStaffAccountDto {
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;
}
export class EnrollStaffDto extends FindStaffAccountDto {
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
  @IsInt() @IsPositive() positionId: number;
  @IsIn(["staff", "kitchen"]) role: "staff" | "kitchen";
}
