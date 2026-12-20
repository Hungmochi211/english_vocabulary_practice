import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { getTodayUtc7Date } from '../../common/utils/timezone.util';
import { fisherYatesShuffle } from '../algorithm/fisher-yates.util';
import { StreakService } from '../gamification/streak.service';
import { CorePartOfSpeech } from './entities/word-family.entity';
import {
  PosOptionSnapshot,
  PosPracticeMode,
  PosQuestionSnapshot,
} from './entities/pos-quiz-attempt.entity';
import {
  CheckPosAnswerDto,
  StartPosAttemptDto,
  SubmitPosAttemptDto,
} from './dto/pos-practice.dto';

const OPTION_LABELS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
export const CORE_POS_LIST: CorePartOfSpeech[] = ['n.', 'v.', 'adj.', 'adv.'];

export interface PublicPosOptionDto {
  label: 'A' | 'B' | 'C' | 'D';
  formId: number;
  displayText: string;
  word: string;
  partOfSpeech: CorePartOfSpeech | null;
  sourceType: 'oxford_3000' | 'extension';
  sourceTag: string;
}

export interface PublicPosQuestionDto {
  questionId: number;
  questionCode: string;
  wordFamilyId: number;
  rootWord: string;
  coreMeaningVi: string;
  topicId: number;
  topicName: string;
  topicNameVi: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  sentenceTemplate: string;
  grammarClueTag: string | null;
  requiresPosLabel: boolean;
  capitalizeOptions: boolean;
  options: PublicPosOptionDto[];
}

export interface ConfusionPairStat {
  expectedPos: CorePartOfSpeech;
  selectedPos: CorePartOfSpeech;
  count: number;
}

export interface PosAccuracyStat {
  partOfSpeech: CorePartOfSpeech;
  total: number;
  correct: number;
  accuracyPercentage: number;
}

export interface GrammarClueWeaknessStat {
  grammarClueTag: string;
  total: number;
  wrongCount: number;
  accuracyPercentage: number;
}

export interface PosConfusionMatrixResult {
  totalAnswered: number;
  totalCorrect: number;
  overallAccuracyPercentage: number;
  matrix: Record<CorePartOfSpeech, Record<CorePartOfSpeech, number>>;
  accuracyByPos: PosAccuracyStat[];
  topConfusedPairs: ConfusionPairStat[];
  weakGrammarClues: GrammarClueWeaknessStat[];
}

export function formatOptionDisplayText(
  word: string,
  _partOfSpeech?: CorePartOfSpeech,
  capitalizeOptions = false,
  _requiresPosLabel = false,
): string {
  return capitalizeOptions && word.length > 0
    ? word.charAt(0).toUpperCase() + word.slice(1)
    : word;
}

export function stripAnswersFromPosSnapshot(
  snapshot: PosQuestionSnapshot[],
): PublicPosQuestionDto[] {
  return snapshot.map((q) => ({
    questionId: q.questionId,
    questionCode: q.questionCode,
    wordFamilyId: q.wordFamilyId,
    rootWord: q.rootWord,
    coreMeaningVi: q.coreMeaningVi,
    topicId: q.topicId,
    topicName: q.topicName,
    topicNameVi: q.topicNameVi,
    cefrLevel: q.cefrLevel,
    sentenceTemplate: q.sentenceTemplate,
    grammarClueTag: q.grammarClueTag,
    requiresPosLabel: q.requiresPosLabel,
    capitalizeOptions: q.capitalizeOptions,
    options: q.options.map((opt) => ({
      label: opt.label,
      formId: opt.formId,
      // Never expose (n.)/(v.)/(adj.)/(adv.) labels on A/B/C/D buttons before submission
      displayText: formatOptionDisplayText(opt.word, opt.partOfSpeech, q.capitalizeOptions, false),
      word: opt.word,
      partOfSpeech: null,
      sourceType: opt.sourceType,
      sourceTag: opt.sourceTag,
    })),
  }));
}

export function buildConfusionMatrixResult(
  cellRows: Array<{
    expectedPos: CorePartOfSpeech;
    selectedPos: CorePartOfSpeech | null;
    isCorrect: boolean;
    cnt: number;
  }>,
  clueRows: Array<{
    grammarClueTag: string;
    total: number;
    wrongCount: number;
  }>,
): PosConfusionMatrixResult {
  const matrix: Record<CorePartOfSpeech, Record<CorePartOfSpeech, number>> = {
    'n.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
    'v.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
    'adj.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
    'adv.': { 'n.': 0, 'v.': 0, 'adj.': 0, 'adv.': 0 },
  };

  const totalByPos: Record<CorePartOfSpeech, number> = {
    'n.': 0,
    'v.': 0,
    'adj.': 0,
    'adv.': 0,
  };
  const correctByPos: Record<CorePartOfSpeech, number> = {
    'n.': 0,
    'v.': 0,
    'adj.': 0,
    'adv.': 0,
  };

  let totalAnswered = 0;
  let totalCorrect = 0;

  for (const row of cellRows) {
    const exp = row.expectedPos;
    const sel = row.selectedPos;
    const cnt = Number(row.cnt ?? 0);
    if (!CORE_POS_LIST.includes(exp) || cnt <= 0) continue;

    totalAnswered += cnt;
    totalByPos[exp] += cnt;
    if (row.isCorrect) {
      totalCorrect += cnt;
      correctByPos[exp] += cnt;
    }
    if (sel && CORE_POS_LIST.includes(sel)) {
      matrix[exp][sel] += cnt;
    }
  }

  const accuracyByPos: PosAccuracyStat[] = CORE_POS_LIST.map((pos) => {
    const total = totalByPos[pos];
    const correct = correctByPos[pos];
    return {
      partOfSpeech: pos,
      total,
      correct,
      accuracyPercentage: total > 0 ? Number(((correct / total) * 100).toFixed(2)) : 0,
    };
  });

  const confusedPairs: ConfusionPairStat[] = [];
  for (const exp of CORE_POS_LIST) {
    for (const sel of CORE_POS_LIST) {
      if (exp !== sel && matrix[exp][sel] > 0) {
        confusedPairs.push({
          expectedPos: exp,
          selectedPos: sel,
          count: matrix[exp][sel],
        });
      }
    }
  }
  confusedPairs.sort((a, b) => b.count - a.count);

  const weakGrammarClues: GrammarClueWeaknessStat[] = clueRows
    .map((r) => {
      const total = Number(r.total ?? 0);
      const wrongCount = Number(r.wrongCount ?? 0);
      const correct = Math.max(0, total - wrongCount);
      return {
        grammarClueTag: String(r.grammarClueTag),
        total,
        wrongCount,
        accuracyPercentage: total > 0 ? Number(((correct / total) * 100).toFixed(2)) : 0,
      };
    })
    .filter((r) => r.wrongCount > 0)
    .sort((a, b) => b.wrongCount - a.wrongCount || a.accuracyPercentage - b.accuracyPercentage)
    .slice(0, 5);

  return {
    totalAnswered,
    totalCorrect,
    overallAccuracyPercentage:
      totalAnswered > 0 ? Number(((totalCorrect / totalAnswered) * 100).toFixed(2)) : 0,
    matrix,
    accuracyByPos,
    topConfusedPairs: confusedPairs.slice(0, 5),
    weakGrammarClues,
  };
}

