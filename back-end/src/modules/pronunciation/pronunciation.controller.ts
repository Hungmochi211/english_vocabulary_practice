import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
import { PronunciationService } from './pronunciation.service';
import {
  GenerateDictationDto,
  GenerateDictationFromReadingDto,
  GenerateReadingCompDto,
  GenerateTopicReflexDto,
  ImportYouTubeDictationDto,
  PracticeSoundDto,
  PronunciationAiHintDto,
  SearchYouTubeVideosDto,
  SubmitPronunciationAttemptDto,
} from './dto/pronunciation.dto';

@ApiTags('Pronunciation & IPA Drills')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pronunciation')
export class PronunciationController {
  constructor(private readonly pronunciationService: PronunciationService) {}

  @Get('progress')
  getProgress(@CurrentUser() user: AuthenticatedUser) {
    return this.pronunciationService.getProgress(user.id);
  }

  @Post('progress/:soundId')
  @HttpCode(HttpStatus.OK)
  practiceSound(
    @CurrentUser() user: AuthenticatedUser,
    @Param('soundId') soundId: string,
    @Body() dto: PracticeSoundDto,
  ) {
    return this.pronunciationService.practiceSound(user.id, soundId, dto.delta ?? 25);
  }

  @Post('attempts')
  @HttpCode(HttpStatus.CREATED)
  submitAttempt(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitPronunciationAttemptDto,
  ) {
    return this.pronunciationService.submitAttempt(user.id, dto);
  }

  @Get('history')
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? Number.parseInt(limit, 10) : 10;
    return this.pronunciationService.getHistory(
      user.id,
      Number.isFinite(parsed) ? parsed : 10,
    );
  }

  @Post('ai-hint')
  @HttpCode(HttpStatus.OK)
  getAiHint(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PronunciationAiHintDto,
  ) {
    return this.pronunciationService.getAiHint(user.id, dto);
  }

  @Post('topic-reflex/generate')
  @HttpCode(HttpStatus.OK)
  generateTopicReflex(@Body() dto: GenerateTopicReflexDto) {
    return this.pronunciationService.generateTopicReflex(dto);
  }

  @Post('reading-comp/generate')
  @HttpCode(HttpStatus.OK)
  generateReadingComp(@Body() dto: GenerateReadingCompDto) {
    return this.pronunciationService.generateReadingComp(dto);
  }

  @Post('dictation/generate')
  @HttpCode(HttpStatus.OK)
  generateDictation(@Body() dto: GenerateDictationDto) {
    return this.pronunciationService.generateDictation(dto);
  }

  @Post('dictation/import-youtube')
  @HttpCode(HttpStatus.OK)
  importYouTubeDictation(@Body() dto: ImportYouTubeDictationDto) {
    return this.pronunciationService.importYouTubeDictation(dto);
  }

  @Post('dictation/search-youtube')
  @HttpCode(HttpStatus.OK)
  searchYouTubeVideos(@Body() dto: SearchYouTubeVideosDto) {
    return this.pronunciationService.searchYouTubeVideos(dto);
  }

  @Post('dictation/from-reading')
  @HttpCode(HttpStatus.OK)
  generateDictationFromReading(@Body() dto: GenerateDictationFromReadingDto) {
    return this.pronunciationService.generateDictationFromReading(dto);
  }
}
