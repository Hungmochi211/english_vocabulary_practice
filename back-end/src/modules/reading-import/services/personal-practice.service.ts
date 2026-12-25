import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { gradeTextAnswer, normalizeAnswer } from '../../algorithm/damerau-levenshtein.util';
import { maskWordInExample } from '../../algorithm/distractor.service';
import { fisherYatesShuffle } from '../../algorithm/fisher-yates.util';
import {
  QualityRating,
  Sm2LeitnerService,
} from '../../algorithm/sm2-leitner.service';
import { getTodayUtc7Date } from '../../../common/utils/timezone.util';
import { UserReadingImportSet } from '../entities/user-reading-import-set.entity';
import { UserReadingVocabulary } from '../entities/user-reading-vocabulary.entity';
import { UserReadingVocabAppearance } from '../entities/user-reading-vocab-appearance.entity';
import { UserReadingSm2Review } from '../entities/user-reading-sm2-review.entity';
import {
  chunkPersonalLessonIds,
  PersonalLessonChunk,
} from '../utils/personal-lesson-chunking.util';
import {
  CreatePracticeSessionDto,
  PersonalExerciseType,
  SubmitPracticeAnswerDto,
} from '../dto/personal-practice.dto';

export const PASSING_THRESHOLD_PERCENT = 80;

export interface PracticeSummaryEvaluation {
  effectiveTotalCount: number;
  passedCount: number;
  skippedCount: number;
  scorePercent: number | null;
  status: 'passed' | 'failed' | 'no_valid_items';
}

export function evaluatePracticeLessonOutcome(
  results: ReadonlyArray<{ skipped: boolean; countsAsCorrect: boolean }>,
  thresholdPercent = PASSING_THRESHOLD_PERCENT,
): PracticeSummaryEvaluation {
  const skippedCount = results.filter((r) => r.skipped).length;
  const effective = results.filter((r) => !r.skipped);
  const effectiveTotalCount = effective.length;

  if (effectiveTotalCount === 0) {
    return {
      effectiveTotalCount: 0,
      passedCount: 0,
      skippedCount,
      scorePercent: null,
      status: 'no_valid_items',
    };
  }

  const passedCount = effective.filter((r) => r.countsAsCorrect).length;
  const scorePercent = Number(((passedCount / effectiveTotalCount) * 100).toFixed(2));
  return {
    effectiveTotalCount,
    passedCount,
    skippedCount,
    scorePercent,
    status: scorePercent >= thresholdPercent ? 'passed' : 'failed',
  };
}

export interface PracticePlanResult {
  importSetId: number;
  sourceTitle: string;
  totalWords: number;
  chunks: PersonalLessonChunk<number>[];
}

export interface PracticeFlashcard {
  userReadingVocabId: number;
  word: string;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  userNote: string | null;
  contextSentence: string | null;
  audioUrl: string | null;
}

export interface PracticeQuestion {
  userReadingVocabId: number;
  exerciseType: PersonalExerciseType;
  prompt: string;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  contextSentence: string | null;
  clozeSentence: string | null;
  audioUrl: string | null;
  spokenWord?: string;
  options?: string[];
}

export interface PracticeSessionResult {
  passingThresholdPercent: number;
  flashcards: PracticeFlashcard[];
  questions: PracticeQuestion[];
}

export interface SubmitPracticeAnswerResult {
  skipped: boolean;
  skipReason: string | null;
  evaluation: 'exact' | 'near_match' | 'wrong' | null;
  countsAsCorrect: boolean;
  correctAnswer?: string;
  feedbackMessage?: string;
  sm2: {
    easinessFactor: number;
    repetitions: number;
    intervalDays: number;
    leitnerBox: number;
    nextReviewDate: string;
  } | null;
}

@Injectable()
export class PersonalPracticeService {
  constructor(
    @InjectRepository(UserReadingImportSet)
    private readonly importSetRepo: Repository<UserReadingImportSet>,
    @InjectRepository(UserReadingVocabulary)
    private readonly readingVocabRepo: Repository<UserReadingVocabulary>,
    @InjectRepository(UserReadingVocabAppearance)
    private readonly appearanceRepo: Repository<UserReadingVocabAppearance>,
    @InjectRepository(UserReadingSm2Review)
    private readonly sm2Repo: Repository<UserReadingSm2Review>,
    @InjectRepository(Vocabulary)
    private readonly oxfordRepo: Repository<Vocabulary>,
    private readonly sm2Service: Sm2LeitnerService,
  ) {}

  async getPracticePlan(userId: number, setId: number): Promise<PracticePlanResult> {
    const importSet = await this.importSetRepo.findOne({
      where: { id: setId, userId },
    });
    if (!importSet) {
      throw new NotFoundException({
        code: 'IMPORT_SET_NOT_FOUND',
        message: 'Không tìm thấy bộ tài liệu nhập thuộc tài khoản của bạn.',
      });
    }

    const appearances = await this.appearanceRepo.find({
      where: { importSetId: importSet.id },
      order: { id: 'ASC' },
    });
    const vocabIds = appearances.map((a) => a.userReadingVocabId);

    return {
      importSetId: importSet.id,
      sourceTitle: importSet.sourceTitle,
      totalWords: vocabIds.length,
      chunks: chunkPersonalLessonIds(vocabIds),
    };
  }