export interface LatestQuestionAnswerStatus {
  questionId: number;
  expectedPos: CorePartOfSpeech;
  latestIsCorrect: boolean;
  lastAnsweredAt: Date | string;
}

export interface PosFilterCombinationCount {
  topicId: number;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  targetPos: CorePartOfSpeech;
  requiresPosLabel: boolean;
  count: number;
}

/**
 * Prioritizes unseen questions first (Fisher-Yates shuffled), then previously seen
 * questions ordered oldest-first in wave buckets of `waveSize` (each wave shuffled
 * via Fisher-Yates) to prevent back-to-back session repeats while keeping randomness.
 */
export function rankByRecencyWithShuffle<T extends { questionId: number | string }>(
  questions: T[],
  lastAnsweredAtMsByQuestionId: Map<number, number>,
  waveSize: number,
): T[] {
  if (questions.length <= 1) return [...questions];

  const unseen: T[] = [];
  const seen: Array<{ item: T; lastMs: number }> = [];

  for (const q of questions) {
    const lastMs = lastAnsweredAtMsByQuestionId.get(Number(q.questionId));
    if (lastMs === undefined) {
      unseen.push(q);
    } else {
      seen.push({ item: q, lastMs });
    }
  }

  seen.sort((a, b) => a.lastMs - b.lastMs);

  const safeWaveSize = Math.max(1, Math.floor(waveSize || 1));
  const seenRanked: T[] = [];
  for (let i = 0; i < seen.length; i += safeWaveSize) {
    const wave = seen.slice(i, i + safeWaveSize).map((entry) => entry.item);
    seenRanked.push(...fisherYatesShuffle(wave));
  }

  return [...fisherYatesShuffle(unseen), ...seenRanked];
}

/**
 * Selects questions for a POS practice attempt:
 * - `standard` / `homograph_focus`: unseen first, then least-recently-answered waves.
 * - `weakness_drill`: unresolved mistakes (`latestIsCorrect === false`) first, then
 *   questions matching top weak POS from unresolved mistakes, then remaining pool,
 *   all ranked with anti-repeat recency waves.
 */
export function selectPosQuestionsForAttempt<
  T extends { questionId: number | string; expectedPos: CorePartOfSpeech | string },
>(
  questionRows: T[],
  mode: PosPracticeMode,
  requestedCount: number,
  latestHistory: LatestQuestionAnswerStatus[],
): T[] {
  const lastAnsweredAtMsByQuestionId = new Map<number, number>();
  for (const row of latestHistory) {
    const ts =
      row.lastAnsweredAt instanceof Date
        ? row.lastAnsweredAt.getTime()
        : Date.parse(String(row.lastAnsweredAt));
    lastAnsweredAtMsByQuestionId.set(
      Number(row.questionId),
      Number.isFinite(ts) ? ts : 0,
    );
  }

  if (mode !== 'weakness_drill') {
    return rankByRecencyWithShuffle(
      questionRows,
      lastAnsweredAtMsByQuestionId,
      requestedCount,
    ).slice(0, requestedCount);
  }

  const unresolvedRows = latestHistory.filter((r) => !Boolean(r.latestIsCorrect));
  const unresolvedMissedIds = new Set(unresolvedRows.map((r) => Number(r.questionId)));

  const weakPosCounts = new Map<string, number>();
  for (const r of unresolvedRows) {
    weakPosCounts.set(r.expectedPos, (weakPosCounts.get(r.expectedPos) ?? 0) + 1);
  }
  const topWeakPos = Array.from(weakPosCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([pos]) => pos);

  const tierMissed = rankByRecencyWithShuffle(
    questionRows.filter((q) => unresolvedMissedIds.has(Number(q.questionId))),
    lastAnsweredAtMsByQuestionId,
    requestedCount,
  );
  const tierWeakPos = rankByRecencyWithShuffle(
    questionRows.filter(
      (q) =>
        !unresolvedMissedIds.has(Number(q.questionId)) &&
        topWeakPos.includes(String(q.expectedPos)),
    ),
    lastAnsweredAtMsByQuestionId,
    requestedCount,
  );
  const tierRest = rankByRecencyWithShuffle(
    questionRows.filter(
      (q) =>
        !unresolvedMissedIds.has(Number(q.questionId)) &&
        !topWeakPos.includes(String(q.expectedPos)),
    ),
    lastAnsweredAtMsByQuestionId,
    requestedCount,
  );

  return [...tierMissed, ...tierWeakPos, ...tierRest].slice(0, requestedCount);
}

