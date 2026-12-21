import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import {
  ExportLibraryQueryDto,
  QueryLibraryDto,
} from './dto/query-library.dto';
import {
  CreateManualVocabDto,
  LookupPersonalVocabDto,
  RenameImportSetDto,
  UpdatePersonalVocabDto,
} from './dto/update-personal-vocab.dto';
import { PersonalLibraryService } from './services/personal-library.service';
import { LibraryExportService } from './services/library-export.service';

@ApiTags('Personal Vocabulary Library (008)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PersonalLibraryController {
  constructor(
    private readonly libraryService: PersonalLibraryService,
    private readonly exportService: LibraryExportService,
  ) {}

  @Get('reading-import/sets')
  async listImportSets(@CurrentUser() user: AuthenticatedUser) {
    return this.libraryService.listImportSets(user.id);
  }

  @Patch('reading-import/sets/:setId')
  async renameImportSet(
    @CurrentUser() user: AuthenticatedUser,
    @Param('setId', ParseIntPipe) setId: number,
    @Body() dto: RenameImportSetDto,
  ) {
    return this.libraryService.renameImportSet(user.id, setId, dto);
  }

  @Delete('reading-import/sets/:setId')
  async deleteImportSet(
    @CurrentUser() user: AuthenticatedUser,
    @Param('setId', ParseIntPipe) setId: number,
    @Query('deleteExclusiveWords') deleteExclusiveWordsRaw?: string,
  ) {
    const deleteExclusiveWords =
      deleteExclusiveWordsRaw === 'true' || deleteExclusiveWordsRaw === '1';
    return this.libraryService.deleteImportSet(user.id, setId, deleteExclusiveWords);
  }

  @Get('personal-library/vocabularies')
  async listPersonalVocabularies(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryLibraryDto,
  ) {
    return this.libraryService.listPersonalVocabularies(user.id, query);
  }

  @Post('personal-library/vocabularies/lookup')
  @HttpCode(HttpStatus.OK)
  async lookupVocabularyMetadata(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LookupPersonalVocabDto,
  ) {
    return this.libraryService.lookupVocabularyMetadata(user.id, dto);
  }

  @Post('personal-library/vocabularies')
  @HttpCode(HttpStatus.CREATED)
  async createManualVocabulary(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateManualVocabDto,
  ) {
    return this.libraryService.createManualVocabulary(user.id, dto);
  }

  @Patch('personal-library/vocabularies/:id')
  async updatePersonalVocabulary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePersonalVocabDto,
  ) {
    return this.libraryService.updatePersonalVocabulary(user.id, id, dto);
  }

  @Delete('personal-library/vocabularies/:id')
  async deletePersonalVocabulary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.libraryService.deletePersonalVocabulary(user.id, id);
  }

  @Get('personal-library/export')
  async exportPersonalLibrary(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ExportLibraryQueryDto,
    @Res() res: Response,
  ) {
    const rows = await this.libraryService.listAllForExport(user.id, query);
    const file = await this.exportService.generate(rows, query.format);

    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    );
    res.setHeader('Content-Length', String(file.buffer.length));
    res.send(file.buffer);
  }
}
