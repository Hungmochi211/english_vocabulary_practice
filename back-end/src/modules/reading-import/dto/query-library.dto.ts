import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { VocabularyOrigin } from '../entities/user-reading-vocab-appearance.entity';

export type ReviewStatusFilter = 'new' | 'due' | 'learning' | 'mastered';
export type LibraryExportFormat = 'docx' | 'xlsx' | 'pdf';

export class QueryLibraryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  importSetId?: number;

  @IsOptional()
  @IsEnum(['annotated', 'suggested'] as const)
  origin?: VocabularyOrigin;

  @IsOptional()
  @IsEnum(['new', 'due', 'learning', 'mastered'] as const)
  reviewStatus?: ReviewStatusFilter;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class ExportLibraryQueryDto {
  @IsEnum(['docx', 'xlsx', 'pdf'] as const, {
    message: 'Định dạng xuất phải là docx, xlsx hoặc pdf',
  })
  format: LibraryExportFormat;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  importSetId?: number;

  @IsOptional()
  @IsEnum(['annotated', 'suggested'] as const)
  origin?: VocabularyOrigin;

  @IsOptional()
  @IsEnum(['new', 'due', 'learning', 'mastered'] as const)
  reviewStatus?: ReviewStatusFilter;
}
