import { createHash } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../../config/redis.config';
import { getAiConfig } from '../../../config/ai.config';
import {
  AI_PROVIDER_PORT,
  AiPhoneticWordCandidate,
  AiProviderPort,
  PhoneticSimilarityLevel,
} from '../providers/ai-provider.interface';
import { AiGuardrailService } from './ai-guardrail.service';
import { AiQuotaService, AiQuotaStatusDto } from './ai-quota.service';
import { rankPhoneticCandidates } from '../utils/phonetic-ranking.util';

export interface PhoneticExample {
  en: string;
  vi: string;
}

export interface PhoneticWordEntry {
  vocabularyId: number | null;
  partOfSpeech: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | null;
  phonetic: string;
  audioUrl: string | null;
  vietnameseMeaning: string;
  dbExample: PhoneticExample | null;
  aiExamples: PhoneticExample[];
}

export interface PhoneticCandidateGroup {
  rank: number;
  word: string;
  inOxford3000: boolean;
  phoneticSimilarity: PhoneticSimilarityLevel;
  pronunciationHint: string;
  entries: PhoneticWordEntry[];
}

export interface PhoneticLookupResultDto {
  query: string;
  normalizedQuery: string;
  matchStrategy: 'ai_phonetic';
  cached: boolean;
  quota: AiQuotaStatusDto;
  results: PhoneticCandidateGroup[];
}

interface VocabDbRow {
  id: number;
  word: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  partOfSpeech: string;
  senseNumber: number;
  phonetic: string;
  vietnameseMeaning: string;
  exampleEn: string;
  exampleVi: string;
  audioUrl: string | null;
}

function normalizePosToken(pos: string | undefined): string {
  return (pos ?? '').trim().toLowerCase().replace(/\./g, '');
}

