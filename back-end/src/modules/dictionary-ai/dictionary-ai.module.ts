import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '../../config/redis.module';
import { AiChatModule } from '../ai-chat/ai-chat.module';
import { ExtendedVocabulary } from './entities/extended-vocabulary.entity';
import { WordLookupAlias } from './entities/word-lookup-alias.entity';
import { DictionaryAiService } from './dictionary-ai.service';
import { DictionaryAiController } from './dictionary-ai.controller';
import { AdminExtendedVocabController } from './admin-extended-vocab.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ExtendedVocabulary, WordLookupAlias]),
    RedisModule,
    AiChatModule,
  ],
  controllers: [DictionaryAiController, AdminExtendedVocabController],
  providers: [DictionaryAiService],
  exports: [DictionaryAiService],
})
export class DictionaryAiModule {}

