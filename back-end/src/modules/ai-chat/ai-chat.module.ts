import { Module } from '@nestjs/common';
import { RedisModule } from '../../config/redis.module';
import { AI_PROVIDER_PORT } from './providers/ai-provider.interface';
import { GeminiProvider } from './providers/gemini.provider';
import { AiQuotaService } from './services/ai-quota.service';
import { AiGuardrailService } from './services/ai-guardrail.service';
import { PhoneticLookupService } from './services/phonetic-lookup.service';
import { AiToolsService } from './services/ai-tools.service';
import { AiChatService } from './services/ai-chat.service';
import { AiChatController } from './ai-chat.controller';

@Module({
  imports: [RedisModule],
  controllers: [AiChatController],
  providers: [
    GeminiProvider,
    {
      provide: AI_PROVIDER_PORT,
      useExisting: GeminiProvider,
    },
    AiQuotaService,
    AiGuardrailService,
    PhoneticLookupService,
    AiToolsService,
    AiChatService,
  ],
  exports: [
    AI_PROVIDER_PORT,
    AiQuotaService,
    AiGuardrailService,
    PhoneticLookupService,
    AiToolsService,
    AiChatService,
  ],
})
export class AiChatModule {}
