import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response as ExpressResponse } from 'express';
import {
  type AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator.js';
import { ResponseMessage } from '../common/decorators/response-message.decorator.js';
import { SkipEnvelope } from '../common/decorators/skip-envelope.decorator.js';
import {
  companionBookIdParamSchema,
  type CompanionMessageResponse,
  type CompanionReplyResponse,
  conversationIdParamSchema,
  type ConversationResponse,
  type CreateConversationInput,
  createConversationSchema,
  messageIdParamSchema,
  type SendCompanionMessageInput,
  sendCompanionMessageSchema,
  type UpdateConversationInput,
  updateConversationSchema,
} from './companion.schemas.js';
import { CompanionService } from './companion.service.js';

@Controller()
export class CompanionController {
  constructor(private readonly companionService: CompanionService) {}

  @Post('books/:bookId/conversations')
  @ResponseMessage('Conversation created successfully')
  createConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: companionBookIdParamSchema }) bookId: string,
    @Body({ schema: createConversationSchema }) body: CreateConversationInput,
  ): Promise<ConversationResponse> {
    return this.companionService.createConversation(user.id, bookId, body);
  }

  @Get('books/:bookId/conversations')
  @ResponseMessage('Conversations retrieved successfully')
  listBookConversations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookId', { schema: companionBookIdParamSchema }) bookId: string,
  ): Promise<ConversationResponse[]> {
    return this.companionService.listBookConversations(user.id, bookId);
  }

  @Get('conversations/:conversationId/messages/:messageId/audio')
  @SkipEnvelope()
  @Header('Cache-Control', 'private, max-age=3600')
  streamMessageAudio(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
    @Param('messageId', { schema: messageIdParamSchema }) messageId: string,
  ): Promise<StreamableFile> {
    return this.companionService.streamMessageAudio(user.id, conversationId, messageId);
  }

  @Get('conversations/:conversationId/messages')
  @ResponseMessage('Conversation messages retrieved successfully')
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
  ): Promise<CompanionMessageResponse[]> {
    return this.companionService.listMessages(user.id, conversationId);
  }

  @Post('conversations/:conversationId/messages/stream')
  @SkipEnvelope()
  async streamMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
    @Body({ schema: sendCompanionMessageSchema }) body: SendCompanionMessageInput,
    @Res() res: ExpressResponse,
  ): Promise<void> {
    await this.companionService.streamMessage(user.id, conversationId, body, res);
  }

  @Post('conversations/:conversationId/messages')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Companion response generated successfully')
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
    @Body({ schema: sendCompanionMessageSchema }) body: SendCompanionMessageInput,
  ): Promise<CompanionReplyResponse> {
    return this.companionService.sendMessage(user.id, conversationId, body);
  }

  @Get('conversations/:conversationId')
  @ResponseMessage('Conversation retrieved successfully')
  getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
  ): Promise<ConversationResponse> {
    return this.companionService.getConversation(user.id, conversationId);
  }

  @Patch('conversations/:conversationId')
  @ResponseMessage('Conversation updated successfully')
  updateConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
    @Body({ schema: updateConversationSchema }) body: UpdateConversationInput,
  ): Promise<ConversationResponse> {
    return this.companionService.updateConversation(user.id, conversationId, body);
  }

  @Delete('conversations/:conversationId')
  @ResponseMessage('Conversation deleted successfully')
  deleteConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', { schema: conversationIdParamSchema }) conversationId: string,
  ): Promise<{ id: string; deleted: true }> {
    return this.companionService.deleteConversation(user.id, conversationId);
  }
}
