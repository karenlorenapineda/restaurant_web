import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

const trimText = ({ value }: { value: unknown }) =>
  typeof value === "string" ? value.trim() : value;

class OnlineOrderItemDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  itemId: number;

  @IsInt()
  @Min(1)
  @Max(99)
  quantity: number;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateOnlineOrderDto {
  @IsIn(["takeaway", "delivery"])
  type: "takeaway" | "delivery";

  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  customerName: string;

  @Transform(trimText)
  @IsString()
  @Matches(/^(?=(?:[^0-9]*[0-9]){6})[+0-9 ().-]{6,32}$/)
  customerPhone: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  customerAddress?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(99)
  @ValidateNested({ each: true })
  @Type(() => OnlineOrderItemDto)
  items: OnlineOrderItemDto[];
}