  async createPracticeSession(
    userId: number,
    dto: CreatePracticeSessionDto,
  ): Promise<PracticeSessionResult> {
    let targetIds: number[] = [];

    if (dto.vocabIds && dto.vocabIds.length > 0) {
      targetIds = Array.from(new Set(dto.vocabIds));
    } else if (dto.importSetId) {
      const plan = await this.getPracticePlan(userId, dto.importSetId);
      if (plan.chunks.length === 0) {
        return {
          passingThresholdPercent: PASSING_THRESHOLD_PERCENT,
          flashcards: [],
          questions: [],
        };
      }
      const chunkIdx = dto.chunkIndex ?? 1;
      const chunk = plan.chunks.find((c) => c.chunkIndex === chunkIdx) ?? plan.chunks[0];
      targetIds = chunk.vocabIds;
    } else {
      throw new BadRequestException({
        code: 'MISSING_PRACTICE_TARGET',
        message: 'Vui lòng cung cấp importSetId hoặc danh sách vocabIds để tạo phiên học.',
      });
    }

    const vocabs = await this.readingVocabRepo.find({
      where: { userId, id: In(targetIds) },
    });
    const byId = new Map(vocabs.map((v) => [v.id, v]));
    const orderedVocabs = targetIds
      .map((id) => byId.get(id))
      .filter((v): v is UserReadingVocabulary => Boolean(v));

    if (orderedVocabs.length === 0) {
      return {
        passingThresholdPercent: PASSING_THRESHOLD_PERCENT,
        flashcards: [],
        questions: [],
      };
    }

    const flashcards: PracticeFlashcard[] = orderedVocabs.map((v) => ({
      userReadingVocabId: v.id,
      word: v.word,
      partOfSpeech: v.partOfSpeech,
      phonetic: v.phonetic,
      vietnameseMeaning: v.vietnameseMeaning,
      userNote: v.userNote,
      contextSentence: v.latestContextSentence,
      audioUrl: v.audioUrl,
    }));

    // Build application exercises respecting requested full-lesson practiceMode (FR-009)
    const requestedMode = dto.practiceMode ?? 'mixed';
    const questions: PracticeQuestion[] = [];
    for (let i = 0; i < orderedVocabs.length; i++) {
      const vocab = orderedVocabs[i];
      const preferred: PersonalExerciseType =
        requestedMode === 'multiple_choice' || requestedMode === 'typing' || requestedMode === 'dictation'
          ? requestedMode
          : i % 3 === 0
            ? 'multiple_choice'
            : i % 3 === 1
              ? 'typing'
              : 'dictation';

      let chosenType: PersonalExerciseType = preferred;
      let options: string[] | undefined;

      if (chosenType === 'multiple_choice') {
        const distractors = await this.selectStrictDistractors(vocab);
        if (distractors.length === 3) {
          options = fisherYatesShuffle([vocab.vietnameseMeaning, ...distractors]);
        } else {
          // Strict Constitution II compliance: never pull cross-POS or cross-topic distractors -> fallback to typing
          chosenType = 'typing';
        }
      }

      const rawContext = vocab.latestContextSentence?.trim() || null;
      const maskedCloze = rawContext ? maskWordInExample(rawContext, vocab.word) : null;
      const clozeSentence =
        maskedCloze && maskedCloze.includes('_____') ? maskedCloze : null;

      questions.push({
        userReadingVocabId: vocab.id,
        exerciseType: chosenType,
        prompt:
          chosenType === 'multiple_choice'
            ? vocab.word
            : chosenType === 'dictation'
              ? 'Nghe và gõ lại chính xác từ tiếng Anh'
              : vocab.vietnameseMeaning,
        partOfSpeech: vocab.partOfSpeech,
        phonetic: vocab.phonetic,
        vietnameseMeaning: vocab.vietnameseMeaning,
        contextSentence: rawContext,
        clozeSentence,
        audioUrl: vocab.audioUrl,
        spokenWord: chosenType === 'dictation' ? vocab.word : undefined,
        options,
      });
    }

    return {
      passingThresholdPercent: PASSING_THRESHOLD_PERCENT,
      flashcards,
      questions,
    };
  }

