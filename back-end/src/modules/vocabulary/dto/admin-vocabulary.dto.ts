import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CefrLevel, VALID_PARTS_OF_SPEECH } from '../entities/vocabulary.entity';

const CEFR_LEVELS = [CefrLevel.A1, CefrLevel.A2, CefrLevel.B1, CefrLevel.B2] as const;

export class AdminQueryVocabulariesDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(CEFR_LEVELS)
  level?: CefrLevel;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  partOfSpeech?: string;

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

export class AdminCreateVocabularyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'word không được để trống' })
  @MaxLength(100)
  @Matches(/^[^0-9()\u00A0]+$/, {
    message: 'word phải là chuỗi chữ sạch, không chứa số hoặc dấu ngoặc đơn',
  })
  word: string;

  @IsIn(CEFR_LEVELS, { message: 'cefrLevel phải thuộc A1, A2, B1 hoặc B2' })
  cefrLevel: CefrLevel;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsIn(VALID_PARTS_OF_SPEECH, { message: 'partOfSpeech không hợp lệ' })
  partOfSpeech: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  @Matches(/^\/[^*]+\/$/, { message: 'phonetic phải đúng định dạng IPA /.../ và không chứa *' })
  phonetic: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'vietnameseMeaning không được để trống' })
  @MaxLength(255)
  vietnameseMeaning: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'exampleEn không được để trống' })
  @MaxLength(1000)
  exampleEn: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'exampleVi không được để trống' })
  @MaxLength(1000)
  exampleVi: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value))
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'audioUrl phải là URL http(s) hợp lệ' })
  @MaxLength(500)
  audioUrl?: string | null;
}

export class AdminUpdateVocabularyDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[^0-9()\u00A0]+$/, {
    message: 'word phải là chuỗi chữ sạch, không chứa số hoặc dấu ngoặc đơn',
  })
  word?: string;

  @IsOptional()
  @IsIn(CEFR_LEVELS, { message: 'cefrLevel phải thuộc A1, A2, B1 hoặc B2' })
  cefrLevel?: CefrLevel;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsIn(VALID_PARTS_OF_SPEECH, { message: 'partOfSpeech không hợp lệ' })
  partOfSpeech?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  @Matches(/^\/[^*]+\/$/, { message: 'phonetic phải đúng định dạng IPA /.../ và không chứa *' })
  phonetic?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  vietnameseMeaning?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  exampleEn?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  exampleVi?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value))
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'audioUrl phải là URL http(s) hợp lệ' })
  @MaxLength(500)
  audioUrl?: string | null;
}

export class AdminQueryLessonsDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(CEFR_LEVELS)
  level?: CefrLevel;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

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

export class AdminCreateLessonDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId: number;

  @IsIn(CEFR_LEVELS, { message: 'cefrLevel phải thuộc A1, A2, B1 hoặc B2' })
  cefrLevel: CefrLevel;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'title không được để trống' })
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderIndex?: number;
}

export class AdminUpdateLessonDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  topicId?: number;

  @IsOptional()
  @IsIn(CEFR_LEVELS)
  cefrLevel?: CefrLevel;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderIndex?: number;
}

export class AdminAddLessonVocabularyDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vocabularyId: number;
}