@Injectable()
export class PosPracticeService {
  constructor(
    private readonly dataSource: DataSource,
    @Optional() private readonly streakService?: StreakService,
  ) {}

  async getFiltersOverview() {
    const [totalsRow, topicRows, levelRows, posRows, combinationRows] = await Promise.all([
      this.dataSource.query(`
        SELECT
          COUNT(*)::int AS "totalQuestions",
          COUNT(*) FILTER (WHERE requires_pos_label = TRUE)::int AS "homographQuestions",
          COUNT(*) FILTER (WHERE capitalize_options = TRUE)::int AS "sentenceInitialQuestions"
        FROM pos_cloze_questions
        WHERE is_active = TRUE;
      `),
      this.dataSource.query(`
        SELECT
          t.id AS "topicId",
          t.code,
          t.name,
          t.name_vi AS "nameVi",
          COUNT(q.id)::int AS "questionCount"
        FROM topics t
        INNER JOIN pos_cloze_questions q ON q.topic_id = t.id AND q.is_active = TRUE
        GROUP BY t.id
        ORDER BY t.name ASC;
      `),
      this.dataSource.query(`
        SELECT cefr_level::text AS level, COUNT(*)::int AS count
        FROM pos_cloze_questions
        WHERE is_active = TRUE
        GROUP BY cefr_level
        ORDER BY cefr_level ASC;
      `),
      this.dataSource.query(`
        SELECT target_pos::text AS "partOfSpeech", COUNT(*)::int AS count
        FROM pos_cloze_questions
        WHERE is_active = TRUE
        GROUP BY target_pos
        ORDER BY target_pos ASC;
      `),
      this.dataSource.query(`
        SELECT
          topic_id AS "topicId",
          cefr_level::text AS "cefrLevel",
          target_pos::text AS "targetPos",
          requires_pos_label AS "requiresPosLabel",
          COUNT(*)::int AS count
        FROM pos_cloze_questions
        WHERE is_active = TRUE
        GROUP BY topic_id, cefr_level, target_pos, requires_pos_label
        ORDER BY topic_id ASC, cefr_level ASC, target_pos ASC;
      `),
    ]);

    return {
      totalQuestions: Number(totalsRow[0]?.totalQuestions ?? 0),
      homographQuestions: Number(totalsRow[0]?.homographQuestions ?? 0),
      sentenceInitialQuestions: Number(totalsRow[0]?.sentenceInitialQuestions ?? 0),
      topics: topicRows.map((r: Record<string, any>) => ({
        topicId: Number(r.topicId),
        code: String(r.code),
        name: String(r.name),
        nameVi: String(r.nameVi),
        questionCount: Number(r.questionCount),
      })),
      levels: levelRows.map((r: Record<string, any>) => ({
        level: String(r.level),
        count: Number(r.count),
      })),
      partsOfSpeech: posRows.map((r: Record<string, any>) => ({
        partOfSpeech: String(r.partOfSpeech) as CorePartOfSpeech,
        count: Number(r.count),
      })),
      combinations: (Array.isArray(combinationRows) ? combinationRows : []).map(
        (r: Record<string, any>): PosFilterCombinationCount => ({
          topicId: Number(r.topicId),
          cefrLevel: String(r.cefrLevel) as 'A1' | 'A2' | 'B1' | 'B2',
          targetPos: String(r.targetPos) as CorePartOfSpeech,
          requiresPosLabel: Boolean(r.requiresPosLabel),
          count: Number(r.count),
        }),
      ),
    };
  }

