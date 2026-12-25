import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export type PersonalExerciseType = 'typing' | 'multiple_choice' | 'dictation';
export type PersonalPracticeModeOption = 'mixed' | PersonalExerciseType;

export class CreatePracticeSessionDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  importSetId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  chunkIndex?: number = 1;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  vocabIds?: number[];

  @IsOptional()
  @IsEnum(['mixed', 'typing', 'multiple_choice', 'dictation'] as const)
  practiceMode?: PersonalPracticeModeOption = 'mixed';
}

export class SubmitPracticeAnswerDto {
  @IsInt()
  @Min(1)
  userReadingVocabId: number;

  @IsEnum(['typing', 'multiple_choice', 'dictation'] as const)
  exerciseType: PersonalExerciseType;

  @IsString()
  answer: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  qualityRating?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  responseTimeMs?: number;
}
