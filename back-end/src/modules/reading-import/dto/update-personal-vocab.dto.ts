import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { VALID_PARTS_OF_SPEECH } from '../../vocabulary/entities/vocabulary.entity';

export class UpdatePersonalVocabDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @MaxLength(100)
  word?: string;

  @IsOptional()
  @IsString()
  @IsIn([...VALID_PARTS_OF_SPEECH], { message: 'Loại từ không hợp lệ' })
  partOfSpeech?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Nghĩa tiếng Việt không được để trống' })
  @MaxLength(255)
  vietnameseMeaning?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phonetic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  userNote?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  latestContextSentence?: string | null;

  @IsOptional()
  @IsBoolean()
  autoSyncMetadata?: boolean;
}

export class CreateManualVocabDto {
  @IsString()
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @MaxLength(100)
  word: string;

  @IsOptional()
  @IsString()
  @IsIn([...VALID_PARTS_OF_SPEECH], { message: 'Loại từ không hợp lệ' })
  partOfSpeech?: string;

  @IsString()
  @IsNotEmpty({ message: 'Nghĩa tiếng Việt không được để trống' })
  @MaxLength(255)
  vietnameseMeaning: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  phonetic?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  userNote?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  contextSentence?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  importSetId?: number | null;
}

export class LookupPersonalVocabDto {
  @IsString()
  @IsNotEmpty({ message: 'Từ vựng không được để trống' })
  @MaxLength(100)
  word: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  partOfSpeech?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  contextSentence?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  userNote?: string | null;
}

export class RenameImportSetDto {
  @IsString()
  @IsNotEmpty({ message: 'Tên nguồn bài đọc không được để trống' })
  @MaxLength(200)
  sourceTitle: string;
}
