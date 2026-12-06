import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";
import {
  AllStaff,
  CurrentStaff,
  StaffSession,
} from "../auth/permissions/access-policy";
import { ChatAccessService } from "./chat-access.service";
import { SendMessageDto } from "./dto/send-message.dto";
@AllStaff()
@Controller("chat")
export class ChatController {
  constructor(private readonly chat: ChatAccessService) {}
  @Post("send")
  sendMessage(@Body() dto: SendMessageDto, @CurrentStaff() user: StaffSession) {
    return this.chat.send(user, dto);
  }
  @Get("conversation/:userA/:userB")
  getConversation(
    @Param("userA", ParseIntPipe) a: number,
    @Param("userB", ParseIntPipe) b: number,
    @CurrentStaff() user: StaffSession,
  ) {
    return this.chat.conversation(user, a, b);
  }
}
