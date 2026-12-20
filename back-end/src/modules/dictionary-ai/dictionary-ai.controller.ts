import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { DictionaryAiService } from './dictionary-ai.service';
import { ResolveWordDto } from './dto/resolve-word.dto';

@ApiTags('Dynamic AI Dictionary (006)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('dictionary')
export class DictionaryAiController {
  constructor(private readonly dictionaryAiService: DictionaryAiService) {}

  @Post('resolve-word')
  @HttpCode(HttpStatus.OK)
  async resolveWord(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ResolveWordDto,
  ) {
    return this.dictionaryAiService.resolveWord(user.id, dto);
  }

  @Post('extended/:id/save')
  @HttpCode(HttpStatus.OK)
  async saveExtended(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.dictionaryAiService.saveExtendedWord(user.id, id);
  }

  @Delete('extended/:id/save')
  @HttpCode(HttpStatus.OK)
  async unsaveExtended(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.dictionaryAiService.unsaveExtendedWord(user.id, id);
  }
}

