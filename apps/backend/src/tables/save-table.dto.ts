import { Transform } from "class-transformer";
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class SaveTableDto {
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  tableNumber: string;

  @IsInt()
  @Min(1)
  @Max(2147483647)
  capacity: number;
}
