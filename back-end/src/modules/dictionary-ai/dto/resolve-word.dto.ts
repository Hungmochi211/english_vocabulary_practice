import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { VALID_PARTS_OF_SPEECH } from '../../vocabulary/entities/vocabulary.entity';
import type {
  EstimatedCefrLevel,
  ExtendedVocabContextType,
  ExtendedVocabStatus,
} from '../entities/extended-vocabulary.entity';

const CONTEXT_TYPES: ExtendedVocabContextType[] = [
  'pos_cloze',
  'ai_chat',
  'ai_explanation',
  'review_example',
  'dictionary',
];

const STATUS_VALUES: ExtendedVocabStatus[] = ['pending_review', 'verified', 'rejected'];
const ESTIMATED_CEFR_VALUES: EstimatedCefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export class ResolveWordDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  word: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().slice(0, 400) : value))
  @IsString()
  @MaxLength(400)
  contextSentence?: string;

  @IsIn(CONTEXT_TYPES)
  sourceContextType: ExtendedVocabContextType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  hintTopicId?: number;

  @IsOptional()
  @IsBoolean()
  hasBlank?: boolean;
}

export class QueryAdminExtendedVocabDto {
  @IsOptional()
  @IsIn(STATUS_VALUES)
  status?: ExtendedVocabStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class UpdateExtendedVocabDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  vietnameseMeaning?: string;

  @IsOptional()
  @IsIn([...VALID_PARTS_OF_SPEECH])
  partOfSpeech?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

  @IsOptional()
  @IsIn(['A1', 'A2', 'B1', 'B2'])
  cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2';

  @IsOptional()
  @IsIn(ESTIMATED_CEFR_VALUES)
  estimatedCefr?: EstimatedCefrLevel;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  phonetic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  exampleEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  exampleVi?: string;

  @IsOptional()
  @IsIn(STATUS_VALUES)
  status?: ExtendedVocabStatus;
}

