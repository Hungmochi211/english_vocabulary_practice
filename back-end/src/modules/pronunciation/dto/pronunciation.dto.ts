import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PracticeSoundDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  delta?: number;
}

export class SoundOutcomeDto {
  @IsString()
  @MaxLength(32)
  soundId!: string;

  @IsBoolean()
  correct!: boolean;
}

export class SubmitPronunciationAttemptDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  mode?: string;

  @IsInt()
  @Min(0)
  correctCount!: number;

  @IsInt()
  @Min(1)
  @Max(50)
  totalQuestions!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SoundOutcomeDto)
  outcomes!: SoundOutcomeDto[];
}

export class PronunciationAiHintDto {
  @IsString()
  @MaxLength(40)
  drillType!: string;

  @IsString()
  @MaxLength(240)
  promptSummary!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  focusSound?: string;

  @IsOptional()
  @IsString()
  @MaxLength(240)
  localHint?: string;
}

export class GenerateTopicReflexDto {
  @IsInt()
  @Min(1)
  lessonId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  count?: number;
}

export class GenerateReadingCompDto {
  @IsInt()
  @Min(1)
  lessonId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  count?: number;
}

export class GenerateDictationDto {
  @IsString()
  @MaxLength(100)
  topic!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  cefrLevel?: string;

  @IsOptional()
  @IsInt()
  @Min(3)
  @Max(6)
  count?: number;
}

export class ImportYouTubeDictationDto {
  @IsString()
  @MaxLength(300)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  rawTranscript?: string;
}

export class SearchYouTubeVideosDto {
  @IsString()
  @MaxLength(120)
  query!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  cefrLevel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  duration?: 'short' | 'medium';
}
