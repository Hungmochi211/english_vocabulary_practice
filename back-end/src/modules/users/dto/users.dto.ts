import {
  IsOptional,
  IsString,
  IsEmail,
  IsNotEmpty,
  IsIn,
  Matches,
  MinLength,
  MaxLength,
  IsUrl,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CefrLevel } from '../../vocabulary/entities/vocabulary.entity';

const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).+$/;

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A', minLength: 1, maxLength: 100 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fullName?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/avatar.png', maxLength: 500, nullable: true })
  @IsOptional()
  @ValidateIf((_obj, val) => val !== null && val !== undefined)
  @IsString()
  @MaxLength(500)
  @IsUrl({ require_protocol: true }, { message: 'avatarUrl phải là URL hợp lệ' })
  avatarUrl?: string | null;

  @ApiPropertyOptional({ enum: CefrLevel, example: CefrLevel.B1 })
  @IsOptional()
  @IsEnum(CefrLevel)
  targetLevel?: CefrLevel;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  emailReminderEnabled?: boolean;
}

export class AdminPaginationQueryDto {
  @ApiPropertyOptional({ example: 1, minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ example: 'sv01', maxLength: 100 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class AdminUpdateStatusDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  isActive: boolean;
}

export class AdminCreateUserDto {
  @ApiProperty({ example: 'sv02@vnua.edu.vn', maxLength: 255 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'email phải là địa chỉ email hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'Nguyễn Văn B', minLength: 1, maxLength: 100 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'fullName không được để trống' })
  @MinLength(1)
  @MaxLength(100)
  fullName: string;

  @ApiProperty({ example: 'Password123', minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  @Matches(PASSWORD_REGEX, {
    message: 'Mật khẩu phải chứa ít nhất 1 chữ cái và 1 chữ số',
  })
  password: string;

  @ApiPropertyOptional({ enum: ['learner', 'admin'], default: 'learner' })
  @IsOptional()
  @IsIn(['learner', 'admin'], { message: 'role phải là learner hoặc admin' })
  role?: 'learner' | 'admin' = 'learner';

  @ApiPropertyOptional({ enum: CefrLevel, default: CefrLevel.B1 })
  @IsOptional()
  @IsEnum(CefrLevel)
  targetLevel?: CefrLevel = CefrLevel.B1;
}

export class AdminResetPasswordDto {
  @ApiProperty({ example: 'NewPass123', minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu mới tối đa 72 ký tự' })
  @Matches(PASSWORD_REGEX, {
    message: 'Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số',
  })
  newPassword: string;
}
