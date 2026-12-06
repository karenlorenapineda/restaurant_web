import {
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
  Max,
  MaxLength,
} from "class-validator";
export class SendMessageDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  receiverId: number;
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  message: string;
}
export class JoinChatDto {
  // Retained for old clients; it can only equal the authenticated user's ID.
  @IsInt()
  @Min(1)
  @Max(2147483647)
  userId: number;
}
