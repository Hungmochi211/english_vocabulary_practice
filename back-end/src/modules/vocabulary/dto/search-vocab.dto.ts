import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  MinLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchVocabDto {
  @ApiPropertyOptional({ example: 'abandon', minLength: 1, maxLength: 100 })
  @ValidateIf((o) => o.q !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'q must be a string' })
  @MinLength(1, { message: 'q must be longer than or equal to 1 characters' })
  @MaxLength(100, { message: 'q must be shorter than or equal to 100 characters' })
  q?: string;

  @ApiPropertyOptional({ enum: ['A1', 'A2', 'B1', 'B2'] })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
  @IsIn(['A1', 'A2', 'B1', 'B2'], { message: 'level must be one of A1, A2, B1, B2' })
  level?: 'A1' | 'A2' | 'B1' | 'B2';

  @ApiPropertyOptional({ example: 'n' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value.trim()))
  @IsString()
  @MaxLength(30)
  partOfSpeech?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @Type(() => Number)
  @IsInt({ message: 'topicId must be an integer number' })
  @Min(1)
  topicId?: number;

  @ApiPropertyOptional({ example: 1, minimum: 1 })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer number' })
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 50, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer number' })
  @Min(1, { message: 'limit must not be less than 1' })
  @Max(50, { message: 'limit must not be greater than 50' })
  limit?: number = 20;

  @ApiPropertyOptional({ enum: ['all', 'oxford_3000', 'ai_extension'], default: 'all' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
  @IsIn(['all', 'oxford_3000', 'ai_extension'], {
    message: 'source must be one of all, oxford_3000, ai_extension',
  })
  source?: 'all' | 'oxford_3000' | 'ai_extension' = 'all';
}
