import {
  Body,
  Controller,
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
import {
  CreatePracticeSessionDto,
  SubmitPracticeAnswerDto,
} from './dto/personal-practice.dto';
import { PersonalPracticeService } from './services/personal-practice.service';

@ApiTags('Personal Practice (008)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PersonalPracticeController {
  constructor(private readonly practiceService: PersonalPracticeService) {}

  @Get('reading-import/sets/:setId/practice-plan')
  async getPracticePlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('setId', ParseIntPipe) setId: number,
  ) {
    return this.practiceService.getPracticePlan(user.id, setId);
  }

  @Post('personal-library/practice/session')
  @HttpCode(HttpStatus.OK)
  async createSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePracticeSessionDto,
  ) {
    return this.practiceService.createPracticeSession(user.id, dto);
  }

  @Post('personal-library/practice/submit')
  @HttpCode(HttpStatus.OK)
  async submitAnswer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitPracticeAnswerDto,
  ) {
    return this.practiceService.submitPracticeAnswer(user.id, dto);
  }
}
