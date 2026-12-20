import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import {
  AdminAddLessonVocabularyDto,
  AdminCreateLessonDto,
  AdminCreateVocabularyDto,
  AdminQueryLessonsDto,
  AdminQueryVocabulariesDto,
  AdminUpdateLessonDto,
  AdminUpdateVocabularyDto,
} from '../dto/admin-vocabulary.dto';
import { AdminVocabularyService } from '../services/admin-vocabulary.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AdminVocabularyController {
  constructor(private readonly adminVocabService: AdminVocabularyService) {}

  // ==================== VOCABULARIES ====================

  @Get('vocabularies')
  async listVocabularies(@Query() query: AdminQueryVocabulariesDto) {
    return this.adminVocabService.listVocabulariesPaginated(query);
  }

  @Post('vocabularies')
  async createVocabulary(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminCreateVocabularyDto,
    @Req() req: Request,
  ) {
    return this.adminVocabService.createVocabulary(admin.id, dto, req.ip);
  }

  @Patch('vocabularies/:vocabId')
  async updateVocabulary(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('vocabId', ParseIntPipe) vocabId: number,
    @Body() dto: AdminUpdateVocabularyDto,
    @Req() req: Request,
  ) {
    return this.adminVocabService.updateVocabulary(admin.id, vocabId, dto, req.ip);
  }

  @Delete('vocabularies/:vocabId')
  async deleteVocabulary(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('vocabId', ParseIntPipe) vocabId: number,
    @Req() req: Request,
  ) {
    return this.adminVocabService.deleteVocabulary(admin.id, vocabId, req.ip);
  }

  // ==================== LESSONS ====================

  @Get('lessons')
  async listLessons(@Query() query: AdminQueryLessonsDto) {
    return this.adminVocabService.listLessonsPaginated(query);
  }

  @Post('lessons')
  async createLesson(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: AdminCreateLessonDto,
    @Req() req: Request,
  ) {
    return this.adminVocabService.createLesson(admin.id, dto, req.ip);
  }

  @Patch('lessons/:lessonId')
  async updateLesson(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: AdminUpdateLessonDto,
    @Req() req: Request,
  ) {
    return this.adminVocabService.updateLesson(admin.id, lessonId, dto, req.ip);
  }

  @Delete('lessons/:lessonId')
  async deleteLesson(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Req() req: Request,
  ) {
    return this.adminVocabService.deleteLesson(admin.id, lessonId, req.ip);
  }

  @Post('lessons/:lessonId/vocabularies')
  async addVocabularyToLesson(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Body() dto: AdminAddLessonVocabularyDto,
    @Req() req: Request,
  ) {
    return this.adminVocabService.addVocabularyToLesson(admin.id, lessonId, dto, req.ip);
  }

  @Delete('lessons/:lessonId/vocabularies/:vocabId')
  async removeVocabularyFromLesson(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Param('vocabId', ParseIntPipe) vocabId: number,
    @Req() req: Request,
  ) {
    return this.adminVocabService.removeVocabularyFromLesson(
      admin.id,
      lessonId,
      vocabId,
      req.ip,
    );
  }
}
