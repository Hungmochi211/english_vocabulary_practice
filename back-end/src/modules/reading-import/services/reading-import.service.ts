import { createHash } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { Topic } from '../../vocabulary/entities/topic.entity';
import { getTodayUtc7Date } from '../../../common/utils/timezone.util';
import {
  ReadingSourceType,
  UserReadingImportSet,
} from '../entities/user-reading-import-set.entity';
import { UserReadingVocabulary } from '../entities/user-reading-vocabulary.entity';
import {
  UserReadingVocabAppearance,
  VocabularyOrigin,
} from '../entities/user-reading-vocab-appearance.entity';
import { UserReadingSm2Review } from '../entities/user-reading-sm2-review.entity';
import {
  CLEAN_READING_WORD_REGEX,
  CommitImportDto,
} from '../dto/commit-import.dto';
import { FileValidatorService } from './file-validator.service';
import { DocxHighlightParserService } from './docx-highlight-parser.service';
import { VocabSpreadsheetParserService } from './vocab-spreadsheet-parser.service';
import { ImportContentKind } from '../dto/extract-reading.dto';
import {
  GeminiExtractorService,
  MAX_SUGGESTED_WORDS,
  normalizePartOfSpeech,
  RawExtractedWord,
} from './gemini-extractor.service';
import {
  chunkPersonalLessonIds,
  PersonalLessonChunk,
} from '../utils/personal-lesson-chunking.util';

export const LOW_CONFIDENCE_THRESHOLD = 0.75;

export interface DraftVocabularyItem {
  word: string;
  partOfSpeech: string;
  topicId: number;
  origin: VocabularyOrigin;
  userNote: string | null;
  aiMeaningVi: string;
  phonetic: string;
  contextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  confidence: number;
  lowConfidenceWarning: boolean;
  alreadyInLibrary: boolean;
}

export interface ExtractReadingResult {
  sourceType: ReadingSourceType;
  detectedImportKind: 'reading_passage' | 'vocabulary_list';
  originalFilename: string;
  suggestedTitle: string;
  warnings: string[];
  annotatedItems: DraftVocabularyItem[];
  suggestedItems: DraftVocabularyItem[];
}

export interface CommitImportResult {
  importSetId: number;
  sourceTitle: string;
  createdCount: number;
  mergedCount: number;
  lessonChunks: PersonalLessonChunk<number>[];
}

