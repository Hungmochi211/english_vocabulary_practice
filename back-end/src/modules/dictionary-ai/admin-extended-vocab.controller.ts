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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { DictionaryAiService } from './dictionary-ai.service';
import {
  QueryAdminExtendedVocabDto,
  UpdateExtendedVocabDto,
} from './dto/resolve-word.dto';

@ApiTags('Admin Extended Dictionary (006)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/extended-vocabularies')
export class AdminExtendedVocabController {
  constructor(private readonly dictionaryAiService: DictionaryAiService) {}

  @Get()
  async list(@Query() query: QueryAdminExtendedVocabDto) {
    return this.dictionaryAiService.listForAdmin(query);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateExtendedVocabDto,
  ) {
    return this.dictionaryAiService.updateByAdmin(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.dictionaryAiService.deleteByAdmin(user.id, id);
  }
}