  async startAttempt(userId: number, dto: StartPosAttemptDto = {}) {
    const mode: PosPracticeMode = dto.mode ?? 'standard';
    const requestedCount = Math.min(30, Math.max(1, dto.count ?? 10));

    const whereClauses: string[] = ['q.is_active = TRUE'];
    const params: unknown[] = [];

    if (dto.topicId !== undefined) {
      params.push(dto.topicId);
      whereClauses.push(`q.topic_id = $${params.length}`);
    }
    if (dto.cefrLevel) {
      params.push(dto.cefrLevel);
      whereClauses.push(`q.cefr_level = $${params.length}::cefr_level_enum`);
    }
    if (dto.targetPos) {
      params.push(dto.targetPos);
      whereClauses.push(`q.target_pos = $${params.length}::pos_core_enum`);
    }
    if (mode === 'homograph_focus') {
      whereClauses.push('q.requires_pos_label = TRUE');
    }

    const questionRows: Array<Record<string, any>> = await this.dataSource.query(
      `
      SELECT
        q.id AS "questionId",
        q.question_code AS "questionCode",
        q.word_family_id AS "wordFamilyId",
        wf.root_word AS "rootWord",
        wf.core_meaning_vi AS "coreMeaningVi",
        q.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        q.cefr_level::text AS "cefrLevel",
        q.sentence_template AS "sentenceTemplate",
        q.completed_sentence AS "completedSentence",
        q.translation_vi AS "translationVi",
        q.explanation_vi AS "explanationVi",
        q.grammar_clue_tag AS "grammarClueTag",
        q.requires_pos_label AS "requiresPosLabel",
        q.capitalize_options AS "capitalizeOptions",
        q.target_form_id AS "expectedFormId",
        q.target_pos::text AS "expectedPos"
      FROM pos_cloze_questions q
      INNER JOIN word_families wf ON wf.id = q.word_family_id
      INNER JOIN topics t ON t.id = q.topic_id
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY q.id ASC;
      `,
      params,
    );

    if (questionRows.length === 0) {
      throw new NotFoundException({
        code: 'POS_QUESTIONS_NOT_FOUND',
        message: 'Không tìm thấy câu hỏi phân biệt từ loại nào phù hợp với bộ lọc đã chọn.',
        details: null,
      });
    }

    let selectedQuestions: Array<Record<string, any>>;
    if (questionRows.length <= 1) {
      selectedQuestions = [...questionRows];
    } else {
      const latestHistoryRows: Array<Record<string, any>> = await this.dataSource.query(
        `
        SELECT
          latest.question_id AS "questionId",
          latest.expected_pos::text AS "expectedPos",
          latest.is_correct AS "latestIsCorrect",
          latest.created_at AS "lastAnsweredAt"
        FROM (
          SELECT DISTINCT ON (question_id)
            question_id,
            expected_pos,
            is_correct,
            created_at,
            id
          FROM pos_quiz_attempt_answers
          WHERE user_id = $1
          ORDER BY question_id, created_at DESC, id DESC
        ) latest;
        `,
        [userId],
      );

      const latestHistory: LatestQuestionAnswerStatus[] = (
        Array.isArray(latestHistoryRows) ? latestHistoryRows : []
      ).map((r) => ({
        questionId: Number(r.questionId),
        expectedPos: String(r.expectedPos) as CorePartOfSpeech,
        latestIsCorrect: Boolean(r.latestIsCorrect),
        lastAnsweredAt: r.lastAnsweredAt,
      }));

      selectedQuestions = selectPosQuestionsForAttempt(
        questionRows as Array<Record<string, any> & { questionId: number; expectedPos: CorePartOfSpeech }>,
        mode,
        requestedCount,
        latestHistory,
      );
    }

    const familyIds = Array.from(new Set(selectedQuestions.map((q) => Number(q.wordFamilyId))));
    const formRows: Array<Record<string, any>> = await this.dataSource.query(
      `
      SELECT
        f.id AS "formId",
        f.word_family_id AS "wordFamilyId",
        f.part_of_speech::text AS "partOfSpeech",
        f.word,
        f.vietnamese_meaning AS "vietnameseMeaning",
        f.source_type::text AS "sourceType",
        f.source_tag AS "sourceTag",
        f.vocabulary_id AS "vocabularyId",
        f.morphological_suffix AS "morphologicalSuffix",
        v.phonetic,
        v.audio_url AS "audioUrl"
      FROM word_family_forms f
      LEFT JOIN vocabularies v ON v.id = f.vocabulary_id
      WHERE f.word_family_id = ANY($1::int[])
      ORDER BY f.id ASC;
      `,
      [familyIds],
    );

    const formsByFamily = new Map<number, Array<Record<string, any>>>();
    for (const f of formRows) {
      const famId = Number(f.wordFamilyId);
      const list = formsByFamily.get(famId) ?? [];
      list.push(f);
      formsByFamily.set(famId, list);
    }

    const snapshot: PosQuestionSnapshot[] = selectedQuestions.map((q) => {
      const famForms = formsByFamily.get(Number(q.wordFamilyId)) ?? [];
      if (famForms.length !== 4) {
        throw new BadRequestException({
          code: 'POS_FAMILY_INCOMPLETE',
          message: `Họ từ #${q.wordFamilyId} chưa đủ 4 dạng từ loại.`,
          details: null,
        });
      }

      const requiresPosLabel = Boolean(q.requiresPosLabel);
      const capitalizeOptions = Boolean(q.capitalizeOptions);

      const shuffledForms = fisherYatesShuffle(famForms);
      const options: PosOptionSnapshot[] = shuffledForms.map((f, idx) => {
        const pos = String(f.partOfSpeech) as CorePartOfSpeech;
        const word = String(f.word);
        return {
          label: OPTION_LABELS[idx],
          formId: Number(f.formId),
          word,
          displayText: formatOptionDisplayText(word, pos, capitalizeOptions, false),
          partOfSpeech: pos,
          sourceType: String(f.sourceType) as 'oxford_3000' | 'extension',
          sourceTag: String(f.sourceTag),
          vocabularyId: f.vocabularyId != null ? Number(f.vocabularyId) : null,
          vietnameseMeaning: String(f.vietnameseMeaning),
          morphologicalSuffix: f.morphologicalSuffix ? String(f.morphologicalSuffix) : null,
          phonetic: f.phonetic ? String(f.phonetic) : null,
          audioUrl: f.audioUrl ? String(f.audioUrl) : null,
        };
      });

      return {
        questionId: Number(q.questionId),
        questionCode: String(q.questionCode),
        wordFamilyId: Number(q.wordFamilyId),
        rootWord: String(q.rootWord),
        coreMeaningVi: String(q.coreMeaningVi),
        topicId: Number(q.topicId),
        topicName: String(q.topicName),
        topicNameVi: String(q.topicNameVi),
        cefrLevel: String(q.cefrLevel) as 'A1' | 'A2' | 'B1' | 'B2',
        sentenceTemplate: String(q.sentenceTemplate),
        completedSentence: String(q.completedSentence),
        translationVi: String(q.translationVi),
        explanationVi: String(q.explanationVi),
        grammarClueTag: q.grammarClueTag ? String(q.grammarClueTag) : null,
        requiresPosLabel,
        capitalizeOptions,
        expectedFormId: Number(q.expectedFormId),
        expectedPos: String(q.expectedPos) as CorePartOfSpeech,
        options,
      };
    });

    const insertedRows: Array<{ id: number; startedAt: Date }> = await this.dataSource.query(
      `
      INSERT INTO pos_quiz_attempts (
        user_id, topic_id, cefr_level, target_pos, mode,
        status, questions_snapshot, total_questions
      )
      VALUES ($1, $2, $3::cefr_level_enum, $4::pos_core_enum, $5, 'in_progress', $6::jsonb, $7)
      RETURNING id, started_at AS "startedAt";
      `,
      [
        userId,
        dto.topicId ?? null,
        dto.cefrLevel ?? null,
        dto.targetPos ?? null,
        mode,
        JSON.stringify(snapshot),
        snapshot.length,
      ],
    );

    const created = insertedRows[0];
    return {
      attemptId: Number(created.id),
      mode,
      status: 'in_progress' as const,
      totalQuestions: snapshot.length,
      startedAt:
        created.startedAt instanceof Date
          ? created.startedAt.toISOString()
          : String(created.startedAt),
      questions: stripAnswersFromPosSnapshot(snapshot),
    };
  }