export function cleanReadingWord(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/\u00A0/g, ' ')
    .replace(/\([^)]*\)/g, ' ') // strip parenthetical context
    .replace(/[0-9]+/g, '') // strip homonym numbers/digits
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s*-\s*/g, '-')
    .trim()
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
    .toLowerCase();

  if (!cleaned || cleaned.length > 100) return null;
  if (!CLEAN_READING_WORD_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function mergeUserNotes(existingNote: string | null, incomingNote: string | null): string | null {
  const cleanExisting = (existingNote ?? '').replace(/\u00A0/g, ' ').trim();
  const cleanIncoming = (incomingNote ?? '').replace(/\u00A0/g, ' ').trim();

  if (!cleanIncoming) return cleanExisting || null;
  if (!cleanExisting) return cleanIncoming;

  const existingSegments = cleanExisting
    .split('|')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (existingSegments.includes(cleanIncoming.toLowerCase())) {
    return cleanExisting;
  }
  return `${cleanExisting} | ${cleanIncoming}`;
}

export function computeCommitPayloadHash(dto: CommitImportDto): string {
  const canonical = {
    sourceTitle: dto.sourceTitle.replace(/\u00A0/g, ' ').trim(),
    sourceType: dto.sourceType,
    items: [...dto.items]
      .map((item) => ({
        word: item.word.trim().toLowerCase(),
        partOfSpeech: item.partOfSpeech.trim(),
        topicId: item.topicId,
        origin: item.origin,
        vietnameseMeaning: item.vietnameseMeaning.replace(/\u00A0/g, ' ').trim(),
        phonetic: (item.phonetic ?? '').trim(),
        userNote: (item.userNote ?? '').replace(/\u00A0/g, ' ').trim(),
        contextSentence: (item.contextSentence ?? '').replace(/\u00A0/g, ' ').trim(),
      }))
      .sort((a, b) =>
        a.word === b.word
          ? a.partOfSpeech.localeCompare(b.partOfSpeech)
          : a.word.localeCompare(b.word),
      ),
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

@Injectable()
export class ReadingImportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly fileValidator: FileValidatorService,
    private readonly docxParser: DocxHighlightParserService,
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
    @Optional()
    private readonly vocabSpreadsheetParser: VocabSpreadsheetParserService = new VocabSpreadsheetParserService(),
  ) {}

  async extractFromUpload(
    userId: number,
    file: Express.Multer.File | undefined,
    targetLevel = 'B1',
    importKind: ImportContentKind = 'auto',
  ): Promise<ExtractReadingResult> {
    if (!file || !file.buffer) {
      throw new BadRequestException({
        code: 'MISSING_FILE',
        message: 'Vui lòng chọn tệp ảnh hoặc tài liệu bài đọc để tải lên.',
      });
    }

    let workingBuffer: Buffer | null = file.buffer;

    try {
      const validated = await this.fileValidator.validate(workingBuffer, file.originalname);
      const topics = await this.topicRepo.find({ order: { id: 'ASC' } });
      const topicByCode = new Map<string, number>();
      for (const t of topics) {
        topicByCode.set(t.code.toLowerCase(), t.id);
      }
      const defaultTopicId = topicByCode.get('daily_life') ?? topics[0]?.id ?? 1;
      const topicCodes = topics.map((t) => t.code);

      let rawResult;
      let detectedImportKind: 'reading_passage' | 'vocabulary_list' =
        importKind === 'vocabulary_list' ? 'vocabulary_list' : 'reading_passage';

      if (validated.sourceType === 'xlsx' || validated.sourceType === 'csv') {
        detectedImportKind = 'vocabulary_list';
        const parsedSheet =
          validated.sourceType === 'xlsx'
            ? await this.vocabSpreadsheetParser.parseXlsx(workingBuffer, validated.originalFilename)
            : this.vocabSpreadsheetParser.parseCsv(workingBuffer, validated.originalFilename);

        rawResult = {
          suggestedTitle: parsedSheet.suggestedTitle,
          detectedImportKind: 'vocabulary_list' as const,
          warnings: parsedSheet.warnings,
          annotated: parsedSheet.items,
          suggested: [],
        };
      } else if (validated.sourceType === 'image' || validated.sourceType === 'pdf') {
        rawResult = await this.geminiExtractor.extractFromMultimodal({
          buffer: workingBuffer,
          mimeType: validated.mimeType,
          targetLevel,
          topicCodes,
          importKind,
        });
        detectedImportKind =
          rawResult.detectedImportKind ??
          (importKind === 'vocabulary_list' ? 'vocabulary_list' : 'reading_passage');
      } else if (validated.sourceType === 'docx') {
        const parsedDocx = this.docxParser.parse(workingBuffer);
        if (!parsedDocx.plainText) {
          throw new BadRequestException({
            code: 'EMPTY_DOCX_CONTENT',
            message: 'Không tìm thấy nội dung tiếng Anh trong tệp DOCX.',
          });
        }
        rawResult = await this.geminiExtractor.extractFromText({
          plainText: parsedDocx.plainText,
          markedTerms: parsedDocx.markedTerms,
          targetLevel,
          topicCodes,
          allowAnnotated: true,
          importKind,
        });
        detectedImportKind =
          rawResult.detectedImportKind ??
          (importKind === 'vocabulary_list' ? 'vocabulary_list' : 'reading_passage');
      } else {
        const plainText = workingBuffer.toString('utf-8').replace(/\u00A0/g, ' ').trim();
        rawResult = await this.geminiExtractor.extractFromText({
          plainText,
          markedTerms: [],
          targetLevel,
          topicCodes,
          allowAnnotated: importKind !== 'reading_passage',
          importKind,
        });
        detectedImportKind =
          rawResult.detectedImportKind ??
          (importKind === 'vocabulary_list' ? 'vocabulary_list' : 'reading_passage');
      }

      // Clean, normalize, and dedupe with strict annotated > suggested precedence (FR-003)
      const seenKeys = new Map<string, { origin: VocabularyOrigin; raw: RawExtractedWord; cleanWord: string }>();

      const ingest = (list: RawExtractedWord[], origin: VocabularyOrigin, limit?: number) => {
        let added = 0;
        for (const item of list) {
          const cleaned = cleanReadingWord(item.word);
          if (!cleaned) continue;
          const pos = normalizePartOfSpeech(item.partOfSpeech);
          const key = `${cleaned}::${pos}`;
          if (seenKeys.has(key)) continue;
          seenKeys.set(key, {
            origin,
            raw: { ...item, partOfSpeech: pos },
            cleanWord: cleaned,
          });
          added++;
          if (limit && added >= limit) break;
        }
      };

      ingest(rawResult.annotated, 'annotated', 100);
      ingest(rawResult.suggested, 'suggested', MAX_SUGGESTED_WORDS);

      const allWords = Array.from(new Set(Array.from(seenKeys.values()).map((v) => v.cleanWord)));

      // Batch match Oxford 3000 without modifying vocabularies (FR-004)
      const oxfordMatches =
        allWords.length > 0
          ? await this.vocabRepo.find({ where: { word: In(allWords) } })
          : [];

      const oxfordByWordPos = new Map<string, Vocabulary>();
      const oxfordByWord = new Map<string, Vocabulary>();
      for (const ox of oxfordMatches) {
        const w = ox.word.toLowerCase();
        const wpKey = `${w}::${ox.partOfSpeech}`;
        if (!oxfordByWordPos.has(wpKey)) oxfordByWordPos.set(wpKey, ox);
        if (!oxfordByWord.has(w)) oxfordByWord.set(w, ox);
      }

      // Batch check existing personal library items for this user
      const existingPersonal =
        allWords.length > 0
          ? await this.readingVocabRepo.find({
              where: { userId, word: In(allWords) },
              select: ['word', 'partOfSpeech'],
            })
          : [];
      const existingSet = new Set(
        existingPersonal.map((e) => `${e.word.toLowerCase()}::${e.partOfSpeech}`),
      );

      const annotatedItems: DraftVocabularyItem[] = [];
      const suggestedItems: DraftVocabularyItem[] = [];

      for (const [key, entry] of seenKeys.entries()) {
        const { cleanWord, raw, origin } = entry;
        const ox = oxfordByWordPos.get(key) ?? oxfordByWord.get(cleanWord) ?? null;

        const resolvedTopicId =
          ox?.topicId ??
          topicByCode.get((raw.topicCode ?? '').toLowerCase()) ??
          defaultTopicId;

        // Meaning precedence: AI/sheet meaning > Oxford default meaning (user edit happens on Review screen)
        const meaningVi = raw.aiMeaningVi || ox?.vietnameseMeaning || 'Chưa có nghĩa';
        const phonetic = ox?.phonetic || raw.phonetic || '';
        const contextSentence = raw.contextSentence || ox?.exampleEn || null;

        const draft: DraftVocabularyItem = {
          word: cleanWord,
          partOfSpeech: ox?.partOfSpeech && raw.partOfSpeech === 'n.' && validated.sourceType !== 'image' && validated.sourceType !== 'pdf'
            ? ox.partOfSpeech
            : raw.partOfSpeech,
          topicId: resolvedTopicId,
          origin,
          userNote: raw.userNote,
          aiMeaningVi: meaningVi.slice(0, 255),
          phonetic: phonetic.slice(0, 100),
          contextSentence,
          oxfordVocabularyId: ox?.id ?? null,
          audioUrl: ox?.audioUrl ?? null,
          confidence: raw.confidence,
          lowConfidenceWarning: raw.confidence < LOW_CONFIDENCE_THRESHOLD,
          alreadyInLibrary: existingSet.has(key),
        };

        if (origin === 'annotated') {
          annotatedItems.push(draft);
        } else {
          suggestedItems.push(draft);
        }
      }

      const warnings = [...rawResult.warnings];
      if (annotatedItems.length === 0 && suggestedItems.length === 0) {
        warnings.push(
          'Không nhận dạng được từ vựng tiếng Anh hợp lệ. Vui lòng chụp rõ nét hơn hoặc tải tệp văn bản.',
        );
      }

      return {
        sourceType: validated.sourceType,
        detectedImportKind,
        originalFilename: validated.originalFilename,
        suggestedTitle: rawResult.suggestedTitle || validated.originalFilename.replace(/\.[^.]+$/, ''),
        warnings,
        annotatedItems,
        suggestedItems,
      };
    } finally {
      // Immediately release upload buffer reference on success, failure, or timeout (FR-005)
      workingBuffer = null;
      if (file) {
        (file as { buffer?: Buffer }).buffer = Buffer.alloc(0);
      }
    }
  }

  async commitImport(userId: number, dto: CommitImportDto): Promise<CommitImportResult> {
    const payloadHash = computeCommitPayloadHash(dto);

    // Deduplicate incoming items by (word, partOfSpeech) preserving annotated > suggested
    const deduped = new Map<string, CommitImportDto['items'][number]>();
    for (const item of dto.items) {
      const cleaned = cleanReadingWord(item.word);
      if (!cleaned) {
        throw new BadRequestException({
          code: 'INVALID_WORD',
          message: `Từ vựng "${item.word}" không đúng chuẩn từ sạch.`,
        });
      }
      const key = `${cleaned}::${item.partOfSpeech}`;
      const existing = deduped.get(key);
      if (!existing || (existing.origin === 'suggested' && item.origin === 'annotated')) {
        deduped.set(key, { ...item, word: cleaned });
      }
    }
    const items = Array.from(deduped.values());

    if (items.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_COMMIT_ITEMS',
        message: 'Vui lòng chọn ít nhất 1 từ hợp lệ để lưu vào thư viện.',
      });
    }

    // Re-verify Oxford 3000 binding on commit so words edited in Draft Review never inherit stale Oxford ID/audio/phonetic
    if (typeof this.vocabRepo?.find === 'function') {
      const commitWords = Array.from(new Set(items.map((it) => it.word)));
      const oxByWordMatches =
        commitWords.length > 0
          ? await this.vocabRepo.find({ where: { word: In(commitWords) } })
          : [];
      const oxByWordPos = new Map<string, Vocabulary>();
      const oxByWord = new Map<string, Vocabulary>();
      for (const ox of oxByWordMatches) {
        const w = ox.word.toLowerCase();
        if (!oxByWordPos.has(`${w}::${ox.partOfSpeech}`)) oxByWordPos.set(`${w}::${ox.partOfSpeech}`, ox);
        if (!oxByWord.has(w)) oxByWord.set(w, ox);
      }

      const staleOxIds = Array.from(
        new Set(
          items
            .map((it) => it.oxfordVocabularyId)
            .filter((id): id is number => typeof id === 'number' && id > 0),
        ),
      );
      const oxByIdMap = new Map<number, Vocabulary>();
      if (staleOxIds.length > 0) {
        const oxByIds = await this.vocabRepo.find({ where: { id: In(staleOxIds) } });
        for (const ox of oxByIds) {
          oxByIdMap.set(ox.id, ox);
        }
      }

      for (const item of items) {
        const matchedOx =
          oxByWordPos.get(`${item.word}::${item.partOfSpeech}`) ?? oxByWord.get(item.word) ?? null;

        if (matchedOx) {
          item.oxfordVocabularyId = matchedOx.id;
          item.audioUrl = matchedOx.audioUrl ?? null;
          if (!item.phonetic || !item.phonetic.trim()) {
            item.phonetic = matchedOx.phonetic || '';
          }
        } else if (item.oxfordVocabularyId) {
          const previousOx = oxByIdMap.get(item.oxfordVocabularyId);
          if (!previousOx || previousOx.word.toLowerCase() !== item.word) {
            // User edited the word (e.g. "take" -> "take advantage") without refreshing metadata
            item.oxfordVocabularyId = null;
            item.audioUrl = null;
            if (previousOx && item.phonetic?.trim() === previousOx.phonetic?.trim()) {
              item.phonetic = '';
            }
          }
        }
      }
    }

    // Check idempotency before transaction
    if (dto.clientRequestId) {
      const existingSet = await this.importSetRepo.findOne({
        where: { userId, clientRequestId: dto.clientRequestId },
      });
      if (existingSet) {
        if (existingSet.requestPayloadHash && existingSet.requestPayloadHash !== payloadHash) {
          throw new ConflictException({
            code: 'IDEMPOTENCY_CONFLICT',
            message: 'Mã phiên lưu (clientRequestId) đã được dùng cho một nội dung bài đọc khác.',
          });
        }
        const existingAppearances = await this.appearanceRepo.find({
          where: { importSetId: existingSet.id },
          order: { id: 'ASC' },
        });
        const vocabIds = existingAppearances.map((a) => a.userReadingVocabId);
        return {
          importSetId: existingSet.id,
          sourceTitle: existingSet.sourceTitle,
          createdCount: existingSet.savedWordCount,
          mergedCount: 0,
          lessonChunks: chunkPersonalLessonIds(vocabIds),
        };
      }
    }

    const todayUtc7 = getTodayUtc7Date();

    return this.dataSource.transaction(async (manager) => {
      const setRepo = manager.getRepository(UserReadingImportSet);
      const vocabRepo = manager.getRepository(UserReadingVocabulary);
      const appRepo = manager.getRepository(UserReadingVocabAppearance);
      const sm2Repo = manager.getRepository(UserReadingSm2Review);

      const createdSet = await setRepo.save(
        setRepo.create({
          userId,
          sourceTitle: dto.sourceTitle.replace(/\u00A0/g, ' ').trim(),
          sourceType: dto.sourceType,
          originalFilename: dto.originalFilename ?? null,
          savedWordCount: items.length,
          clientRequestId: dto.clientRequestId ?? null,
          requestPayloadHash: payloadHash,
        }),
      );

      let createdCount = 0;
      let mergedCount = 0;
      const committedVocabIds: number[] = [];

      for (const item of items) {
        const existing = await vocabRepo.findOne({
          where: { userId, word: item.word, partOfSpeech: item.partOfSpeech },
        });

        let vocabId: number;

        if (existing) {
          // Merge rule (FR-008): keep existing vietnamese_meaning & SM-2 untouched, append unique userNote, update latestContextSentence
          const nextNote = mergeUserNotes(existing.userNote, item.userNote ?? null);
          const nextContext = item.contextSentence?.trim()
            ? item.contextSentence.trim()
            : existing.latestContextSentence;
          await vocabRepo.update(existing.id, {
            userNote: nextNote,
            latestContextSentence: nextContext,
          });
          vocabId = existing.id;
          mergedCount++;
        } else {
          // Concurrent-safe upsert via ON CONFLICT (user_id, word, part_of_speech)
          const upsertRes = await manager.query(
            `
            INSERT INTO user_reading_vocabularies
              (user_id, word, part_of_speech, topic_id, phonetic, vietnamese_meaning, user_note, latest_context_sentence, oxford_vocabulary_id, audio_url)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (user_id, word, part_of_speech)
            DO UPDATE SET
              latest_context_sentence = COALESCE(EXCLUDED.latest_context_sentence, user_reading_vocabularies.latest_context_sentence),
              updated_at = NOW()
            RETURNING id, (xmax = 0) AS inserted
            `,
            [
              userId,
              item.word,
              item.partOfSpeech,
              item.topicId,
              (item.phonetic ?? '').trim().slice(0, 100),
              item.vietnameseMeaning.replace(/\u00A0/g, ' ').trim().slice(0, 255),
              item.userNote?.trim() || null,
              item.contextSentence?.trim() || null,
              item.oxfordVocabularyId ?? null,
              item.audioUrl?.trim().slice(0, 500) || null,
            ],
          );

          const row = upsertRes[0] as { id: number; inserted: boolean };
          vocabId = Number(row.id);

          if (row.inserted) {
            createdCount++;
            // Initialize SM-2 at 'new' state (FR-011)
            await sm2Repo.save(
              sm2Repo.create({
                userId,
                userReadingVocabId: vocabId,
                easinessFactor: '2.50',
                repetitions: 0,
                intervalDays: 0,
                nextReviewDate: todayUtc7,
                leitnerBox: 1,
                lastQualityRating: null,
                lastReviewedAt: null,
              }),
            );
          } else {
            mergedCount++;
          }
        }

        committedVocabIds.push(vocabId);

        await appRepo.upsert(
          {
            userReadingVocabId: vocabId,
            importSetId: createdSet.id,
            origin: item.origin,
            contextSentence: item.contextSentence?.trim() || null,
            sourceNote: item.userNote?.trim() || null,
          },
          ['userReadingVocabId', 'importSetId'],
        );
      }

      return {
        importSetId: createdSet.id,
        sourceTitle: createdSet.sourceTitle,
        createdCount,
        mergedCount,
        lessonChunks: chunkPersonalLessonIds(committedVocabIds),
      };
    });
  }
}
