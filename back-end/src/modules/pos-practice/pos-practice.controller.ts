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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { PosPracticeService } from './pos-practice.service';
import { PosAiTutorService } from './pos-ai-tutor.service';
import {
  AiExplainMistakeDto,
  AiPosHintDto,
  CheckPosAnswerDto,
  PosHistoryQueryDto,
  StartPosAttemptDto,
  SubmitPosAttemptDto,
} from './dto/pos-practice.dto';

@ApiTags('4-POS Cloze Practice & AI Tutor (005)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pos-practice')
export class PosPracticeController {
  constructor(
    private readonly posPracticeService: PosPracticeService,
    private readonly posAiTutorService: PosAiTutorService,
  ) {}

  @Get('filters')
  async getFilters() {
    return this.posPracticeService.getFiltersOverview();
  }

  @Post('attempts/start')
  @HttpCode(HttpStatus.CREATED)
  async startAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartPosAttemptDto,
  ) {
    return this.posPracticeService.startAttempt(user.id, dto);
  }

  @Get('attempts/in-progress')
  async getInProgressAttempts(@CurrentUser() user: AuthenticatedUser) {
    return this.posPracticeService.getInProgressAttempts(user.id);
  }

  @Get('attempts/:attemptId')
  async getAttemptForResume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
  ) {
    return this.posPracticeService.getAttemptForResume(user.id, attemptId);
  }

  @Delete('attempts/:attemptId')
  @HttpCode(HttpStatus.OK)
  async discardInProgressAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
  ) {
    return this.posPracticeService.discardInProgressAttempt(user.id, attemptId);
  }

  @Post('attempts/:attemptId/check-answer')
  @HttpCode(HttpStatus.OK)
  async checkAnswer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
    @Body() dto: CheckPosAnswerDto,
  ) {
    return this.posPracticeService.checkAnswer(user.id, attemptId, dto);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  async submitAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
    @Body() dto: SubmitPosAttemptDto,
  ) {
    return this.posPracticeService.submitAttempt(user.id, attemptId, dto);
  }

  @Get('confusion-matrix')
  async getConfusionMatrix(@CurrentUser() user: AuthenticatedUser) {
    return this.posPracticeService.getConfusionMatrix(user.id);
  }

  @Get('history')
  async getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PosHistoryQueryDto,
  ) {
    return this.posPracticeService.getHistory(user.id, query.limit ?? 20);
  }

  @Post('questions/:questionId/ai-hint')
  @HttpCode(HttpStatus.OK)
  async getAiHint(
    @CurrentUser() user: AuthenticatedUser,
    @Param('questionId', ParseIntPipe) questionId: number,
    @Body() dto: AiPosHintDto,
  ) {
    return this.posAiTutorService.getSocraticHint(user.id, questionId, dto?.tier ?? 1);
  }

  @Post('questions/:questionId/ai-explain-mistake')
  @HttpCode(HttpStatus.OK)
  async explainMistake(
    @CurrentUser() user: AuthenticatedUser,
    @Param('questionId', ParseIntPipe) questionId: number,
    @Body() dto: AiExplainMistakeDto,
  ) {
    return this.posAiTutorService.explainMistake(user.id, questionId, dto.selectedFormId);
  }

  @Post('word-families/:wordFamilyId/ai-map')
  @HttpCode(HttpStatus.OK)
  async getWordFamilyMap(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wordFamilyId', ParseIntPipe) wordFamilyId: number,
  ) {
    return this.posAiTutorService.getWordFamilyMap(user.id, wordFamilyId);
  }
}