  /**
   * Instant per-question check (for Duolingo-style bottom feedback sheet & immediate AI mistake diagnosis).
   * Persists the first checked answer immutably via ON CONFLICT DO NOTHING so learners cannot tamper scores.
   */
  async checkAnswer(userId: number, attemptId: number, dto: CheckPosAnswerDto) {
    const attemptRows = await this.dataSource.query(
      `
      SELECT id, status, questions_snapshot AS "questionsSnapshot"
      FROM pos_quiz_attempts
      WHERE id = $1 AND user_id = $2
      LIMIT 1;
      `,
      [attemptId, userId],
    );

    if (attemptRows.length === 0) {
      throw new NotFoundException({
        code: 'POS_ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy phiên luyện tập từ loại này.',
        details: null,
      });
    }

    const attempt = attemptRows[0];
    if (attempt.status === 'submitted') {
      throw new ConflictException({
        code: 'POS_ATTEMPT_ALREADY_SUBMITTED',
        message: 'Phiên luyện tập này đã kết thúc.',
        details: null,
      });
    }

    const snapshot: PosQuestionSnapshot[] = Array.isArray(attempt.questionsSnapshot)
      ? attempt.questionsSnapshot
      : [];
    const q = snapshot.find((item) => item.questionId === Number(dto.questionId));
    if (!q) {
      throw new NotFoundException({
        code: 'POS_QUESTION_NOT_IN_ATTEMPT',
        message: 'Câu hỏi không thuộc phiên luyện tập hiện tại.',
        details: null,
      });
    }

    const selectedOption = q.options.find((opt) => opt.formId === Number(dto.selectedFormId));
    if (!selectedOption) {
      throw new BadRequestException({
        code: 'INVALID_POS_OPTION_SELECTED',
        message: `Phương án formId=${dto.selectedFormId} không thuộc câu hỏi #${q.questionId}.`,
        details: null,
      });
    }

    const expectedOption = q.options.find((opt) => opt.formId === q.expectedFormId);
    const sameSurfaceWord =
      Boolean(expectedOption) &&
      selectedOption.word.trim().toLowerCase() === expectedOption!.word.trim().toLowerCase();
    const isCorrect = selectedOption.formId === q.expectedFormId || sameSurfaceWord;
    // Keep chk_pos_answer_consistency satisfied when homograph shares identical surface spelling
    const resolvedFormId = isCorrect ? q.expectedFormId : selectedOption.formId;
    const resolvedPos = isCorrect ? q.expectedPos : selectedOption.partOfSpeech;
    const hintUsed = Boolean(dto.hintUsed);
    const responseTimeMs = Math.min(
      300000,
      Math.max(0, Math.floor(dto.responseTimeMs ?? 0)),
    );

    await this.dataSource.query(
      `
      INSERT INTO pos_quiz_attempt_answers (
        attempt_id, user_id, question_id, word_family_id,
        expected_form_id, selected_form_id, expected_pos, selected_pos,
        is_correct, hint_used, response_time_ms
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, $7::pos_core_enum, $8::pos_core_enum,
        $9, $10, $11
      )
      ON CONFLICT (attempt_id, question_id) DO NOTHING;
      `,
      [
        attemptId,
        userId,
        q.questionId,
        q.wordFamilyId,
        q.expectedFormId,
        resolvedFormId,
        q.expectedPos,
        resolvedPos,
        isCorrect,
        hintUsed,
        responseTimeMs,
      ],
    );

    return {
      attemptId,
      questionId: q.questionId,
      questionCode: q.questionCode,
      wordFamilyId: q.wordFamilyId,
      rootWord: q.rootWord,
      coreMeaningVi: q.coreMeaningVi,
      sentenceTemplate: q.sentenceTemplate,
      completedSentence: q.completedSentence,
      translationVi: q.translationVi,
      explanationVi: q.explanationVi,
      grammarClueTag: q.grammarClueTag,
      expectedFormId: q.expectedFormId,
      expectedPos: q.expectedPos,
      selectedFormId: resolvedFormId,
      selectedPos: resolvedPos,
      isCorrect,
      hintUsed,
      responseTimeMs,
      options: q.options,
    };
  }

  async submitAttempt(userId: number, attemptId: number, dto: SubmitPosAttemptDto) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();

