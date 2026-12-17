import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { AiQuotaService } from './services/ai-quota.service';
import { PhoneticLookupService } from './services/phonetic-lookup.service';
import { AiChatService } from './services/ai-chat.service';
import { PhoneticLookupDto } from './dto/phonetic-lookup.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('AI Assistant & Phonetic Lookup (003)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('ai-chat')
export class AiChatController {
  constructor(
    private readonly quotaService: AiQuotaService,
    private readonly phoneticLookupService: PhoneticLookupService,
    private readonly aiChatService: AiChatService,
  ) {}

  @Get('quota')
  async getQuota(@CurrentUser() user: AuthenticatedUser) {
    return this.quotaService.getQuotaStatus(user.id);
  }

  @Post('phonetic-lookup')
  @HttpCode(HttpStatus.OK)
  async phoneticLookup(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PhoneticLookupDto,
  ) {
    return this.phoneticLookupService.lookup(user.id, dto.query);
  }

  @Get('conversations')
  async listConversations(@CurrentUser() user: AuthenticatedUser) {
    return this.aiChatService.listConversations(user.id);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  async createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateConversationDto,
  ) {
    return this.aiChatService.createConversation(user.id, dto);
  }

  @Get('conversations/:conversationId')
  async getConversationDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseIntPipe) conversationId: number,
  ) {
    return this.aiChatService.getConversationDetail(user.id, conversationId);
  }

  @Delete('conversations/:conversationId')
  @HttpCode(HttpStatus.OK)
  async deleteConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseIntPipe) conversationId: number,
  ) {
    return this.aiChatService.deleteConversation(user.id, conversationId);
  }

  @Post('conversations/:conversationId/messages')
  @HttpCode(HttpStatus.OK)
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.aiChatService.sendMessage(user.id, conversationId, dto);
  }
}
