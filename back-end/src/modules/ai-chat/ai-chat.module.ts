import { Module } from '@nestjs/common';
import { RedisModule } from '../../config/redis.module';
import { getAiConfig } from '../../config/ai.config';
import { AI_PROVIDER_PORT } from './providers/ai-provider.interface';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenRouterProvider } from './providers/openrouter.provider';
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
    OpenRouterProvider,
    GeminiProvider,
    {
      provide: AI_PROVIDER_PORT,
      inject: [OpenRouterProvider, GeminiProvider],
      useFactory: (openRouter: OpenRouterProvider, gemini: GeminiProvider) =>
        getAiConfig().provider === 'gemini' ? gemini : openRouter,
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