    try {
      const attemptRows = await qr.query(
        `
        SELECT
          id,
          user_id AS "userId",
          mode,
          status,
          questions_snapshot AS "questionsSnapshot",
          total_questions AS "totalQuestions",
          started_at AS "startedAt"
        FROM pos_quiz_attempts
        WHERE id = $1 AND user_id = $2
        FOR UPDATE;
        `,
        [attemptId, userId],
      );

      if (attemptRows.length === 0) {
        throw new NotFoundException({
          code: 'POS_ATTEMPT_NOT_FOUND',
          message: 'Không tìm thấy phiên luyện tập từ loại này.',
          details: null,
        });
      }

      const attempt = attemptRows[0];
      if (attempt.status === 'submitted') {
        throw new ConflictException({
          code: 'POS_ATTEMPT_ALREADY_SUBMITTED',
          message: 'Phiên luyện tập này đã được nộp trước đó.',
          details: null,
        });
      }

      const snapshot: PosQuestionSnapshot[] = Array.isArray(attempt.questionsSnapshot)
        ? attempt.questionsSnapshot
        : [];
      const submittedAnswers = Array.isArray(dto?.answers) ? dto.answers : [];
      const answerByQuestionId = new Map(
        submittedAnswers.map((a) => [Number(a.questionId), a]),
      );

      // Load any answers already persisted via per-question check-answer (immutable first submission)
      const existingRows = await qr.query(
        `
        SELECT
          question_id AS "questionId",
          selected_form_id AS "selectedFormId",
          selected_pos::text AS "selectedPos",
          is_correct AS "isCorrect",
          hint_used AS "hintUsed",
          response_time_ms AS "responseTimeMs"
        FROM pos_quiz_attempt_answers
        WHERE attempt_id = $1 AND user_id = $2;
        `,
        [attemptId, userId],
      );
      const existingByQuestionId = new Map<number, Record<string, any>>();
      for (const row of Array.isArray(existingRows) ? existingRows : []) {
        existingByQuestionId.set(Number(row.questionId), row);
      }

      let correctCount = 0;
      const results = [];

      for (const q of snapshot) {
        const persisted = existingByQuestionId.get(q.questionId);
        if (persisted) {
          const isCorrect = Boolean(persisted.isCorrect);
          if (isCorrect) correctCount += 1;
          results.push({
            questionId: q.questionId,
            questionCode: q.questionCode,
            wordFamilyId: q.wordFamilyId,
            rootWord: q.rootWord,
            coreMeaningVi: q.coreMeaningVi,
            sentenceTemplate: q.sentenceTemplate,
            completedSentence: q.completedSentence,
            translationVi: q.translationVi,
            explanationVi: q.explanationVi,
            grammarClueTag: q.grammarClueTag,
            expectedFormId: q.expectedFormId,
            expectedPos: q.expectedPos,
            selectedFormId:
              persisted.selectedFormId != null ? Number(persisted.selectedFormId) : null,
            selectedPos: (persisted.selectedPos ?? null) as CorePartOfSpeech | null,
            isCorrect,
            hintUsed: Boolean(persisted.hintUsed),
            responseTimeMs: Number(persisted.responseTimeMs ?? 0),
            options: q.options,
          });
          continue;
        }

        const submitted = answerByQuestionId.get(q.questionId);
        const rawSelectedId =
          submitted?.selectedFormId != null ? Number(submitted.selectedFormId) : null;

        let selectedOption: PosOptionSnapshot | null = null;
        if (rawSelectedId !== null) {
          selectedOption = q.options.find((opt) => opt.formId === rawSelectedId) ?? null;
          if (!selectedOption) {
            throw new BadRequestException({
              code: 'INVALID_POS_OPTION_SELECTED',
              message: `Phương án formId=${rawSelectedId} không thuộc câu hỏi #${q.questionId}.`,
              details: null,
            });
          }
        }

        const expectedOption = q.options.find((opt) => opt.formId === q.expectedFormId);
        const sameSurfaceWord =
          selectedOption !== null &&
          Boolean(expectedOption) &&
          selectedOption.word.trim().toLowerCase() === expectedOption!.word.trim().toLowerCase();
        const isCorrect =
          selectedOption !== null &&
          (selectedOption.formId === q.expectedFormId || sameSurfaceWord);
        if (isCorrect) correctCount += 1;

        const resolvedFormId =
          selectedOption === null
            ? null
            : isCorrect
              ? q.expectedFormId
              : selectedOption.formId;
        const resolvedPos =
          selectedOption === null
            ? null
            : isCorrect
              ? q.expectedPos
              : selectedOption.partOfSpeech;

        const hintUsed = Boolean(submitted?.hintUsed);
        const responseTimeMs = Math.min(
          300000,
          Math.max(0, Math.floor(submitted?.responseTimeMs ?? 0)),
        );

        await qr.query(
          `
          INSERT INTO pos_quiz_attempt_answers (
            attempt_id, user_id, question_id, word_family_id,
            expected_form_id, selected_form_id, expected_pos, selected_pos,
            is_correct, hint_used, response_time_ms
          )
          VALUES (
            $1, $2, $3, $4,
            $5, $6, $7::pos_core_enum, $8::pos_core_enum,
            $9, $10, $11
          )
          ON CONFLICT (attempt_id, question_id) DO NOTHING;
          `,
          [
            attemptId,
            userId,
            q.questionId,
            q.wordFamilyId,
            q.expectedFormId,
            resolvedFormId,
            q.expectedPos,
            resolvedPos,
            isCorrect,
            hintUsed,
            responseTimeMs,
          ],
        );

        results.push({
          questionId: q.questionId,
          questionCode: q.questionCode,
          wordFamilyId: q.wordFamilyId,
          rootWord: q.rootWord,
          coreMeaningVi: q.coreMeaningVi,
          sentenceTemplate: q.sentenceTemplate,
          completedSentence: q.completedSentence,
          translationVi: q.translationVi,
          explanationVi: q.explanationVi,
          grammarClueTag: q.grammarClueTag,
          expectedFormId: q.expectedFormId,
          expectedPos: q.expectedPos,
          selectedFormId: resolvedFormId,
          selectedPos: resolvedPos,
          isCorrect,
          hintUsed,
          responseTimeMs,
          options: q.options,
        });
      }

      const totalQuestions = snapshot.length;
      const scorePercentage =
        totalQuestions > 0
          ? Number(((correctCount / totalQuestions) * 100).toFixed(2))
          : 0;

      const updatedRows = await qr.query(
        `
        UPDATE pos_quiz_attempts
        SET status = 'submitted',
            correct_count = $1,
            score_percentage = $2,
            submitted_at = NOW()
        WHERE id = $3
        RETURNING submitted_at AS "submittedAt";
        `,
        [correctCount, scorePercentage, attemptId],
      );

      // Update daily Streak credit cleanly via StreakService without mutating SM-2 cards
      let streak: {
        currentStreak: number;
        longestStreak: number;
        streakQualified: boolean;
      } | null = null;
      if (this.streakService) {
        streak = await this.streakService.recordDailyProgressAndUpdateStreak(qr, {
          userId,
          studyDate: getTodayUtc7Date(),
          attemptType: 'mixed_quiz',
          passedLesson: false,
          wordsLearnedDelta: 0,
          wordsReviewedDelta: totalQuestions,
        });
      }

      await qr.commitTransaction();

      return {
        attemptId,
        status: 'submitted' as const,
        totalQuestions,
        correctCount,
        scorePercentage,
        sm2Modified: false,
        submittedAt:
          updatedRows[0]?.submittedAt instanceof Date
            ? updatedRows[0].submittedAt.toISOString()
            : String(updatedRows[0]?.submittedAt ?? new Date().toISOString()),
        streak,
        results,
      };
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }

