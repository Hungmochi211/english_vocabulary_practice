import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CorePartOfSpeech } from '../entities/word-family.entity';
import { PosPracticeMode } from '../entities/pos-quiz-attempt.entity';

export class StartPosAttemptDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2'])
  cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2';

  @IsOptional()
  @IsIn(['n.', 'v.', 'adj.', 'adv.'])
  targetPos?: CorePartOfSpeech;

  @IsOptional()
  @IsIn(['standard', 'weakness_drill', 'homograph_focus'])
  mode?: PosPracticeMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  count?: number;
}

export class SubmitPosAnswerItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  selectedFormId?: number | null;

  @IsOptional()
  @IsBoolean()
  hintUsed?: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(300000)
  responseTimeMs: number;
}

export class CheckPosAnswerDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  questionId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  selectedFormId: number;

  @IsOptional()
  @IsBoolean()
  hintUsed?: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(300000)
  responseTimeMs: number;
}

export class SubmitPosAttemptDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitPosAnswerItemDto)
  answers?: SubmitPosAnswerItemDto[];
}

export class PosHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class AiPosHintDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([1, 2])
  tier?: 1 | 2;
}

export class AiExplainMistakeDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  selectedFormId: number;
}
