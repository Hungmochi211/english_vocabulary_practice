import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { getAuthConfig } from '../../config/auth.config';
import {
  DistractorService,
  RequestedPracticeMode,
  VocabCandidate,
} from '../algorithm/distractor.service';
import { StratifiedSamplingService } from '../algorithm/stratified-sampling.service';
import { stripCorrectAnswerFromSnapshot } from '../review/review.service';
import { HistoryQueryDto, LessonsQueryDto } from './dto/learning.dto';

@Injectable()
export class LearningService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly distractorService: DistractorService,
    private readonly stratifiedSampling: StratifiedSamplingService,
  ) {}

  private isStrictUnlockEnabled(): boolean {
    return getAuthConfig().strictUnlockMode;
  }

  async isLessonUnlockedForUser(userId: number, lessonId: number): Promise<{
    lesson: { id: number; topicId: number; cefrLevel: string; orderIndex: number; wordCount: number; title: string };
    isUnlocked: boolean;
  }> {
    const rows = await this.dataSource.query(
      `
      SELECT id, topic_id AS "topicId", cefr_level AS "cefrLevel", order_index AS "orderIndex",
             word_count AS "wordCount", title
      FROM lessons
      WHERE id = $1;
      `,
      [lessonId],
    );
    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'LESSON_NOT_FOUND',
        message: 'Bài học không tồn tại',
        details: null,
      });
    }

    const lesson = rows[0];
    if (!this.isStrictUnlockEnabled() || lesson.orderIndex === 1) {
      return { lesson, isUnlocked: true };
    }

    const prevCompleted = await this.dataSource.query(
      `
      SELECT p.is_completed AS "isCompleted"
      FROM lessons prev
      INNER JOIN user_lesson_progress p
        ON p.lesson_id = prev.id AND p.user_id = $1
      WHERE prev.cefr_level = $2::cefr_level_enum
        AND prev.topic_id = $3
        AND prev.order_index = $4
      LIMIT 1;
      `,
      [userId, lesson.cefrLevel, lesson.topicId, lesson.orderIndex - 1],
    );

    const isUnlocked = prevCompleted.length > 0 && Boolean(prevCompleted[0].isCompleted);
    return { lesson, isUnlocked };
  }

  async getLessonsWithProgress(userId: number, query: LessonsQueryDto) {
    const conditions: string[] = [];
    const params: unknown[] = [userId];

    if (query.level) {
      params.push(query.level);
      conditions.push(`l.cefr_level = $${params.length}::cefr_level_enum`);
    }
    if (query.topicId !== undefined) {
      params.push(query.topicId);
      conditions.push(`l.topic_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const strict = this.isStrictUnlockEnabled();

    const rows = await this.dataSource.query(
      `
      SELECT
        l.id,
        l.topic_id AS "topicId",
        t.name_vi AS "topicNameVi",
        l.cefr_level AS "cefrLevel",
        l.title,
        l.order_index AS "orderIndex",
        l.word_count AS "wordCount",
        COALESCE(p.acquisition_completed, FALSE) AS "acquisitionCompleted",
        COALESCE(p.is_completed, FALSE) AS "isCompleted",
        COALESCE(p.best_score, 0.00)::float AS "bestScore",
        COALESCE(p.attempts_count, 0) AS "attemptsCount",
        COALESCE(CARDINALITY(p.opened_vocabulary_ids), 0)::int AS "openedCount"
      FROM lessons l
      INNER JOIN topics t ON t.id = l.topic_id
      LEFT JOIN user_lesson_progress p ON p.lesson_id = l.id AND p.user_id = $1
      ${whereClause}
      ORDER BY l.cefr_level ASC, l.topic_id ASC, l.order_index ASC;
      `,
      params,
    );

    // Xác định trạng thái mở khóa theo nhóm (cefrLevel, topicId)
    const completedSet = new Set<string>();
    for (const r of rows) {
      if (r.isCompleted) {
        completedSet.add(`${r.cefrLevel}:${r.topicId}:${r.orderIndex}`);
      }
    }

    return rows.map((r: Record<string, unknown>) => {
      const orderIndex = Number(r.orderIndex);
      const isUnlocked =
        !strict ||
        orderIndex === 1 ||
        completedSet.has(`${r.cefrLevel}:${r.topicId}:${orderIndex - 1}`);
      return {
        ...r,
        isUnlocked,
      };
    });
  }

  async openCard(userId: number, lessonId: number, vocabularyId: number) {
    const { lesson, isUnlocked } = await this.isLessonUnlockedForUser(userId, lessonId);
    if (!isUnlocked) {
      throw new ForbiddenException({
        code: 'LESSON_LOCKED',
        message: 'Bạn cần hoàn thành bài học liền trước với kết quả tối thiểu 80% để mở khóa bài này',
        details: null,
      });
    }

    // Xác thực từ vựng thuộc đúng lessonId trong lesson_vocabularies (CHK065)
    const linkRows = await this.dataSource.query(
      `SELECT id FROM lesson_vocabularies WHERE lesson_id = $1 AND vocabulary_id = $2;`,
      [lessonId, vocabularyId],
    );
    if (linkRows.length === 0) {
      throw new NotFoundException({
        code: 'CARD_NOT_IN_LESSON',
        message: 'Từ vựng không thuộc bài học này',
        details: null,
      });
    }

    // Đảm bảo có bản ghi progress và thêm nguyên tử vocabularyId nếu chưa có
    await this.dataSource.query(
      `
      INSERT INTO user_lesson_progress (user_id, lesson_id, opened_vocabulary_ids, acquisition_completed)
      VALUES ($1, $2, ARRAY[$3::int], ($4 <= 1))
      ON CONFLICT (user_id, lesson_id)
      DO UPDATE SET
        opened_vocabulary_ids = CASE
          WHEN $3 = ANY(user_lesson_progress.opened_vocabulary_ids)
            THEN user_lesson_progress.opened_vocabulary_ids
          ELSE array_append(user_lesson_progress.opened_vocabulary_ids, $3::int)
        END,
        acquisition_completed = (
          user_lesson_progress.acquisition_completed
          OR CARDINALITY(
            CASE
              WHEN $3 = ANY(user_lesson_progress.opened_vocabulary_ids)
                THEN user_lesson_progress.opened_vocabulary_ids
              ELSE array_append(user_lesson_progress.opened_vocabulary_ids, $3::int)
            END
          ) >= $4
        ),
        updated_at = NOW();
      `,
      [userId, lessonId, vocabularyId, lesson.wordCount],
    );

    const progressRows = await this.dataSource.query(
      `
      SELECT
        CARDINALITY(opened_vocabulary_ids)::int AS "openedCount",
        acquisition_completed AS "acquisitionCompleted"
      FROM user_lesson_progress
      WHERE user_id = $1 AND lesson_id = $2;
      `,
      [userId, lessonId],
    );

    return {
      lessonId,
      vocabularyId,
      openedCount: progressRows[0].openedCount,
      totalWords: lesson.wordCount,
      acquisitionCompleted: Boolean(progressRows[0].acquisitionCompleted),
    };
  }

  async startLessonPractice(
    userId: number,
    lessonId: number,
    practiceMode: RequestedPracticeMode = 'mixed',
  ) {
    const { lesson, isUnlocked } = await this.isLessonUnlockedForUser(userId, lessonId);
    if (!isUnlocked) {
      throw new ForbiddenException({
        code: 'LESSON_LOCKED',
        message: 'Bạn cần hoàn thành bài học liền trước với kết quả tối thiểu 80% để mở khóa bài này',
        details: null,
      });
    }

    const progressRows = await this.dataSource.query(
      `
      SELECT acquisition_completed AS "acquisitionCompleted"
      FROM user_lesson_progress
      WHERE user_id = $1 AND lesson_id = $2;
      `,
      [userId, lessonId],
    );

    if (progressRows.length === 0 || !progressRows[0].acquisitionCompleted) {
      throw new ForbiddenException({
        code: 'ACQUISITION_REQUIRED',
        message: 'Bạn phải mở hết tất cả thẻ từ trong Bước 1 (Học nạp) trước khi làm bài tập',
        details: null,
      });
    }

    const vocabs: VocabCandidate[] = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.topic_id AS "topicId",
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.phonetic,
        v.audio_url AS "audioUrl"
      FROM lesson_vocabularies lv
      INNER JOIN vocabularies v ON v.id = lv.vocabulary_id
      WHERE lv.lesson_id = $1
      ORDER BY lv.order_in_lesson ASC;
      `,
      [lessonId],
    );

    const snapshot = await this.distractorService.buildQuestionsSnapshot(vocabs, practiceMode);

    const inserted = await this.dataSource.query(
      `
      INSERT INTO quiz_attempts (user_id, lesson_id, attempt_type, status, questions_snapshot, total_questions)
      VALUES ($1, $2, 'lesson_practice', 'in_progress', $3::jsonb, $4)
      RETURNING id;
      `,
      [userId, lesson.id, JSON.stringify(snapshot), snapshot.length],
    );

    return {
      attemptId: inserted[0].id,
      attemptType: 'lesson_practice',
      lessonId: lesson.id,
      totalQuestions: snapshot.length,
      questions: stripCorrectAnswerFromSnapshot(snapshot),
    };
  }

  async switchAttemptPracticeMode(
    userId: number,
    attemptId: number,
    practiceMode: RequestedPracticeMode,
    lockedVocabularyIds: number[] = [],
  ) {
    const rows = await this.dataSource.query(
      `
      SELECT id, user_id, lesson_id, attempt_type, status, questions_snapshot
      FROM quiz_attempts
      WHERE id = $1
      LIMIT 1;
      `,
      [attemptId],
    );

    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'ATTEMPT_NOT_FOUND',
        message: 'Phiên làm bài không tồn tại',
        details: null,
      });
    }

    const attempt = rows[0];
    if (Number(attempt.user_id) !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền chỉnh sửa phiên làm bài này',
        details: null,
      });
    }

    if (attempt.status !== 'in_progress') {
      throw new BadRequestException({
        code: 'ATTEMPT_ALREADY_SUBMITTED',
        message: 'Phiên làm bài đã hoàn tất, không thể đổi chế độ',
        details: null,
      });
    }

    const existingSnapshot: Array<{
      vocabularyId: number;
      word: string;
      phonetic?: string;
      partOfSpeech: string;
      cefrLevel: string;
      topicId: number;
      vietnameseMeaning: string;
      exampleEn: string;
      audioUrl: string | null;
      practiceMode: string;
      prompt: string;
      clozeExampleEn?: string;
      options: string[] | null;
      correctAnswer: string;
    }> = Array.isArray(attempt.questions_snapshot) ? attempt.questions_snapshot : [];

    const lockedSet = new Set(lockedVocabularyIds.map((id) => Number(id)));
    const unlockedItems = existingSnapshot.filter(
      (q) => !lockedSet.has(Number(q.vocabularyId)),
    );

    const candidates: VocabCandidate[] = unlockedItems.map((q) => ({
      id: Number(q.vocabularyId),
      word: q.word,
      cefrLevel: q.cefrLevel,
      partOfSpeech: q.partOfSpeech,
      topicId: Number(q.topicId),
      vietnameseMeaning: q.vietnameseMeaning,
      exampleEn: q.exampleEn || '',
      phonetic: q.phonetic || '',
      audioUrl: q.audioUrl ?? null,
    }));

    const rebuiltUnlocked = await this.distractorService.buildQuestionsSnapshot(
      candidates,
      practiceMode,
    );
    const rebuiltByVocabId = new Map(
      rebuiltUnlocked.map((q) => [Number(q.vocabularyId), q]),
    );

    const mergedSnapshot = existingSnapshot.map((q) => {
      if (lockedSet.has(Number(q.vocabularyId))) return q;
      return rebuiltByVocabId.get(Number(q.vocabularyId)) ?? q;
    });

    await this.dataSource.query(
      `
      UPDATE quiz_attempts
      SET questions_snapshot = $1::jsonb
      WHERE id = $2;
      `,
      [JSON.stringify(mergedSnapshot), attemptId],
    );

    return {
      attemptId: Number(attempt.id),
      attemptType: attempt.attempt_type,
      lessonId: attempt.lesson_id ? Number(attempt.lesson_id) : undefined,
      totalQuestions: mergedSnapshot.length,
      questions: stripCorrectAnswerFromSnapshot(mergedSnapshot as any),
    };
  }

  async startMixedQuiz(
    userId: number,
    totalQuestions = 20,
    practiceMode: RequestedPracticeMode = 'mixed',
  ) {
    // Lấy toàn bộ từ vựng người học đã từng học (có trong user_sm2_reviews hoặc bài đã mở)
    const studiedVocabs: VocabCandidate[] = await this.dataSource.query(
      `
      SELECT DISTINCT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.topic_id AS "topicId",
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.phonetic,
        v.audio_url AS "audioUrl"
      FROM user_sm2_reviews r
      INNER JOIN vocabularies v ON v.id = r.vocabulary_id
      WHERE r.user_id = $1;
      `,
      [userId],
    );

    if (studiedVocabs.length === 0) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_STUDIED_WORDS',
        message: 'Bạn chưa có từ vựng đã học nào để tạo bài kiểm tra tổng hợp',
        details: null,
      });
    }

    const buckets = new Map<number, VocabCandidate[]>();
    for (const v of studiedVocabs) {
      if (!buckets.has(v.topicId)) buckets.set(v.topicId, []);
      buckets.get(v.topicId)!.push(v);
    }

    const sampled = this.stratifiedSampling.sample(
      buckets,
      Math.min(totalQuestions, studiedVocabs.length),
    );
    const snapshot = await this.distractorService.buildQuestionsSnapshot(sampled, practiceMode);

    const inserted = await this.dataSource.query(
      `
      INSERT INTO quiz_attempts (user_id, lesson_id, attempt_type, status, questions_snapshot, total_questions)
      VALUES ($1, NULL, 'mixed_quiz', 'in_progress', $2::jsonb, $3)
      RETURNING id;
      `,
      [userId, JSON.stringify(snapshot), snapshot.length],
    );

    return {
      attemptId: inserted[0].id,
      attemptType: 'mixed_quiz',
      totalQuestions: snapshot.length,
      questions: stripCorrectAnswerFromSnapshot(snapshot),
    };
  }

  async getHistoryPaginated(userId: number, query: HistoryQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const offset = (page - 1) * limit;

    const [attemptRows, totalRows] = await Promise.all([
      this.dataSource.query(
        `
        SELECT
          a.id,
          a.lesson_id AS "lessonId",
          l.title AS "lessonTitle",
          a.attempt_type AS "attemptType",
          a.total_questions AS "totalQuestions",
          a.total_score::float AS "totalScore",
          a.score_percentage::float AS "scorePercentage",
          a.started_at AS "startedAt",
          a.submitted_at AS "submittedAt"
        FROM quiz_attempts a
        LEFT JOIN lessons l ON l.id = a.lesson_id
        WHERE a.user_id = $1 AND a.status = 'submitted'
        ORDER BY a.submitted_at DESC NULLS LAST, a.id DESC
        LIMIT $2 OFFSET $3;
        `,
        [userId, limit, offset],
      ),
      this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM quiz_attempts WHERE user_id = $1 AND status = 'submitted';`,
        [userId],
      ),
    ]);

    const total = totalRows[0]?.total ?? 0;
    const attemptIds: number[] = attemptRows.map((r: Record<string, unknown>) => Number(r.id));

    const wordsByAttempt = new Map<
      number,
      Array<{
        vocabularyId: number;
        word: string;
        phonetic: string;
        meaning: string;
        userAnswer: string | null;
        gradingStatus: string;
        ok: boolean;
      }>
    >();

    if (attemptIds.length > 0) {
      const answerRows = await this.dataSource.query(
        `
        SELECT
          qa.attempt_id AS "attemptId",
          qa.vocabulary_id AS "vocabularyId",
          v.word,
          v.phonetic,
          v.vietnamese_meaning AS "meaning",
          qa.user_answer AS "userAnswer",
          qa.grading_status AS "gradingStatus"
        FROM quiz_attempt_answers qa
        INNER JOIN vocabularies v ON v.id = qa.vocabulary_id
        WHERE qa.attempt_id = ANY($1::int[])
        ORDER BY qa.id ASC;
        `,
        [attemptIds],
      );

      for (const ans of answerRows) {
        const aid = Number(ans.attemptId);
        if (!wordsByAttempt.has(aid)) {
          wordsByAttempt.set(aid, []);
        }
        wordsByAttempt.get(aid)!.push({
          vocabularyId: Number(ans.vocabularyId),
          word: String(ans.word),
          phonetic: String(ans.phonetic ?? ''),
          meaning: String(ans.meaning ?? ''),
          userAnswer: typeof ans.userAnswer === 'string' ? ans.userAnswer : null,
          gradingStatus: String(ans.gradingStatus),
          ok: ans.gradingStatus === 'exact',
        });
      }
    }

    const items = attemptRows.map((r: Record<string, unknown>) => {
      const attemptId = Number(r.id);
      const attemptType = String(r.attemptType);
      const words = wordsByAttempt.get(attemptId) ?? [];
      const startedMs = r.startedAt ? new Date(String(r.startedAt)).getTime() : Date.now();
      const submittedMs = r.submittedAt ? new Date(String(r.submittedAt)).getTime() : startedMs;
      const elapsedSec = Math.max(1, Math.round((submittedMs - startedMs) / 1000));
      const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
      const ss = String(elapsedSec % 60).padStart(2, '0');

      const type =
        attemptType === 'sm2_review'
          ? 'srs'
          : attemptType === 'mixed_quiz'
            ? 'quiz'
            : 'typing';

      const title =
        attemptType === 'sm2_review'
          ? 'Phiên ôn tập SM-2 chính thức'
          : attemptType === 'mixed_quiz'
            ? 'Bài kiểm tra tổng hợp (Mixed Quiz)'
            : `Thực hành Bước 2 — ${r.lessonTitle ? String(r.lessonTitle) : `Bài #${r.lessonId ?? ''}`}`;

      return {
        id: `attempt-${attemptId}`,
        attemptId,
        type,
        title,
        correct: words.filter((w) => w.ok).length,
        total: Number(r.totalQuestions ?? words.length),
        accuracy: Math.round(Number(r.scorePercentage ?? 0)),
        xp: Math.max(0, Math.round(Number(r.totalScore ?? 0) * 10)),
        duration: `${mm}:${ss}`,
        createdAt: new Date(String(r.submittedAt ?? r.startedAt ?? new Date().toISOString())).toISOString(),
        words,
      };
    });

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }
}
