import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { getTodayUtc7Date } from '../../../common/utils/timezone.util';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { Topic } from '../../vocabulary/entities/topic.entity';
import { UserReadingImportSet } from '../entities/user-reading-import-set.entity';
import { UserReadingVocabulary } from '../entities/user-reading-vocabulary.entity';
import {
  UserReadingVocabAppearance,
  VocabularyOrigin,
} from '../entities/user-reading-vocab-appearance.entity';
import { UserReadingSm2Review } from '../entities/user-reading-sm2-review.entity';
import {
  QueryLibraryDto,
  ReviewStatusFilter,
} from '../dto/query-library.dto';
import {
  CreateManualVocabDto,
  LookupPersonalVocabDto,
  RenameImportSetDto,
  UpdatePersonalVocabDto,
} from '../dto/update-personal-vocab.dto';
import {
  GeminiExtractorService,
  normalizePartOfSpeech,
} from './gemini-extractor.service';
import { cleanReadingWord, mergeUserNotes } from './reading-import.service';

export interface PersonalVocabularySourceItem {
  importSetId: number;
  sourceTitle: string;
  origin: VocabularyOrigin;
  contextSentence: string | null;
}

export interface PersonalVocabularyRow {
  id: number;
  word: string;
  partOfSpeech: string;
  topicId: number;
  phonetic: string;
  vietnameseMeaning: string;
  userNote: string | null;
  latestContextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  reviewStatus: ReviewStatusFilter;
  leitnerBox: number;
  nextReviewDate: string;
  sources: PersonalVocabularySourceItem[];
}

export interface PersonalLibraryPageResult {
  items: PersonalVocabularyRow[];
  total: number;
  page: number;
  limit: number;
}

export interface LookupVocabularyResult {
  word: string;
  partOfSpeech: string;
  topicId: number;
  phonetic: string;
  vietnameseMeaning: string;
  contextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  alreadyInLibrary: boolean;
  source: 'oxford' | 'ai' | 'manual';
}

export function deriveReviewStatus(
  sm2: Pick<UserReadingSm2Review, 'repetitions' | 'lastReviewedAt' | 'nextReviewDate' | 'leitnerBox'> | undefined,
  todayUtc7: string,
): ReviewStatusFilter {
  if (!sm2 || (sm2.repetitions === 0 && !sm2.lastReviewedAt)) {
    return 'new';
  }
  if (sm2.nextReviewDate <= todayUtc7) {
    return 'due';
  }
  if (sm2.leitnerBox >= 4) {
    return 'mastered';
  }
  return 'learning';
}

