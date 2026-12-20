import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiChatModule } from '../ai-chat/ai-chat.module';
import { PronunciationProgress } from './entities/pronunciation-progress.entity';
import { PronunciationAttempt } from './entities/pronunciation-attempt.entity';
import { PronunciationService } from './pronunciation.service';
import { PronunciationController } from './pronunciation.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([PronunciationProgress, PronunciationAttempt]),
    AiChatModule,
  ],
  controllers: [PronunciationController],
  providers: [PronunciationService],
  exports: [PronunciationService],
})
export class PronunciationModule {}
