import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({
    example: "Giải thích từ 'close' kèm ví dụ",
    minLength: 1,
    maxLength: 1000,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'content must be a string' })
  @IsNotEmpty({ message: 'content should not be empty' })
  @MinLength(1, { message: 'content must be longer than or equal to 1 characters' })
  @MaxLength(1000, { message: 'content must be shorter than or equal to 1000 characters' })
  content: string;

  @ApiPropertyOptional({ example: 1024, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'relatedVocabularyId must be an integer number' })
  @Min(1, { message: 'relatedVocabularyId must not be less than 1' })
  relatedVocabularyId?: number;
}