  async getConfusionMatrix(userId: number): Promise<PosConfusionMatrixResult> {
    const [cellRows, clueRows] = await Promise.all([
      this.dataSource.query(
        `
        SELECT
          expected_pos::text AS "expectedPos",
          selected_pos::text AS "selectedPos",
          is_correct AS "isCorrect",
          COUNT(*)::int AS cnt
        FROM pos_quiz_attempt_answers
        WHERE user_id = $1
        GROUP BY expected_pos, selected_pos, is_correct;
        `,
        [userId],
      ),
      this.dataSource.query(
        `
        SELECT
          q.grammar_clue_tag AS "grammarClueTag",
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE a.is_correct = FALSE)::int AS "wrongCount"
        FROM pos_quiz_attempt_answers a
        INNER JOIN pos_cloze_questions q ON q.id = a.question_id
        WHERE a.user_id = $1 AND q.grammar_clue_tag IS NOT NULL
        GROUP BY q.grammar_clue_tag;
        `,
        [userId],
      ),
    ]);

    return buildConfusionMatrixResult(cellRows, clueRows);
  }

  async getInProgressAttempts(userId: number) {
    const rows = await this.dataSource.query(
      `
      SELECT
        a.id AS "attemptId",
        a.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        a.cefr_level::text AS "cefrLevel",
        a.target_pos::text AS "targetPos",
        a.mode,
        a.status,
        a.total_questions AS "totalQuestions",
        (
          SELECT COUNT(*)::int
          FROM pos_quiz_attempt_answers ans
          WHERE ans.attempt_id = a.id AND ans.user_id = a.user_id
        ) AS "answeredCount",
        a.started_at AS "startedAt"
      FROM pos_quiz_attempts a
      LEFT JOIN topics t ON t.id = a.topic_id
      WHERE a.user_id = $1 AND a.status = 'in_progress'
      ORDER BY a.started_at DESC, a.id DESC
      LIMIT 5;
      `,
      [userId],
    );

    return rows.map((r: Record<string, any>) => ({
      attemptId: Number(r.attemptId),
      topicId: r.topicId != null ? Number(r.topicId) : null,
      topicName: r.topicName ? String(r.topicName) : null,
      topicNameVi: r.topicNameVi ? String(r.topicNameVi) : null,
      cefrLevel: r.cefrLevel ? String(r.cefrLevel) : null,
      targetPos: r.targetPos ? String(r.targetPos) : null,
      mode: String(r.mode) as PosPracticeMode,
      status: 'in_progress' as const,
      totalQuestions: Number(r.totalQuestions),
      answeredCount: Number(r.answeredCount ?? 0),
      startedAt:
        r.startedAt instanceof Date ? r.startedAt.toISOString() : String(r.startedAt),
    }));
  }

