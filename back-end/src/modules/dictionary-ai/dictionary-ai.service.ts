import { createHash } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../config/redis.config';
import {
  AI_PROVIDER_PORT,
  AiProviderPort,
} from '../ai-chat/providers/ai-provider.interface';
import { AiQuotaService, AiQuotaStatusDto } from '../ai-chat/services/ai-quota.service';
import { AuditService } from '../audit/audit.service';
import { VALID_PARTS_OF_SPEECH } from '../vocabulary/entities/vocabulary.entity';
import {
  ExtendedVocabStatus,
} from './entities/extended-vocabulary.entity';
import {
  QueryAdminExtendedVocabDto,
  ResolveWordDto,
  UpdateExtendedVocabDto,
} from './dto/resolve-word.dto';
import {
  buildLocalStemCandidates,
  normalizeLookupToken,
  validateClassifiedEntry,
} from './utils/word-normalizer.util';

const DICT_CACHE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const DICT_LOCK_TTL_SECONDS = 15;

export type WordSourceType = 'oxford_3000' | 'ai_extension';
export type ResolveWordResolution =
  | 'oxford_hit'
  | 'extended_hit'
  | 'alias_matched'
  | 'created_by_ai'
  | 'skipped'
  | 'ai_unavailable';

export interface ResolvedVocabEntryDto {
  id: number;
  word: string;
  sourceType: WordSourceType;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  estimatedCefr: string | null;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  exampleEn: string;
  exampleVi: string;
  topicId: number;
  topicName: string | null;
  topicNameVi: string | null;
  audioUrl: string | null;
  verificationStatus: 'pending_review' | 'verified' | null;
}

export interface ResolveWordResponseDto {
  resolution: ResolveWordResolution;
  surfaceWord: string;
  aliasFrom: string | null;
  skipReason: string | null;
  contextualNoteVi: string | null;
  cached: boolean;
  fallbackMode: boolean;
  entry: ResolvedVocabEntryDto | null;
  quota: AiQuotaStatusDto | null;
}

interface TopicRow {
  id: number;
  code: string;
  name: string;
  nameVi: string;
}

