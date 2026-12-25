import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { VALID_PARTS_OF_SPEECH } from '../../vocabulary/entities/vocabulary.entity';
import { ReadingSourceType } from '../entities/user-reading-import-set.entity';
import { VocabularyOrigin } from '../entities/user-reading-vocab-appearance.entity';

export const CLEAN_READING_WORD_REGEX = /^[a-z]+(?:[-' ][a-z]+)*$/;

export class CommitVocabularyItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @MaxLength(100)
  @Matches(CLEAN_READING_WORD_REGEX, {
    message: 'Từ vựng phải là chữ thường sạch, không chứa số hoặc ngoặc đơn',
  })
  word: string;

  @IsString()
  @IsIn(VALID_PARTS_OF_SPEECH as readonly string[], {
    message: 'Loại từ không thuộc danh sách hợp lệ của hệ thống',
  })
  @MaxLength(30)
  partOfSpeech: string;

  @IsInt()
  @Min(1)
  topicId: number;

  @IsEnum(['annotated', 'suggested'] as const)
  origin: VocabularyOrigin;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phonetic?: string = '';

  @IsString()
  @IsNotEmpty({ message: 'Nghĩa tiếng Việt không được để trống' })
  @MaxLength(255)
  vietnameseMeaning: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  userNote?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  contextSentence?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  oxfordVocabularyId?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  audioUrl?: string | null;
}

export class CommitImportDto {
  @IsOptional()
  @IsUUID('4', { message: 'clientRequestId phải là UUID v4 hợp lệ' })
  clientRequestId?: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên nguồn bài đọc không được để trống' })
  @MaxLength(200)
  sourceTitle: string;

  @IsEnum(['image', 'pdf', 'docx', 'txt', 'xlsx', 'csv'] as const)
  sourceType: ReadingSourceType;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalFilename?: string | null;

  @IsArray()
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất 1 từ để lưu vào thư viện' })
  @ArrayMaxSize(100, { message: 'Mỗi lượt lưu hỗ trợ tối đa 100 từ' })
  @ValidateNested({ each: true })
  @Type(() => CommitVocabularyItemDto)
  items: CommitVocabularyItemDto[];
}