  async getAttemptForResume(userId: number, attemptId: number) {
    const attemptRows = await this.dataSource.query(
      `
      SELECT
        id,
        mode,
        status,
        questions_snapshot AS "questionsSnapshot",
        total_questions AS "totalQuestions",
        started_at AS "startedAt"
      FROM pos_quiz_attempts
      WHERE id = $1 AND user_id = $2
      LIMIT 1;
      `,
      [attemptId, userId],
    );

    if (attemptRows.length === 0) {
      throw new NotFoundException({
        code: 'POS_ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy phiên luyện tập từ loại này.',
        details: null,
      });
    }

    const attempt = attemptRows[0];
    if (attempt.status !== 'in_progress') {
      throw new ConflictException({
        code: 'POS_ATTEMPT_ALREADY_SUBMITTED',
        message: 'Phiên luyện tập này đã hoàn tất trước đó.',
        details: null,
      });
    }

    const snapshot: PosQuestionSnapshot[] = Array.isArray(attempt.questionsSnapshot)
      ? attempt.questionsSnapshot
      : [];

    const answeredRows = await this.dataSource.query(
      `
      SELECT
        question_id AS "questionId",
        selected_form_id AS "selectedFormId",
        selected_pos::text AS "selectedPos",
        is_correct AS "isCorrect",
        hint_used AS "hintUsed",
        response_time_ms AS "responseTimeMs"
      FROM pos_quiz_attempt_answers
      WHERE attempt_id = $1 AND user_id = $2;
      `,
      [attemptId, userId],
    );

    const answeredByQId = new Map<number, Record<string, any>>();
    for (const row of Array.isArray(answeredRows) ? answeredRows : []) {
      answeredByQId.set(Number(row.questionId), row);
    }

    const checkedResults = [];
    let firstUnansweredIndex = -1;

    for (let i = 0; i < snapshot.length; i += 1) {
      const q = snapshot[i];
      const ans = answeredByQId.get(q.questionId);
      if (!ans) {
        if (firstUnansweredIndex === -1) firstUnansweredIndex = i;
        continue;
      }
      checkedResults.push({
        attemptId,
        questionId: q.questionId,
        questionCode: q.questionCode,
        wordFamilyId: q.wordFamilyId,
        rootWord: q.rootWord,
        coreMeaningVi: q.coreMeaningVi,
        sentenceTemplate: q.sentenceTemplate,
        completedSentence: q.completedSentence,
        translationVi: q.translationVi,
        explanationVi: q.explanationVi,
        grammarClueTag: q.grammarClueTag,
        expectedFormId: q.expectedFormId,
        expectedPos: q.expectedPos,
        selectedFormId: ans.selectedFormId != null ? Number(ans.selectedFormId) : null,
        selectedPos: (ans.selectedPos ?? null) as CorePartOfSpeech | null,
        isCorrect: Boolean(ans.isCorrect),
        hintUsed: Boolean(ans.hintUsed),
        responseTimeMs: Number(ans.responseTimeMs ?? 0),
        options: q.options.map((o) => ({
          ...o,
          displayText: formatOptionDisplayText(o.word, o.partOfSpeech, q.capitalizeOptions, false),
        })),
      });
    }

    const nextQuestionIndex =
      firstUnansweredIndex >= 0
        ? firstUnansweredIndex
        : Math.max(0, snapshot.length - 1);

    return {
      attemptId: Number(attempt.id),
      mode: String(attempt.mode) as PosPracticeMode,
      status: 'in_progress' as const,
      totalQuestions: snapshot.length,
      answeredCount: checkedResults.length,
      nextQuestionIndex,
      startedAt:
        attempt.startedAt instanceof Date
          ? attempt.startedAt.toISOString()
          : String(attempt.startedAt),
      questions: stripAnswersFromPosSnapshot(snapshot),
      checkedResults,
    };
  }

  async discardInProgressAttempt(userId: number, attemptId: number) {
    const rows = await this.dataSource.query(
      `
      DELETE FROM pos_quiz_attempts
      WHERE id = $1 AND user_id = $2 AND status = 'in_progress'
      RETURNING id;
      `,
      [attemptId, userId],
    );
    if (!rows || rows.length === 0) {
      throw new NotFoundException({
        code: 'POS_IN_PROGRESS_ATTEMPT_NOT_FOUND',
        message: 'Không tìm thấy phiên đang dở để hủy.',
        details: null,
      });
    }
    return { deleted: true, attemptId };
  }

  async getHistory(userId: number, limit = 20) {
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit || 20)));
    const rows = await this.dataSource.query(
      `
      SELECT
        a.id AS "attemptId",
        a.topic_id AS "topicId",
        t.name AS "topicName",
        t.name_vi AS "topicNameVi",
        a.cefr_level::text AS "cefrLevel",
        a.target_pos::text AS "targetPos",
        a.mode,
        a.status,
        a.total_questions AS "totalQuestions",
        (
          SELECT COUNT(*)::int
          FROM pos_quiz_attempt_answers ans
          WHERE ans.attempt_id = a.id AND ans.user_id = a.user_id
        ) AS "answeredCount",
        a.correct_count AS "correctCount",
        a.score_percentage::float AS "scorePercentage",
        a.started_at AS "startedAt",
        a.submitted_at AS "submittedAt"
      FROM pos_quiz_attempts a
      LEFT JOIN topics t ON t.id = a.topic_id
      WHERE a.user_id = $1
      ORDER BY a.started_at DESC, a.id DESC
      LIMIT $2;
      `,
      [userId, safeLimit],
    );

    return rows.map((r: Record<string, any>) => ({
      attemptId: Number(r.attemptId),
      topicId: r.topicId != null ? Number(r.topicId) : null,
      topicName: r.topicName ? String(r.topicName) : null,
      topicNameVi: r.topicNameVi ? String(r.topicNameVi) : null,
      cefrLevel: r.cefrLevel ? String(r.cefrLevel) : null,
      targetPos: r.targetPos ? String(r.targetPos) : null,
      mode: String(r.mode),
      status: String(r.status),
      totalQuestions: Number(r.totalQuestions),
      answeredCount: Number(r.answeredCount ?? 0),
      correctCount: Number(r.correctCount),
      scorePercentage: Number(r.scorePercentage),
      startedAt:
        r.startedAt instanceof Date ? r.startedAt.toISOString() : String(r.startedAt),
      submittedAt:
        r.submittedAt instanceof Date
          ? r.submittedAt.toISOString()
          : r.submittedAt
            ? String(r.submittedAt)
            : null,
    }));
  }
}