@Injectable()
export class DictionaryAiService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly quotaService: AiQuotaService,
    private readonly auditService: AuditService,
  ) {}

  private buildCacheKey(surfaceWord: string, contextSentence?: string, hasBlank?: boolean): string {
    const ctxKey = hasBlank
      ? 'blank'
      : (contextSentence ?? '').trim().toLowerCase().slice(0, 120);
    const hash = createHash('sha256').update(`${surfaceWord}|${ctxKey}`).digest('hex');
    return `ai:dict:resolve:${hash}`;
  }

  private mapOxfordRow(row: Record<string, any>): ResolvedVocabEntryDto {
    return {
      id: Number(row.id),
      word: String(row.word),
      sourceType: 'oxford_3000',
      cefrLevel: row.cefrLevel,
      estimatedCefr: row.cefrLevel ?? null,
      partOfSpeech: String(row.partOfSpeech),
      phonetic: String(row.phonetic ?? ''),
      vietnameseMeaning: String(row.vietnameseMeaning),
      exampleEn: String(row.exampleEn ?? ''),
      exampleVi: String(row.exampleVi ?? ''),
      topicId: Number(row.topicId),
      topicName: row.topicName ?? null,
      topicNameVi: row.topicNameVi ?? null,
      audioUrl: row.audioUrl ?? null,
      verificationStatus: null,
    };
  }

  private mapExtendedRow(row: Record<string, any>): ResolvedVocabEntryDto {
    return {
      id: Number(row.id),
      word: String(row.word),
      sourceType: 'ai_extension',
      cefrLevel: row.cefrLevel,
      estimatedCefr: row.estimatedCefr ?? row.cefrLevel ?? null,
      partOfSpeech: String(row.partOfSpeech),
      phonetic: String(row.phonetic ?? ''),
      vietnameseMeaning: String(row.vietnameseMeaning),
      exampleEn: String(row.exampleEn ?? ''),
      exampleVi: String(row.exampleVi ?? ''),
      topicId: Number(row.topicId),
      topicName: row.topicName ?? null,
      topicNameVi: row.topicNameVi ?? null,
      audioUrl: row.audioUrl ?? null,
      verificationStatus: row.status === 'verified' ? 'verified' : 'pending_review',
    };
  }

  private async findOxfordByExactWord(word: string): Promise<Record<string, any> | null> {
    const rows = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level::text AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        v.audio_url AS "audioUrl"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      WHERE LOWER(v.word) = $1
      ORDER BY v.cefr_level ASC, v.sense_number ASC, v.id ASC
      LIMIT 1;
      `,
      [word],
    );
    return rows[0] ?? null;
  }

  private async findExtendedByExactWord(word: string): Promise<Record<string, any> | null> {
    const rows = await this.dataSource.query(
      `
      SELECT
        ev.id,
        ev.word,
        ev.cefr_level::text AS "cefrLevel",
        ev.estimated_cefr AS "estimatedCefr",
        ev.part_of_speech AS "partOfSpeech",
        ev.phonetic,
        ev.vietnamese_meaning AS "vietnameseMeaning",
        ev.example_en AS "exampleEn",
        ev.example_vi AS "exampleVi",
        ev.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        ev.audio_url AS "audioUrl",
        ev.status::text AS status,
        ev.contextual_note_vi AS "contextualNoteVi"
      FROM extended_vocabularies ev
      LEFT JOIN topics t ON t.id = ev.topic_id
      WHERE ev.word = $1
      ORDER BY
        CASE WHEN ev.status = 'rejected' THEN 1 ELSE 0 END ASC,
        ev.lookup_count DESC,
        ev.id ASC
      LIMIT 1;
      `,
      [word],
    );
    return rows[0] ?? null;
  }

  private async findAliasTarget(surfaceWord: string): Promise<{
    sourceType: WordSourceType;
    row: Record<string, any>;
  } | null> {
    const rows = await this.dataSource.query(
      `
      SELECT
        a.vocabulary_id AS "vocabularyId",
        a.extended_vocabulary_id AS "extendedVocabularyId",
        v.id AS v_id,
        v.word AS v_word,
        v.cefr_level::text AS v_cefr_level,
        v.part_of_speech AS v_pos,
        v.phonetic AS v_phonetic,
        v.vietnamese_meaning AS v_meaning,
        v.example_en AS v_ex_en,
        v.example_vi AS v_ex_vi,
        v.topic_id AS v_topic_id,
        vt.name AS v_topic_name,
        vt.name_vi AS v_topic_name_vi,
        v.audio_url AS v_audio_url,
        ev.id AS ev_id,
        ev.word AS ev_word,
        ev.cefr_level::text AS ev_cefr_level,
        ev.estimated_cefr AS ev_estimated_cefr,
        ev.part_of_speech AS ev_pos,
        ev.phonetic AS ev_phonetic,
        ev.vietnamese_meaning AS ev_meaning,
        ev.example_en AS ev_ex_en,
        ev.example_vi AS ev_ex_vi,
        ev.topic_id AS ev_topic_id,
        evt.name AS ev_topic_name,
        evt.name_vi AS ev_topic_name_vi,
        ev.audio_url AS ev_audio_url,
        ev.status::text AS ev_status,
        ev.contextual_note_vi AS ev_note_vi
      FROM word_lookup_aliases a
      LEFT JOIN vocabularies v ON v.id = a.vocabulary_id
      LEFT JOIN topics vt ON vt.id = v.topic_id
      LEFT JOIN extended_vocabularies ev ON ev.id = a.extended_vocabulary_id
      LEFT JOIN topics evt ON evt.id = ev.topic_id
      WHERE a.surface_form = $1
      LIMIT 1;
      `,
      [surfaceWord],
    );

    const r = rows[0];
    if (!r) return null;

    if (r.v_id) {
      return {
        sourceType: 'oxford_3000',
        row: {
          id: r.v_id,
          word: r.v_word,
          cefrLevel: r.v_cefr_level,
          partOfSpeech: r.v_pos,
          phonetic: r.v_phonetic,
          vietnameseMeaning: r.v_meaning,
          exampleEn: r.v_ex_en,
          exampleVi: r.v_ex_vi,
          topicId: r.v_topic_id,
          topicName: r.v_topic_name,
          topicNameVi: r.v_topic_name_vi,
          audioUrl: r.v_audio_url,
        },
      };
    }

    if (r.ev_id) {
      return {
        sourceType: 'ai_extension',
        row: {
          id: r.ev_id,
          word: r.ev_word,
          cefrLevel: r.ev_cefr_level,
          estimatedCefr: r.ev_estimated_cefr,
          partOfSpeech: r.ev_pos,
          phonetic: r.ev_phonetic,
          vietnameseMeaning: r.ev_meaning,
          exampleEn: r.ev_ex_en,
          exampleVi: r.ev_ex_vi,
          topicId: r.ev_topic_id,
          topicName: r.ev_topic_name,
          topicNameVi: r.ev_topic_name_vi,
          audioUrl: r.ev_audio_url,
          status: r.ev_status,
          contextualNoteVi: r.ev_note_vi,
        },
      };
    }

    return null;
  }

  private async findByStemCandidates(
    candidates: string[],
  ): Promise<{ sourceType: WordSourceType; row: Record<string, any> } | null> {
    if (candidates.length === 0) return null;

    const oxRows = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level::text AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        v.audio_url AS "audioUrl"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      WHERE LOWER(v.word) = ANY($1::text[])
      ORDER BY LENGTH(v.word) DESC, v.cefr_level ASC, v.id ASC
      LIMIT 1;
      `,
      [candidates],
    );
    if (oxRows.length > 0) {
      return { sourceType: 'oxford_3000', row: oxRows[0] };
    }

    const extRows = await this.dataSource.query(
      `
      SELECT
        ev.id,
        ev.word,
        ev.cefr_level::text AS "cefrLevel",
        ev.estimated_cefr AS "estimatedCefr",
        ev.part_of_speech AS "partOfSpeech",
        ev.phonetic,
        ev.vietnamese_meaning AS "vietnameseMeaning",
        ev.example_en AS "exampleEn",
        ev.example_vi AS "exampleVi",
        ev.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        ev.audio_url AS "audioUrl",
        ev.status::text AS status,
        ev.contextual_note_vi AS "contextualNoteVi"
      FROM extended_vocabularies ev
      LEFT JOIN topics t ON t.id = ev.topic_id
      WHERE ev.word = ANY($1::text[]) AND ev.status <> 'rejected'
      ORDER BY LENGTH(ev.word) DESC, ev.lookup_count DESC, ev.id ASC
      LIMIT 1;
      `,
      [candidates],
    );
    if (extRows.length > 0) {
      return { sourceType: 'ai_extension', row: extRows[0] };
    }

    return null;
  }

  private async incrementExtendedLookupCount(id: number): Promise<void> {
    // Only update non-indexed lookup_count (combined with fillfactor=85) so PostgreSQL performs a HOT update
    // without touching pg_trgm GIN indexes or mutating content updated_at.
    await this.dataSource.query(
      `UPDATE extended_vocabularies SET lookup_count = lookup_count + 1 WHERE id = $1;`,
      [id],
    );
  }

  private buildRejectedSkipResponse(
    surfaceWord: string,
    aliasFrom: string | null,
    quota: AiQuotaStatusDto | null = null,
  ): ResolveWordResponseDto {
    return {
      resolution: 'skipped',
      surfaceWord,
      aliasFrom,
      skipReason: 'rejected_by_admin',
      contextualNoteVi: 'Từ này đã bị quản trị viên từ chối khỏi từ điển mở rộng.',
      cached: false,
      fallbackMode: false,
      entry: null,
      quota,
    };
  }

  async resolveWord(userId: number, dto: ResolveWordDto): Promise<ResolveWordResponseDto> {
    const token = normalizeLookupToken(dto.word);
    if (!token) {
      return {
        resolution: 'skipped',
        surfaceWord: dto.word.trim().slice(0, 60),
        aliasFrom: null,
        skipReason: 'invalid_token',
        contextualNoteVi: 'Ký tự hoặc định dạng không phải từ vựng tiếng Anh hợp lệ.',
        cached: false,
        fallbackMode: false,
        entry: null,
        quota: null,
      };
    }

    if (token.isContraction) {
      return {
        resolution: 'skipped',
        surfaceWord: token.normalized,
        aliasFrom: null,
        skipReason: 'contraction',
        contextualNoteVi: 'Đây là dạng viết tắt trong câu (contraction), không thêm vào từ điển.',
        cached: false,
        fallbackMode: false,
        entry: null,
        quota: null,
      };
    }

    const surfaceWord = token.normalized;

    // Tier 1: Exact match in Oxford 3000 (0 AI tokens, 0 quota)
    const oxHit = await this.findOxfordByExactWord(surfaceWord);
    if (oxHit) {
      return {
        resolution: 'oxford_hit',
        surfaceWord,
        aliasFrom: token.strippedPossessive ? dto.word.trim().toLowerCase() : null,
        skipReason: null,
        contextualNoteVi: null,
        cached: false,
        fallbackMode: false,
        entry: this.mapOxfordRow(oxHit),
        quota: null,
      };
    }

    // Tier 2: Exact match in extended_vocabularies (0 AI tokens, 0 quota)
    const extHit = await this.findExtendedByExactWord(surfaceWord);
    if (extHit) {
      if (extHit.status === 'rejected') {
        return this.buildRejectedSkipResponse(
          surfaceWord,
          token.strippedPossessive ? dto.word.trim().toLowerCase() : null,
        );
      }
      await this.incrementExtendedLookupCount(Number(extHit.id));
      return {
        resolution: 'extended_hit',
        surfaceWord,
        aliasFrom: token.strippedPossessive ? dto.word.trim().toLowerCase() : null,
        skipReason: null,
        contextualNoteVi: extHit.contextualNoteVi ?? null,
        cached: false,
        fallbackMode: false,
        entry: this.mapExtendedRow(extHit),
        quota: null,
      };
    }

    // Tier 3: Alias table hit (e.g. sought -> seek, 0 AI tokens, 0 quota)
    const aliasHit = await this.findAliasTarget(surfaceWord);
    if (aliasHit) {
      if (aliasHit.sourceType === 'ai_extension') {
        if (aliasHit.row.status === 'rejected') {
          return this.buildRejectedSkipResponse(surfaceWord, surfaceWord);
        }
        await this.incrementExtendedLookupCount(Number(aliasHit.row.id));
      }
      return {
        resolution: 'alias_matched',
        surfaceWord,
        aliasFrom: surfaceWord,
        skipReason: null,
        contextualNoteVi:
          aliasHit.sourceType === 'ai_extension' ? aliasHit.row.contextualNoteVi ?? null : null,
        cached: false,
        fallbackMode: false,
        entry:
          aliasHit.sourceType === 'oxford_3000'
            ? this.mapOxfordRow(aliasHit.row)
            : this.mapExtendedRow(aliasHit.row),
        quota: null,
      };
    }

    // Tier 4: Conservative local stemmer exact DB match (0 AI tokens, 0 quota)
    const stemCandidates = buildLocalStemCandidates(surfaceWord);
    const stemHit = await this.findByStemCandidates(stemCandidates);
    if (stemHit) {
      if (stemHit.sourceType === 'ai_extension') {
        await this.incrementExtendedLookupCount(Number(stemHit.row.id));
      }
      return {
        resolution: 'alias_matched',
        surfaceWord,
        aliasFrom: surfaceWord,
        skipReason: null,
        contextualNoteVi:
          stemHit.sourceType === 'ai_extension' ? stemHit.row.contextualNoteVi ?? null : null,
        cached: false,
        fallbackMode: false,
        entry:
          stemHit.sourceType === 'oxford_3000'
            ? this.mapOxfordRow(stemHit.row)
            : this.mapExtendedRow(stemHit.row),
        quota: null,
      };
    }

    // Tier 5: Check Redis skip/resolved cache before calling Gemini
    const cacheKey = this.buildCacheKey(surfaceWord, dto.contextSentence, dto.hasBlank);
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw) as Omit<ResolveWordResponseDto, 'cached' | 'quota'>;
        const quota = await this.quotaService.getQuotaStatus(userId);
        return {
          ...parsed,
          cached: true,
          quota,
        };
      } catch {
        // Recompute on corrupted cache entry
      }
    }

    // Apply anti-spam minute limit + daily quota ONLY when truly invoking AI
    await this.quotaService.consumeMinuteLimit(userId);
    await this.quotaService.assertDailyQuotaAvailable(userId);

    const lockKey = `ai:dict:lock:${surfaceWord}`;
    const lockAcquired = await this.redis.set(lockKey, '1', 'EX', DICT_LOCK_TTL_SECONDS, 'NX');
    if (!lockAcquired) {
      // Another concurrent request is already classifying this word; check DB once more
      const recheckExt = await this.findExtendedByExactWord(surfaceWord);
      if (recheckExt) {
        if (recheckExt.status === 'rejected') {
          return this.buildRejectedSkipResponse(
            surfaceWord,
            null,
            await this.quotaService.getQuotaStatus(userId),
          );
        }
        return {
          resolution: 'extended_hit',
          surfaceWord,
          aliasFrom: null,
          skipReason: null,
          contextualNoteVi: recheckExt.contextualNoteVi ?? null,
          cached: true,
          fallbackMode: false,
          entry: this.mapExtendedRow(recheckExt),
          quota: await this.quotaService.getQuotaStatus(userId),
        };
      }
      return {
        resolution: 'ai_unavailable',
        surfaceWord,
        aliasFrom: null,
        skipReason: null,
        contextualNoteVi: 'Từ này đang được AI phân tích, vui lòng thử lại sau vài giây.',
        cached: false,
        fallbackMode: true,
        entry: null,
        quota: await this.quotaService.getQuotaStatus(userId),
      };
    }

    try {
      const topics: TopicRow[] = await this.dataSource.query(
        `SELECT id, code, name, name_vi AS "nameVi" FROM topics ORDER BY id ASC;`,
      );
      const topicByCode = new Map<string, number>();
      const topicInfoById = new Map<number, TopicRow>();
      let hintTopicCode: string | null = null;
      for (const t of topics) {
        topicByCode.set(t.code, Number(t.id));
        topicInfoById.set(Number(t.id), t);
        if (dto.hintTopicId && Number(t.id) === Number(dto.hintTopicId)) {
          hintTopicCode = t.code;
        }
      }

      let aiResult;
      try {
        aiResult = await this.aiProvider.classifyContextualWord({
          word: surfaceWord,
          contextSentence: dto.contextSentence,
          hasBlank: Boolean(dto.hasBlank),
          allowedPos: VALID_PARTS_OF_SPEECH,
          allowedTopicCodes: Array.from(topicByCode.keys()),
          hintTopicCode,
        });
        await this.quotaService.consumeDailyQuota(userId);
      } catch (err) {
        if (err instanceof ServiceUnavailableException || err instanceof Error) {
          return {
            resolution: 'ai_unavailable',
            surfaceWord,
            aliasFrom: null,
            skipReason: null,
            contextualNoteVi: 'Trợ lý AI tạm thời bận. Bạn vẫn có thể bấm loa để nghe phát âm từ này.',
            cached: false,
            fallbackMode: true,
            entry: null,
            quota: await this.quotaService.getQuotaStatus(userId),
          };
        }
        throw err;
      }

      const quota = await this.quotaService.getQuotaStatus(userId);

      // Non-dictionary token (proper noun, contraction, nonsense, symbol, offensive)
      if (!aiResult.shouldPersist) {
        const skipPayload: Omit<ResolveWordResponseDto, 'cached' | 'quota'> = {
          resolution: 'skipped',
          surfaceWord,
          aliasFrom: null,
          skipReason: aiResult.skipReason || 'proper_noun',
          contextualNoteVi:
            aiResult.vietnameseMeaning?.trim() ||
            aiResult.contextualNoteVi ||
            'Từ này không được đưa vào từ điển hệ thống.',
          fallbackMode: false,
          entry: null,
        };
        await this.redis.set(cacheKey, JSON.stringify(skipPayload), 'EX', DICT_CACHE_TTL_SECONDS);
        return {
          ...skipPayload,
          cached: false,
          quota,
        };
      }

      // Deterministic backend validation before DB write
      const validated = validateClassifiedEntry(aiResult, topicByCode, dto.hintTopicId ?? null);
      if (!validated.valid) {
        const fallbackSkip: ResolveWordResponseDto = {
          resolution: 'ai_unavailable',
          surfaceWord,
          aliasFrom: null,
          skipReason: validated.reason,
          contextualNoteVi: 'Dữ liệu AI trả về chưa đạt chuẩn từ điển nên chưa được lưu. Bạn thử lại sau nhé.',
          cached: false,
          fallbackMode: true,
          entry: null,
          quota,
        };
        return fallbackSkip;
      }

      const cleanEntry = validated.entry;

      // Recheck if AI-lemmatized headword already exists in Oxford 3000 (e.g. sought -> seek)
      const oxLemma = await this.findOxfordByExactWord(cleanEntry.word);
      if (oxLemma) {
        await this.dataSource.query(
          `
          INSERT INTO word_lookup_aliases (surface_form, lemma_word, vocabulary_id, extended_vocabulary_id)
          VALUES ($1, $2, $3, NULL)
          ON CONFLICT (surface_form) DO NOTHING;
          `,
          [surfaceWord, cleanEntry.word, Number(oxLemma.id)],
        );
        return {
          resolution: 'alias_matched',
          surfaceWord,
          aliasFrom: surfaceWord !== cleanEntry.word ? surfaceWord : null,
          skipReason: null,
          contextualNoteVi: cleanEntry.contextualNoteVi,
          cached: false,
          fallbackMode: false,
          entry: this.mapOxfordRow(oxLemma),
          quota,
        };
      }

      // Recheck if AI-lemmatized headword already exists in extended_vocabularies (when lemma differs from surface)
      if (cleanEntry.word !== surfaceWord) {
        const extLemma = await this.findExtendedByExactWord(cleanEntry.word);
        if (extLemma) {
          if (extLemma.status === 'rejected') {
            return this.buildRejectedSkipResponse(surfaceWord, surfaceWord, quota);
          }
          await this.incrementExtendedLookupCount(Number(extLemma.id));
          await this.dataSource.query(
            `
            INSERT INTO word_lookup_aliases (surface_form, lemma_word, vocabulary_id, extended_vocabulary_id)
            VALUES ($1, $2, NULL, $3)
            ON CONFLICT (surface_form) DO NOTHING;
            `,
            [surfaceWord, cleanEntry.word, Number(extLemma.id)],
          );
          return {
            resolution: 'alias_matched',
            surfaceWord,
            aliasFrom: surfaceWord,
            skipReason: null,
            contextualNoteVi: extLemma.contextualNoteVi ?? cleanEntry.contextualNoteVi,
            cached: false,
            fallbackMode: false,
            entry: this.mapExtendedRow(extLemma),
            quota,
          };
        }
      }

      // Persist new entry atomically in extended_vocabularies + alias (never touches vocabularies!)
      const safeContextSample = dto.contextSentence
        ? dto.contextSentence.trim().slice(0, 400)
        : null;

      const persisted = await this.dataSource.transaction(async (manager) => {
        const insertedRows = await manager.query(
          `
          INSERT INTO extended_vocabularies (
            word, cefr_level, estimated_cefr, part_of_speech, sense_number,
            phonetic, vietnamese_meaning, example_en, example_vi, topic_id,
            audio_url, source_context_type, source_context_sample, contextual_note_vi,
            status, confidence_score, lookup_count, ai_model, created_by_user_id
          )
          VALUES (
            $1, $2::cefr_level_enum, $3, $4, 1,
            $5, $6, $7, $8, $9,
            NULL, $10::extended_vocab_context_enum, $11, $12,
            'pending_review'::extended_vocab_status_enum, $13, 1, $14, $15
          )
          ON CONFLICT (word, part_of_speech, sense_number)
          DO UPDATE SET
            lookup_count = CASE
              WHEN extended_vocabularies.status = 'rejected' THEN extended_vocabularies.lookup_count
              ELSE extended_vocabularies.lookup_count + 1
            END
          RETURNING id, status::text AS status;
          `,
          [
            cleanEntry.word,
            cleanEntry.cefrLevel,
            cleanEntry.estimatedCefr,
            cleanEntry.partOfSpeech,
            cleanEntry.phonetic,
            cleanEntry.vietnameseMeaning,
            cleanEntry.exampleEn,
            cleanEntry.exampleVi,
            cleanEntry.topicId,
            dto.sourceContextType,
            safeContextSample,
            cleanEntry.contextualNoteVi,
            cleanEntry.confidenceScore,
            aiResult.modelName ?? null,
            userId,
          ],
        );

        const extId = Number(insertedRows[0]?.id);
        const status = (insertedRows[0]?.status as ExtendedVocabStatus) ?? 'pending_review';

        if (status !== 'rejected' && surfaceWord !== cleanEntry.word) {
          await manager.query(
            `
            INSERT INTO word_lookup_aliases (surface_form, lemma_word, vocabulary_id, extended_vocabulary_id)
            VALUES ($1, $2, NULL, $3)
            ON CONFLICT (surface_form) DO NOTHING;
            `,
            [surfaceWord, cleanEntry.word, extId],
          );
        }

        return { id: extId, status };
      });

      if (persisted.status === 'rejected') {
        return this.buildRejectedSkipResponse(
          surfaceWord,
          surfaceWord !== cleanEntry.word ? surfaceWord : null,
          quota,
        );
      }

      const topicMeta = topicInfoById.get(cleanEntry.topicId);

      await this.auditService.log({
        actorUserId: userId,
        action: 'EXTENDED_VOCAB_CREATED',
        targetType: 'extended_vocabulary',
        targetId: persisted.id,
        status: 'SUCCESS',
        metadata: {
          word: cleanEntry.word,
          surfaceWord,
          partOfSpeech: cleanEntry.partOfSpeech,
          cefrLevel: cleanEntry.cefrLevel,
          estimatedCefr: cleanEntry.estimatedCefr,
          topicId: cleanEntry.topicId,
          sourceContextType: dto.sourceContextType,
          modelName: aiResult.modelName ?? null,
        },
      });

      return {
        resolution: 'created_by_ai',
        surfaceWord,
        aliasFrom: surfaceWord !== cleanEntry.word ? surfaceWord : null,
        skipReason: null,
        contextualNoteVi: cleanEntry.contextualNoteVi,
        cached: false,
        fallbackMode: false,
        entry: {
          id: persisted.id,
          word: cleanEntry.word,
          sourceType: 'ai_extension',
          cefrLevel: cleanEntry.cefrLevel,
          estimatedCefr: cleanEntry.estimatedCefr,
          partOfSpeech: cleanEntry.partOfSpeech,
          phonetic: cleanEntry.phonetic,
          vietnameseMeaning: cleanEntry.vietnameseMeaning,
          exampleEn: cleanEntry.exampleEn,
          exampleVi: cleanEntry.exampleVi,
          topicId: cleanEntry.topicId,
          topicName: topicMeta?.name ?? null,
          topicNameVi: topicMeta?.nameVi ?? null,
          audioUrl: null,
          verificationStatus: persisted.status,
        },
        quota,
      };
    } finally {
      await this.redis.del(lockKey);
    }
  }

  async saveExtendedWord(userId: number, extendedVocabularyId: number) {
    const rows = await this.dataSource.query(
      `
      SELECT
        ev.id,
        ev.word,
        ev.cefr_level::text AS "cefrLevel",
        ev.estimated_cefr AS "estimatedCefr",
        ev.part_of_speech AS "partOfSpeech",
        ev.phonetic,
        ev.vietnamese_meaning AS "vietnameseMeaning"
      FROM extended_vocabularies ev
      WHERE ev.id = $1 AND ev.status <> 'rejected'
      LIMIT 1;
      `,
      [extendedVocabularyId],
    );
    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'EXTENDED_VOCAB_NOT_FOUND',
        message: 'Từ vựng mở rộng không tồn tại',
        details: null,
      });
    }
    const ev = rows[0];

    const inserted = await this.dataSource.query(
      `
      INSERT INTO user_saved_words (user_id, vocabulary_id, extended_vocabulary_id)
      VALUES ($1, NULL, $2)
      ON CONFLICT (user_id, extended_vocabulary_id) WHERE extended_vocabulary_id IS NOT NULL
      DO UPDATE SET extended_vocabulary_id = EXCLUDED.extended_vocabulary_id
      RETURNING created_at AS "savedAt";
      `,
      [userId, extendedVocabularyId],
    );

    return {
      vocabularyId: Number(ev.id),
      extendedVocabularyId: Number(ev.id),
      sourceType: 'ai_extension' as const,
      word: String(ev.word),
      cefrLevel: ev.cefrLevel,
      estimatedCefr: ev.estimatedCefr,
      partOfSpeech: String(ev.partOfSpeech),
      phonetic: String(ev.phonetic ?? ''),
      vietnameseMeaning: String(ev.vietnameseMeaning),
      savedAt: inserted[0]?.savedAt ?? new Date().toISOString(),
    };
  }

  async unsaveExtendedWord(userId: number, extendedVocabularyId: number) {
    await this.dataSource.query(
      `DELETE FROM user_saved_words WHERE user_id = $1 AND extended_vocabulary_id = $2;`,
      [userId, extendedVocabularyId],
    );
    return null;
  }

  // ===== Basic Admin Moderation Endpoints =====

  async listForAdmin(query: QueryAdminExtendedVocabDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;
    const params: unknown[] = [];
    let whereSql = '';
    if (query.status) {
      params.push(query.status);
      whereSql = `WHERE ev.status = $1::extended_vocab_status_enum`;
    }

    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM extended_vocabularies ev ${whereSql};`,
      params,
    );
    const total = Number(countRows[0]?.total ?? 0);

    const items = await this.dataSource.query(
      `
      SELECT
        ev.id,
        ev.word,
        ev.cefr_level::text AS "cefrLevel",
        ev.estimated_cefr AS "estimatedCefr",
        ev.part_of_speech AS "partOfSpeech",
        ev.phonetic,
        ev.vietnamese_meaning AS "vietnameseMeaning",
        ev.example_en AS "exampleEn",
        ev.example_vi AS "exampleVi",
        ev.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        ev.source_context_type::text AS "sourceContextType",
        ev.source_context_sample AS "sourceContextSample",
        ev.status::text AS status,
        ev.confidence_score AS "confidenceScore",
        ev.lookup_count AS "lookupCount",
        ev.ai_model AS "aiModel",
        ev.created_at AS "createdAt",
        ev.updated_at AS "updatedAt"
      FROM extended_vocabularies ev
      LEFT JOIN topics t ON t.id = ev.topic_id
      ${whereSql}
      ORDER BY ev.created_at DESC, ev.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
      `,
      [...params, limit, offset],
    );

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async updateByAdmin(adminUserId: number, id: number, dto: UpdateExtendedVocabDto) {
    const sets: string[] = [];
    const params: unknown[] = [];

    const pushField = (col: string, val: unknown, cast = '') => {
      params.push(val);
      sets.push(`${col} = $${params.length}${cast}`);
    };

    if (dto.vietnameseMeaning !== undefined) pushField('vietnamese_meaning', dto.vietnameseMeaning);
    if (dto.partOfSpeech !== undefined) pushField('part_of_speech', dto.partOfSpeech);
    if (dto.topicId !== undefined) pushField('topic_id', dto.topicId);
    if (dto.cefrLevel !== undefined) pushField('cefr_level', dto.cefrLevel, '::cefr_level_enum');
    if (dto.estimatedCefr !== undefined) pushField('estimated_cefr', dto.estimatedCefr);
    if (dto.phonetic !== undefined) {
      let ph = dto.phonetic.trim();
      if (!ph.startsWith('/')) ph = `/${ph}`;
      if (!ph.endsWith('/')) ph = `${ph}/`;
      pushField('phonetic', ph);
    }
    if (dto.exampleEn !== undefined) pushField('example_en', dto.exampleEn.trim());
    if (dto.exampleVi !== undefined) pushField('example_vi', dto.exampleVi.trim());
    if (dto.status !== undefined) {
      pushField('status', dto.status, '::extended_vocab_status_enum');
      if (dto.status === 'verified' || dto.status === 'rejected') {
        pushField('verified_by_user_id', adminUserId);
        sets.push(`verified_at = NOW()`);
      }
    }

    if (sets.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Không có trường nào để cập nhật.',
        details: null,
      });
    }

    sets.push(`updated_at = NOW()`);
    params.push(id);

    const rows = await this.dataSource.query(
      `
      UPDATE extended_vocabularies
      SET ${sets.join(', ')}
      WHERE id = $${params.length}
      RETURNING
        id,
        word,
        cefr_level::text AS "cefrLevel",
        estimated_cefr AS "estimatedCefr",
        part_of_speech AS "partOfSpeech",
        phonetic,
        vietnamese_meaning AS "vietnameseMeaning",
        example_en AS "exampleEn",
        example_vi AS "exampleVi",
        topic_id AS "topicId",
        status::text AS status,
        updated_at AS "updatedAt";
      `,
      params,
    );

    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'EXTENDED_VOCAB_NOT_FOUND',
        message: 'Từ vựng mở rộng không tồn tại',
        details: null,
      });
    }

    await this.auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_EXTENDED_VOCAB_UPDATED',
      targetType: 'extended_vocabulary',
      targetId: id,
      status: 'SUCCESS',
      metadata: { updatedFields: Object.keys(dto), status: (dto.status as ExtendedVocabStatus) ?? undefined },
    });

    return rows[0];
  }

  async deleteByAdmin(adminUserId: number, id: number) {
    const rows = await this.dataSource.query(
      `DELETE FROM extended_vocabularies WHERE id = $1 RETURNING id, word;`,
      [id],
    );
    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'EXTENDED_VOCAB_NOT_FOUND',
        message: 'Từ vựng mở rộng không tồn tại',
        details: null,
      });
    }
    await this.auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_EXTENDED_VOCAB_DELETED',
      targetType: 'extended_vocabulary',
      targetId: id,
      status: 'SUCCESS',
      metadata: { word: rows[0].word },
    });
    return { deleted: true, id: Number(id) };
  }
}

