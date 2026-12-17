import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PhoneticLookupDto {
  @ApiProperty({ example: 'vi zít', minLength: 1, maxLength: 100 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'query must be a string' })
  @IsNotEmpty({ message: 'query should not be empty' })
  @MinLength(1, { message: 'query must be longer than or equal to 1 characters' })
  @MaxLength(100, { message: 'query must be shorter than or equal to 100 characters' })
  query: string;
}
