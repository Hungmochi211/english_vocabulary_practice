import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedisModule } from '../../config/redis.module';
import { AiChatModule } from '../ai-chat/ai-chat.module';
import { GamificationModule } from '../gamification/gamification.module';
import { WordFamily } from './entities/word-family.entity';
import { WordFamilyForm } from './entities/word-family-form.entity';
import { PosClozeQuestion } from './entities/pos-cloze-question.entity';
import { PosQuizAttempt } from './entities/pos-quiz-attempt.entity';
import { PosQuizAttemptAnswer } from './entities/pos-quiz-attempt-answer.entity';
import { PosPracticeService } from './pos-practice.service';
import { PosAiTutorService } from './pos-ai-tutor.service';
import { PosPracticeController } from './pos-practice.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WordFamily,
      WordFamilyForm,
      PosClozeQuestion,
      PosQuizAttempt,
      PosQuizAttemptAnswer,
    ]),
    RedisModule,
    AiChatModule,
    GamificationModule,
  ],
  controllers: [PosPracticeController],
  providers: [PosPracticeService, PosAiTutorService],
  exports: [PosPracticeService, PosAiTutorService],
})
export class PosPracticeModule {}
