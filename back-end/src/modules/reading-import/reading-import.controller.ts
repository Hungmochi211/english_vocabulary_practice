import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { ExtractReadingDto } from './dto/extract-reading.dto';
import { CommitImportDto } from './dto/commit-import.dto';
import { MAX_UPLOAD_BYTES } from './services/file-validator.service';
import { ReadingImportService } from './services/reading-import.service';

@ApiTags('Reading Import (008)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reading-import')
export class ReadingImportController {
  constructor(private readonly readingImportService: ReadingImportService) {}

  @Post('extract')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES + 1024 * 1024 }, // allow FileValidatorService to return structured 400
    }),
  )
  async extract(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: ExtractReadingDto,
  ) {
    return this.readingImportService.extractFromUpload(
      user.id,
      file,
      dto.targetLevel ?? 'B1',
      dto.importKind ?? 'auto',
    );
  }

  @Post('commit')
  @HttpCode(HttpStatus.CREATED)
  async commit(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CommitImportDto,
  ) {
    return this.readingImportService.commitImport(user.id, dto);
  }
}
