import {
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Query,
  Body,
  ParseIntPipe,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { LearningService } from './learning.service';
import { QuizGradingService } from './quiz-grading.service';
import {
  HistoryQueryDto,
  LessonPracticeStartDto,
  LessonsQueryDto,
  MixedQuizStartDto,
  SwitchQuizPracticeModeDto,
} from './dto/learning.dto';
import { CheckQuizAnswerDto, SubmitQuizDto } from './dto/submit-quiz.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';

@ApiTags('Learning')
@ApiBearerAuth()
@Controller('learning')
@UseGuards(JwtAuthGuard)
export class LearningController {
  constructor(
    private readonly learningService: LearningService,
    private readonly quizGradingService: QuizGradingService,
  ) {}

  @Get('lessons')
  async getLessons(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LessonsQueryDto,
  ) {
    return this.learningService.getLessonsWithProgress(user.id, query);
  }

  @Get('history')
  async getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: HistoryQueryDto,
  ) {
    return this.learningService.getHistoryPaginated(user.id, query);
  }

  @Post('lessons/:lessonId/cards/:vocabularyId/open')
  @HttpCode(HttpStatus.OK)
  async openCard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Param('vocabularyId', ParseIntPipe) vocabularyId: number,
  ) {
    return this.learningService.openCard(user.id, lessonId, vocabularyId);
  }

  @Post('lessons/:lessonId/practice/start')
  @HttpCode(HttpStatus.CREATED)
  async startLessonPractice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto?: LessonPracticeStartDto,
  ) {
    return this.learningService.startLessonPractice(
      user.id,
      lessonId,
      dto?.practiceMode ?? 'mixed',
    );
  }

  @Post('quizzes/mixed/start')
  @HttpCode(HttpStatus.CREATED)
  async startMixedQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto?: MixedQuizStartDto,
  ) {
    return this.learningService.startMixedQuiz(
      user.id,
      dto?.totalQuestions ?? 20,
      dto?.practiceMode ?? 'mixed',
    );
  }

  @Patch('quizzes/:attemptId/mode')
  @HttpCode(HttpStatus.OK)
  async switchQuizPracticeMode(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
    @Body() dto: SwitchQuizPracticeModeDto,
  ) {
    return this.learningService.switchAttemptPracticeMode(
      user.id,
      attemptId,
      dto.practiceMode,
      dto.lockedVocabularyIds ?? [],
    );
  }

  @Post('quizzes/:attemptId/check-answer')
  @HttpCode(HttpStatus.OK)
  async checkQuizAnswer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
    @Body() dto: CheckQuizAnswerDto,
  ) {
    return this.quizGradingService.checkQuizAnswer(user.id, attemptId, dto);
  }

  @Post('quizzes/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  async submitQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @Param('attemptId', ParseIntPipe) attemptId: number,
    @Body() dto: SubmitQuizDto,
  ) {
    return this.quizGradingService.submitQuiz(user.id, attemptId, dto);
  }
}