  /**
   * Strictly selects 3 distinct wrong Vietnamese meanings matching BOTH `part_of_speech`
   * AND `topic_id` from Oxford 3000 (`vocabularies`), excluding the target word itself.
   */
  private async selectStrictDistractors(vocab: UserReadingVocabulary): Promise<string[]> {
    const candidates = await this.oxfordRepo.find({
      where: {
        partOfSpeech: vocab.partOfSpeech,
        topicId: vocab.topicId,
      },
      select: ['word', 'vietnameseMeaning'],
      take: 40,
    });

    const targetWordNorm = normalizeAnswer(vocab.word);
    const targetMeaningNorm = normalizeAnswer(vocab.vietnameseMeaning);

    const uniqueMeanings: string[] = [];
    const seen = new Set<string>([targetMeaningNorm]);

    for (const cand of fisherYatesShuffle(candidates)) {
      if (normalizeAnswer(cand.word) === targetWordNorm) continue;
      const mNorm = normalizeAnswer(cand.vietnameseMeaning);
      if (!mNorm || seen.has(mNorm)) continue;
      seen.add(mNorm);
      uniqueMeanings.push(cand.vietnameseMeaning);
      if (uniqueMeanings.length === 3) break;
    }

    return uniqueMeanings;
  }

  async submitPracticeAnswer(
    userId: number,
    dto: SubmitPracticeAnswerDto,
  ): Promise<SubmitPracticeAnswerResult> {
    const vocab = await this.readingVocabRepo.findOne({
      where: { id: dto.userReadingVocabId, userId },
    });

    // Safe mid-session deletion handling (FR-012 / A01)
    if (!vocab) {
      return {
        skipped: true,
        skipReason: 'word_deleted',
        evaluation: null,
        countsAsCorrect: false,
        feedbackMessage: 'Từ này đã bị xóa khỏi thư viện nên câu hỏi được bỏ qua an toàn.',
        sm2: null,
      };
    }

    let evaluation: 'exact' | 'near_match' | 'wrong';
    let countsAsCorrect: boolean;
    let feedbackMessage: string;
    let correctAnswer: string;
    let gradingStatusForSm2: 'exact' | 'near_match' | 'phonetic_match' | 'incorrect';

    if (dto.exerciseType === 'multiple_choice') {
      correctAnswer = vocab.vietnameseMeaning;
      const isExact = normalizeAnswer(dto.answer) === normalizeAnswer(vocab.vietnameseMeaning);
      evaluation = isExact ? 'exact' : 'wrong';
      countsAsCorrect = isExact;
      gradingStatusForSm2 = isExact ? 'exact' : 'incorrect';
      feedbackMessage = isExact
        ? 'Chính xác!'
        : `Chưa chính xác. Đáp án đúng là: ${vocab.vietnameseMeaning}`;
    } else {
      correctAnswer = vocab.word;
      const graded = gradeTextAnswer(dto.answer, vocab.word, dto.exerciseType);
      gradingStatusForSm2 = graded.gradingStatus;
      feedbackMessage = graded.feedbackMessage;
      if (graded.gradingStatus === 'exact') {
        evaluation = 'exact';
        countsAsCorrect = true;
      } else if (graded.gradingStatus === 'near_match') {
        evaluation = 'near_match';
        countsAsCorrect = true;
      } else {
        evaluation = 'wrong';
        countsAsCorrect = false;
      }
    }

    const q: QualityRating =
      dto.qualityRating !== undefined
        ? (dto.qualityRating as QualityRating)
        : this.sm2Service.deriveQualityRating(
            gradingStatusForSm2,
            dto.responseTimeMs ?? 4000,
            dto.answer,
          );

    const todayUtc7 = getTodayUtc7Date();
    let sm2Row = await this.sm2Repo.findOne({
      where: { userId, userReadingVocabId: vocab.id },
    });

    const currentState = {
      easinessFactor: sm2Row ? Number(sm2Row.easinessFactor) : 2.5,
      repetitions: sm2Row ? sm2Row.repetitions : 0,
      intervalDays: sm2Row ? sm2Row.intervalDays : 0,
    };

    const next = this.sm2Service.calculateNextSm2State(currentState, q, todayUtc7);

    if (!sm2Row) {
      sm2Row = this.sm2Repo.create({
        userId,
        userReadingVocabId: vocab.id,
        easinessFactor: next.easinessFactor.toFixed(2),
        repetitions: next.repetitions,
        intervalDays: next.intervalDays,
        nextReviewDate: next.nextReviewDate,
        leitnerBox: next.leitnerBox,
        lastQualityRating: q,
        lastReviewedAt: new Date(),
      });
    } else {
      sm2Row.easinessFactor = next.easinessFactor.toFixed(2);
      sm2Row.repetitions = next.repetitions;
      sm2Row.intervalDays = next.intervalDays;
      sm2Row.nextReviewDate = next.nextReviewDate;
      sm2Row.leitnerBox = next.leitnerBox;
      sm2Row.lastQualityRating = q;
      sm2Row.lastReviewedAt = new Date();
    }

    await this.sm2Repo.save(sm2Row);

    return {
      skipped: false,
      skipReason: null,
      evaluation,
      countsAsCorrect,
      correctAnswer,
      feedbackMessage,
      sm2: {
        easinessFactor: next.easinessFactor,
        repetitions: next.repetitions,
        intervalDays: next.intervalDays,
        leitnerBox: next.leitnerBox,
        nextReviewDate: next.nextReviewDate,
      },
    };
  }
}