@Injectable()
export class PersonalLibraryService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly geminiExtractor: GeminiExtractorService,
    @InjectRepository(Vocabulary)
    private readonly vocabRepo: Repository<Vocabulary>,
    @InjectRepository(Topic)
    private readonly topicRepo: Repository<Topic>,
    @InjectRepository(UserReadingImportSet)
    private readonly importSetRepo: Repository<UserReadingImportSet>,
    @InjectRepository(UserReadingVocabulary)
    private readonly readingVocabRepo: Repository<UserReadingVocabulary>,
    @InjectRepository(UserReadingVocabAppearance)
    private readonly appearanceRepo: Repository<UserReadingVocabAppearance>,
    @InjectRepository(UserReadingSm2Review)
    private readonly sm2Repo: Repository<UserReadingSm2Review>,
  ) {}

  private mapEntityToRow(v: UserReadingVocabulary, todayUtc7: string): PersonalVocabularyRow {
    const reviewStatus = deriveReviewStatus(v.sm2Review, todayUtc7);
    return {
      id: v.id,
      word: v.word,
      partOfSpeech: v.partOfSpeech,
      topicId: v.topicId,
      phonetic: v.phonetic,
      vietnameseMeaning: v.vietnameseMeaning,
      userNote: v.userNote,
      latestContextSentence: v.latestContextSentence,
      oxfordVocabularyId: v.oxfordVocabularyId,
      audioUrl: v.audioUrl,
      reviewStatus,
      leitnerBox: v.sm2Review?.leitnerBox ?? 1,
      nextReviewDate: v.sm2Review?.nextReviewDate ?? todayUtc7,
      sources: (v.appearances ?? [])
        .filter((a) => Boolean(a.importSet))
        .map((a) => ({
          importSetId: a.importSetId,
          sourceTitle: a.importSet!.sourceTitle,
          origin: a.origin,
          contextSentence: a.contextSentence,
        })),
    };
  }

  private async resolveTopicLookup(): Promise<{
    topicByCode: Map<string, number>;
    topicCodes: string[];
    defaultTopicId: number;
  }> {
    const topics = await this.topicRepo.find({ order: { id: 'ASC' } });
    const topicByCode = new Map<string, number>();
    for (const t of topics) {
      topicByCode.set(t.code.toLowerCase(), t.id);
    }
    const defaultTopicId = topicByCode.get('daily_life') ?? topics[0]?.id ?? 1;
    return {
      topicByCode,
      topicCodes: topics.map((t) => t.code),
      defaultTopicId,
    };
  }

  private async findOxfordMatch(word: string, partOfSpeech?: string): Promise<Vocabulary | null> {
    const matches = await this.vocabRepo.find({ where: { word } });
    if (matches.length === 0) return null;
    if (partOfSpeech) {
      const exact = matches.find((m) => m.partOfSpeech === partOfSpeech);
      if (exact) return exact;
    }
    return matches[0];
  }

  async lookupVocabularyMetadata(
    userId: number,
    dto: LookupPersonalVocabDto,
  ): Promise<LookupVocabularyResult> {
    const cleanedWord = cleanReadingWord(dto.word);
    if (!cleanedWord) {
      throw new BadRequestException({
        code: 'INVALID_WORD',
        message: 'Từ vựng tiếng Anh không hợp lệ (chỉ dùng chữ cái tiếng Anh, khoảng trắng hoặc gạch nối).',
      });
    }

    const preferredPos = dto.partOfSpeech ? normalizePartOfSpeech(dto.partOfSpeech) : undefined;
    const { topicByCode, topicCodes, defaultTopicId } = await this.resolveTopicLookup();
    const ox = await this.findOxfordMatch(cleanedWord, preferredPos);

    if (ox) {
      const existing = await this.readingVocabRepo.findOne({
        where: { userId, word: cleanedWord, partOfSpeech: ox.partOfSpeech },
        select: ['id'],
      });
      return {
        word: cleanedWord,
        partOfSpeech: ox.partOfSpeech,
        topicId: ox.topicId,
        phonetic: ox.phonetic || '',
        vietnameseMeaning: ox.vietnameseMeaning,
        contextSentence: dto.contextSentence?.trim() || null,
        oxfordVocabularyId: ox.id,
        audioUrl: ox.audioUrl ?? null,
        alreadyInLibrary: Boolean(existing),
        source: 'oxford',
      };
    }

    const ai = await this.geminiExtractor.lookupSingleWord({
      word: cleanedWord,
      partOfSpeech: preferredPos,
      contextSentence: dto.contextSentence,
      userNote: dto.userNote,
      topicCodes,
    });

    const resolvedPos = ai?.partOfSpeech ?? preferredPos ?? 'n.';
    const resolvedTopicId =
      (ai?.topicCode ? topicByCode.get(ai.topicCode.toLowerCase()) : undefined) ?? defaultTopicId;

    const existing = await this.readingVocabRepo.findOne({
      where: { userId, word: cleanedWord, partOfSpeech: resolvedPos },
      select: ['id'],
    });

    return {
      word: cleanedWord,
      partOfSpeech: resolvedPos,
      topicId: resolvedTopicId,
      phonetic: ai?.phonetic ?? '',
      vietnameseMeaning: ai?.aiMeaningVi ?? '',
      contextSentence: dto.contextSentence?.trim() || ai?.contextSentence || null,
      oxfordVocabularyId: null,
      audioUrl: null,
      alreadyInLibrary: Boolean(existing),
      source: ai ? 'ai' : 'manual',
    };
  }

  async createManualVocabulary(
    userId: number,
    dto: CreateManualVocabDto,
  ): Promise<PersonalVocabularyRow> {
    const cleanedWord = cleanReadingWord(dto.word);
    if (!cleanedWord) {
      throw new BadRequestException({
        code: 'INVALID_WORD',
        message: 'Từ vựng tiếng Anh không hợp lệ (không chứa số, ngoặc đơn hay ký tự đặc biệt).',
      });
    }

    const pos = normalizePartOfSpeech(dto.partOfSpeech ?? 'n.');
    const cleanMeaning = dto.vietnameseMeaning.replace(/\u00A0/g, ' ').trim().slice(0, 255);
    if (!cleanMeaning) {
      throw new BadRequestException({
        code: 'EMPTY_MEANING',
        message: 'Nghĩa tiếng Việt không được để trống.',
      });
    }

    const cleanNote = dto.userNote ? dto.userNote.replace(/\u00A0/g, ' ').trim() || null : null;
    const cleanContext = dto.contextSentence
      ? dto.contextSentence.replace(/\u00A0/g, ' ').trim() || null
      : null;

    let targetImportSet: UserReadingImportSet | null = null;
    if (dto.importSetId) {
      targetImportSet = await this.importSetRepo.findOne({
        where: { id: dto.importSetId, userId },
      });
      if (!targetImportSet) {
        throw new NotFoundException({
          code: 'IMPORT_SET_NOT_FOUND',
          message: 'Không tìm thấy bộ tài liệu nhập thuộc tài khoản của bạn.',
        });
      }
    }

    const { topicByCode, topicCodes, defaultTopicId } = await this.resolveTopicLookup();
    const ox = await this.findOxfordMatch(cleanedWord, pos);

    let resolvedPhonetic = (dto.phonetic ?? '').replace(/\u00A0/g, ' ').trim();
    let resolvedTopicId = ox?.topicId ?? defaultTopicId;

    if (ox && !resolvedPhonetic) {
      resolvedPhonetic = ox.phonetic || '';
    } else if (!ox && !resolvedPhonetic) {
      const ai = await this.geminiExtractor.lookupSingleWord({
        word: cleanedWord,
        partOfSpeech: pos,
        contextSentence: cleanContext,
        userNote: cleanNote,
        topicCodes,
      });
      if (ai?.phonetic) resolvedPhonetic = ai.phonetic;
      if (ai?.topicCode) {
        resolvedTopicId = topicByCode.get(ai.topicCode.toLowerCase()) ?? resolvedTopicId;
      }
    }

    const todayUtc7 = getTodayUtc7Date();

    const vocabId = await this.dataSource.transaction(async (manager) => {
      const vocabRepo = manager.getRepository(UserReadingVocabulary);
      const appRepo = manager.getRepository(UserReadingVocabAppearance);
      const sm2Repo = manager.getRepository(UserReadingSm2Review);

      const existing = await vocabRepo.findOne({
        where: { userId, word: cleanedWord, partOfSpeech: pos },
      });

      let savedId: number;
      if (existing) {
        const nextNote = mergeUserNotes(existing.userNote, cleanNote);
        const nextContext = cleanContext ?? existing.latestContextSentence;
        await vocabRepo.update(existing.id, {
          vietnameseMeaning: cleanMeaning,
          phonetic: resolvedPhonetic ? resolvedPhonetic.slice(0, 100) : existing.phonetic,
          userNote: nextNote,
          latestContextSentence: nextContext,
        });
        savedId = existing.id;
      } else {
        const created = await vocabRepo.save(
          vocabRepo.create({
            userId,
            word: cleanedWord,
            partOfSpeech: pos,
            topicId: resolvedTopicId,
            phonetic: resolvedPhonetic.slice(0, 100),
            vietnameseMeaning: cleanMeaning,
            userNote: cleanNote,
            latestContextSentence: cleanContext,
            oxfordVocabularyId: ox?.id ?? null,
            audioUrl: ox?.audioUrl ?? null,
          }),
        );
        savedId = created.id;

        await sm2Repo.save(
          sm2Repo.create({
            userId,
            userReadingVocabId: savedId,
            easinessFactor: '2.50',
            repetitions: 0,
            intervalDays: 0,
            nextReviewDate: todayUtc7,
            leitnerBox: 1,
            lastQualityRating: null,
            lastReviewedAt: null,
          }),
        );
      }

      if (targetImportSet) {
        const existingApp = await appRepo.findOne({
          where: { userReadingVocabId: savedId, importSetId: targetImportSet.id },
        });
        if (!existingApp) {
          await appRepo.save(
            appRepo.create({
              userReadingVocabId: savedId,
              importSetId: targetImportSet.id,
              origin: 'annotated',
              contextSentence: cleanContext,
              sourceNote: cleanNote,
            }),
          );
          await manager.query(
            `UPDATE user_reading_import_sets SET saved_word_count = saved_word_count + 1, updated_at = NOW() WHERE id = $1 AND user_id = $2`,
            [targetImportSet.id, userId],
          );
        }
      }

      return savedId;
    });

    const loaded = await this.readingVocabRepo.findOneOrFail({
      where: { id: vocabId, userId },
      relations: ['sm2Review', 'appearances', 'appearances.importSet'],
    });
    return this.mapEntityToRow(loaded, todayUtc7);
  }

  async listImportSets(userId: number): Promise<UserReadingImportSet[]> {
    return this.importSetRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async renameImportSet(
    userId: number,
    setId: number,
    dto: RenameImportSetDto,
  ): Promise<UserReadingImportSet> {
    const existing = await this.importSetRepo.findOne({
      where: { id: setId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'IMPORT_SET_NOT_FOUND',
        message: 'Không tìm thấy bộ tài liệu nhập thuộc tài khoản của bạn.',
      });
    }
    existing.sourceTitle = dto.sourceTitle.replace(/\u00A0/g, ' ').trim();
    return this.importSetRepo.save(existing);
  }

  /**
   * Deleting an Import Set supports two modes (FR-012):
   * - `deleteExclusiveWords = false` (default API): removes the set & appearance links, preserving all vocab & SM-2.
   * - `deleteExclusiveWords = true`: also deletes personal vocabularies (& SM-2) linked EXCLUSIVELY to this set;
   *   words shared with any other import set are strictly preserved.
   */
  async deleteImportSet(
    userId: number,
    setId: number,
    deleteExclusiveWords = false,
  ): Promise<{ deleted: boolean; id: number; deletedWordCount: number }> {
    const existing = await this.importSetRepo.findOne({
      where: { id: setId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'IMPORT_SET_NOT_FOUND',
        message: 'Không tìm thấy bộ tài liệu nhập thuộc tài khoản của bạn.',
      });
    }

    if (!deleteExclusiveWords) {
      await this.importSetRepo.delete({ id: setId, userId });
      return { deleted: true, id: setId, deletedWordCount: 0 };
    }

    const deletedWordCount = await this.dataSource.transaction(async (manager) => {
      const exclusiveRows = (await manager.query(
        `
        SELECT a1.user_reading_vocab_id AS id
        FROM user_reading_vocab_appearances a1
        INNER JOIN user_reading_vocabularies v
          ON v.id = a1.user_reading_vocab_id AND v.user_id = $2
        WHERE a1.import_set_id = $1
          AND NOT EXISTS (
            SELECT 1
            FROM user_reading_vocab_appearances a2
            WHERE a2.user_reading_vocab_id = a1.user_reading_vocab_id
              AND a2.import_set_id <> $1
          )
        `,
        [setId, userId],
      )) as Array<{ id: number }>;

      const exclusiveIds = exclusiveRows.map((r) => Number(r.id));

      await manager.getRepository(UserReadingImportSet).delete({ id: setId, userId });

      if (exclusiveIds.length > 0) {
        await manager.query(
          `DELETE FROM user_reading_vocabularies WHERE user_id = $1 AND id = ANY($2::int[])`,
          [userId, exclusiveIds],
        );
      }

      return exclusiveIds.length;
    });

    return { deleted: true, id: setId, deletedWordCount };
  }

  private async queryFilteredRows(
    userId: number,
    filters: Omit<QueryLibraryDto, 'page' | 'limit'>,
  ): Promise<PersonalVocabularyRow[]> {
    const todayUtc7 = getTodayUtc7Date();

    const qb = this.readingVocabRepo
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.sm2Review', 'sm2')
      .leftJoinAndSelect('v.appearances', 'app')
      .leftJoinAndSelect('app.importSet', 'iset')
      .where('v.userId = :userId', { userId })
      .orderBy('v.createdAt', 'DESC')
      .addOrderBy('v.id', 'DESC');

    if (filters.q && filters.q.trim()) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(v.word) LIKE :pattern OR LOWER(v.vietnameseMeaning) LIKE :pattern OR LOWER(COALESCE(v.userNote, \'\')) LIKE :pattern)',
        { pattern },
      );
    }

    if (filters.importSetId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM user_reading_vocab_appearances a2 WHERE a2.user_reading_vocab_id = v.id AND a2.import_set_id = :importSetId)',
        { importSetId: filters.importSetId },
      );
    }

    if (filters.origin) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM user_reading_vocab_appearances a3 WHERE a3.user_reading_vocab_id = v.id AND a3.origin = :origin)',
        { origin: filters.origin },
      );
    }

    const entities = await qb.getMany();
    const mapped: PersonalVocabularyRow[] = entities.map((v) =>
      this.mapEntityToRow(v, todayUtc7),
    );

    if (filters.reviewStatus) {
      return mapped.filter((row) => row.reviewStatus === filters.reviewStatus);
    }
    return mapped;
  }

  async listPersonalVocabularies(
    userId: number,
    query: QueryLibraryDto,
  ): Promise<PersonalLibraryPageResult> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const allRows = await this.queryFilteredRows(userId, query);
    const total = allRows.length;
    const start = (page - 1) * limit;
    return {
      items: allRows.slice(start, start + limit),
      total,
      page,
      limit,
    };
  }

  async listAllForExport(
    userId: number,
    filters: Omit<QueryLibraryDto, 'page' | 'limit'>,
  ): Promise<PersonalVocabularyRow[]> {
    return this.queryFilteredRows(userId, filters);
  }

  /**
   * Last-Write-Wins update scoped strictly to owner `userId` (FR-008d, FR-012).
   * Automatically re-syncs Oxford 3000 / AI metadata (phonetic, audioUrl, topicId) whenever `word` or `partOfSpeech` changes.
   */
  async updatePersonalVocabulary(
    userId: number,
    id: number,
    dto: UpdatePersonalVocabDto,
  ): Promise<PersonalVocabularyRow> {
    const existing = await this.readingVocabRepo.findOne({
      where: { id, userId },
      relations: ['sm2Review', 'appearances', 'appearances.importSet'],
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PERSONAL_VOCAB_NOT_FOUND',
        message: 'Không tìm thấy mục từ cá nhân thuộc tài khoản của bạn.',
      });
    }

    const oldWord = existing.word;
    const oldPos = existing.partOfSpeech;
    const oldPhonetic = (existing.phonetic ?? '').trim();
    const oldMeaning = existing.vietnameseMeaning.trim();

    let nextWord = oldWord;
    if (dto.word !== undefined) {
      const cleaned = cleanReadingWord(dto.word);
      if (!cleaned) {
        throw new BadRequestException({
          code: 'INVALID_WORD',
          message: 'Từ vựng tiếng Anh không hợp lệ (không chứa số, ngoặc đơn hay ký tự đặc biệt).',
        });
      }
      nextWord = cleaned;
    }

    const nextPos =
      dto.partOfSpeech !== undefined ? normalizePartOfSpeech(dto.partOfSpeech) : oldPos;

    const wordChanged = nextWord !== oldWord;
    const posChanged = nextPos !== oldPos;

    if (wordChanged || posChanged) {
      const duplicate = await this.readingVocabRepo.findOne({
        where: { userId, word: nextWord, partOfSpeech: nextPos },
        select: ['id'],
      });
      if (duplicate && duplicate.id !== existing.id) {
        throw new ConflictException({
          code: 'DUPLICATE_PERSONAL_VOCAB',
          message: `Từ "${nextWord}" (${nextPos}) đã tồn tại trong thư viện cá nhân của bạn.`,
        });
      }
    }

    const incomingPhonetic =
      dto.phonetic !== undefined ? dto.phonetic.replace(/\u00A0/g, ' ').trim() : undefined;
    const incomingMeaning =
      dto.vietnameseMeaning !== undefined
        ? dto.vietnameseMeaning.replace(/\u00A0/g, ' ').trim()
        : undefined;

    const phoneticManuallyChanged =
      incomingPhonetic !== undefined && incomingPhonetic !== oldPhonetic;
    const meaningManuallyChanged =
      incomingMeaning !== undefined && incomingMeaning !== oldMeaning;

    existing.word = nextWord;
    existing.partOfSpeech = nextPos;

    if (incomingMeaning !== undefined && incomingMeaning.length > 0) {
      existing.vietnameseMeaning = incomingMeaning.slice(0, 255);
    }
    if (incomingPhonetic !== undefined) {
      existing.phonetic = incomingPhonetic.slice(0, 100);
    }
    if (dto.userNote !== undefined) {
      existing.userNote =
        dto.userNote === null ? null : dto.userNote.replace(/\u00A0/g, ' ').trim() || null;
    }
    if (dto.latestContextSentence !== undefined) {
      existing.latestContextSentence =
        dto.latestContextSentence === null
          ? null
          : dto.latestContextSentence.replace(/\u00A0/g, ' ').trim() || null;
    }

    // Cascade-sync derived dictionary metadata whenever word or partOfSpeech changes (FR-012)
    if (wordChanged || posChanged) {
      const ox = await this.findOxfordMatch(nextWord, nextPos);
      const shouldSync = dto.autoSyncMetadata !== false;

      if (ox) {
        existing.oxfordVocabularyId = ox.id;
        existing.audioUrl = ox.audioUrl ?? null;
        existing.topicId = ox.topicId;
        if (shouldSync && !phoneticManuallyChanged) {
          existing.phonetic = (ox.phonetic || '').slice(0, 100);
        }
        if (shouldSync && wordChanged && !meaningManuallyChanged) {
          existing.vietnameseMeaning = ox.vietnameseMeaning.slice(0, 255);
        }
      } else {
        existing.oxfordVocabularyId = null;
        existing.audioUrl = null;
        if (shouldSync) {
          const { topicByCode, topicCodes } = await this.resolveTopicLookup();
          const ai = await this.geminiExtractor.lookupSingleWord({
            word: nextWord,
            partOfSpeech: nextPos,
            contextSentence: existing.latestContextSentence,
            userNote: existing.userNote,
            topicCodes,
          });
          if (!phoneticManuallyChanged) {
            // Never keep stale phonetic from the previous word (e.g. /teɪk/ on "take advantage")
            existing.phonetic = ai?.phonetic ? ai.phonetic.slice(0, 100) : '';
          }
          if (wordChanged && !meaningManuallyChanged && ai?.aiMeaningVi) {
            existing.vietnameseMeaning = ai.aiMeaningVi.slice(0, 255);
          }
          if (ai?.topicCode) {
            const matchedTopicId = topicByCode.get(ai.topicCode.toLowerCase());
            if (matchedTopicId) existing.topicId = matchedTopicId;
          }
        } else if (!phoneticManuallyChanged && wordChanged) {
          existing.phonetic = '';
        }
      }
    }

    const saved = await this.readingVocabRepo.save(existing);
    const todayUtc7 = getTodayUtc7Date();

    return this.mapEntityToRow(saved, todayUtc7);
  }

  /**
   * Deleting a Personal Vocabulary Item cascades appearances & SM-2 and decrements saved_word_count (FR-012).
   */
  async deletePersonalVocabulary(
    userId: number,
    id: number,
  ): Promise<{ deleted: boolean; id: number }> {
    const existing = await this.readingVocabRepo.findOne({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PERSONAL_VOCAB_NOT_FOUND',
        message: 'Không tìm thấy mục từ cá nhân thuộc tài khoản của bạn.',
      });
    }

    await this.dataSource.transaction(async (manager) => {
      const appearances = await manager.getRepository(UserReadingVocabAppearance).find({
        where: { userReadingVocabId: id },
        select: ['importSetId'],
      });
      const affectedSetIds = Array.from(new Set(appearances.map((a) => a.importSetId)));

      await manager.getRepository(UserReadingVocabulary).delete({ id, userId });

      for (const setId of affectedSetIds) {
        await manager.query(
          `
          UPDATE user_reading_import_sets
          SET saved_word_count = GREATEST(0, saved_word_count - 1),
              updated_at = NOW()
          WHERE id = $1 AND user_id = $2
          `,
          [setId, userId],
        );
      }
    });

    return { deleted: true, id };
  }
}