@Injectable()
export class PhoneticLookupService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly quotaService: AiQuotaService,
    private readonly guardrailService: AiGuardrailService,
  ) {}

  private buildCacheKey(normalizedQuery: string): string {
    const hash = createHash('sha256').update(normalizedQuery).digest('hex');
    return `ai:phonetic:${hash}`;
  }

  private async groundCandidates(
    rawCandidates: AiPhoneticWordCandidate[],
  ): Promise<PhoneticCandidateGroup[]> {
    if (!rawCandidates.length) {
      return [];
    }

    const wordsLower = Array.from(
      new Set(rawCandidates.map((c) => c.word.trim().toLowerCase()).filter(Boolean)),
    );
    if (!wordsLower.length) {
      return [];
    }

    const rows: VocabDbRow[] = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.sense_number AS "senseNumber",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.audio_url AS "audioUrl"
      FROM vocabularies v
      WHERE LOWER(v.word) = ANY($1::text[])
      ORDER BY LOWER(v.word) ASC, v.cefr_level ASC, v.part_of_speech ASC, v.sense_number ASC;
      `,
      [wordsLower],
    );

    const byWord = new Map<string, VocabDbRow[]>();
    for (const row of rows) {
      const key = row.word.toLowerCase();
      const bucket = byWord.get(key) ?? [];
      bucket.push(row);
      byWord.set(key, bucket);
    }

    const groups: PhoneticCandidateGroup[] = [];
    for (const cand of rawCandidates) {
      const lowerWord = cand.word.trim().toLowerCase();
      const dbMatches = byWord.get(lowerWord) ?? [];

      if (dbMatches.length > 0) {
        const entries: PhoneticWordEntry[] = dbMatches.map((row) => {
          const rowPosNorm = normalizePosToken(row.partOfSpeech);
          const matchedAiExamples = (cand.contextExamples ?? [])
            .filter((ex) => {
              const exPosNorm = normalizePosToken(ex.pos);
              return !exPosNorm || exPosNorm === rowPosNorm || rowPosNorm.startsWith(exPosNorm);
            })
            .slice(0, 2)
            .map((ex) => ({ en: ex.en, vi: ex.vi }));

          return {
            vocabularyId: row.id,
            partOfSpeech: row.partOfSpeech,
            cefrLevel: row.cefrLevel,
            phonetic: row.phonetic,
            audioUrl: row.audioUrl ?? null,
            vietnameseMeaning: row.vietnameseMeaning,
            dbExample:
              row.exampleEn && row.exampleVi
                ? { en: row.exampleEn, vi: row.exampleVi }
                : null,
            aiExamples: matchedAiExamples,
          };
        });

        groups.push({
          rank: 0,
          word: dbMatches[0].word,
          inOxford3000: true,
          phoneticSimilarity: cand.phoneticSimilarity,
          pronunciationHint: cand.pronunciationHint,
          entries,
        });
      } else {
        groups.push({
          rank: 0,
          word: lowerWord,
          inOxford3000: false,
          phoneticSimilarity: cand.phoneticSimilarity,
          pronunciationHint: cand.pronunciationHint,
          entries: [
            {
              vocabularyId: null,
              partOfSpeech: cand.partOfSpeechFallback || 'n.',
              cefrLevel: null,
              phonetic: cand.phoneticFallback || '',
              audioUrl: null,
              vietnameseMeaning: cand.meaningViFallback || 'Từ nằm ngoài bộ Oxford 3000',
              dbExample: null,
              aiExamples: (cand.contextExamples ?? [])
                .slice(0, 2)
                .map((ex) => ({ en: ex.en, vi: ex.vi })),
            },
          ],
        });
      }
    }

    return rankPhoneticCandidates(groups, 5);
  }

  async lookup(
    userId: number,
    rawQuery: string,
    options?: { skipRateLimit?: boolean },
  ): Promise<PhoneticLookupResultDto> {
    const cleaned = this.guardrailService.normalizeInput(rawQuery);
    const normalizedQuery = cleaned.toLowerCase();

    // Anti-spam 5 req/min applies to ALL AI endpoint requests (including cache hits — FR-006)
    if (!options?.skipRateLimit) {
      await this.quotaService.consumeMinuteLimit(userId);
    }

    // Prompt injection or non-phonetic garbage -> return empty safely without spending Gemini tokens
    if (
      this.guardrailService.detectPromptInjection(cleaned) ||
      this.guardrailService.isLikelyGarbagePhoneticQuery(cleaned)
    ) {
      const quota = await this.quotaService.getQuotaStatus(userId);
      return {
        query: cleaned,
        normalizedQuery,
        matchStrategy: 'ai_phonetic',
        cached: false,
        quota,
        results: [],
      };
    }

    const cacheKey = this.buildCacheKey(normalizedQuery);
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      try {
        const cachedCandidates = JSON.parse(cachedRaw) as AiPhoneticWordCandidate[];
        const results = await this.groundCandidates(cachedCandidates);
        const quota = await this.quotaService.getQuotaStatus(userId);
        return {
          query: cleaned,
          normalizedQuery,
          matchStrategy: 'ai_phonetic',
          cached: true,
          quota,
          results,
        };
      } catch {
        // Ignore corrupted cache entry and recompute
      }
    }

    // Cache MISS: assert & consume daily quota (30/day UTC+7)
    if (!options?.skipRateLimit) {
      await this.quotaService.assertDailyQuotaAvailable(userId);
    }

    const prediction = await this.aiProvider.predictVietnamesePhonetic(normalizedQuery);
    const candidates = prediction.candidates ?? [];

    if (!options?.skipRateLimit) {
      await this.quotaService.consumeDailyQuota(userId);
    }

    const { phoneticCacheTtlSeconds } = getAiConfig();
    await this.redis.set(cacheKey, JSON.stringify(candidates), 'EX', phoneticCacheTtlSeconds);

    const results = await this.groundCandidates(candidates);
    const quota = await this.quotaService.getQuotaStatus(userId);

    return {
      query: cleaned,
      normalizedQuery,
      matchStrategy: 'ai_phonetic',
      cached: false,
      quota,
      results,
    };
  }
}
