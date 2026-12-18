import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { getTodayUtc7Date } from "../../../common/utils/timezone.util";
import { fisherYatesShuffle } from "../../algorithm/fisher-yates.util";
import {
  AI_PROVIDER_PORT,
  AiProviderPort,
} from "../providers/ai-provider.interface";
import {
  PhoneticCandidateGroup,
  PhoneticLookupService,
} from "./phonetic-lookup.service";

export type LookupVocabularyMode = "exact" | "semantic" | "phonetic_vi";

export interface LookupVocabularyArgs {
  query: string;
  mode?: LookupVocabularyMode;
  level?: "A1" | "A2" | "B1" | "B2";
  limit?: number;
}

export interface ToolVocabItem {
  vocabularyId: number | null;
  word: string;
  cefrLevel: "A1" | "A2" | "B1" | "B2" | null;
  partOfSpeech: string;
  senseNumber?: number;
  phonetic: string;
  vietnameseMeaning: string;
  exampleEn: string | null;
  exampleVi: string | null;
  topicId?: number | null;
  topicName?: string | null;
  audioUrl: string | null;
}

export interface LookupVocabularyToolResult {
  query: string;
  mode: LookupVocabularyMode;
  inOxford3000: boolean;
  usedVectorRag: boolean;
  items: ToolVocabItem[];
  phoneticGroups?: PhoneticCandidateGroup[];
  note: string | null;
}

export interface UserStudyStatusToolResult {
  userId: number;
  fullName: string;
  targetLevel: "A1" | "A2" | "B1" | "B2";
  todayUtc7: string;
  currentStreak: number;
  longestStreak: number;
  completedToday: boolean;
  wordsLearnedToday: number;
  wordsReviewedToday: number;
  dueReviewsCount: number;
  totalTrackedWords: number;
  leitnerBoxes: {
    box1: number;
    box2: number;
    box3: number;
    box4: number;
    box5: number;
  };
  completedLessonsCount: number;
  totalLessonsCount: number;
  suggestedAction: string;
}

export interface GenerateQuickQuizArgs {
  count?: number;
  level?: "A1" | "A2" | "B1" | "B2";
  topic?: string;
  partOfSpeech?: string;
  words?: string[];
}

export interface QuickQuizOption {
  label: "A" | "B" | "C" | "D";
  text: string;
}

export interface QuickQuizQuestion {
  index: number;
  vocabularyId: number;
  word: string;
  partOfSpeech: string;
  cefrLevel: string;
  phonetic: string;
  prompt: string;
  options: QuickQuizOption[];
  correctOption: "A" | "B" | "C" | "D";
  correctMeaning: string;
  exampleEn: string;
  exampleVi: string;
}

export interface GenerateQuickQuizToolResult {
  practiceOnly: true;
  requestedCount: number;
  actualCount: number;
  cappedFromRequested: boolean;
  filters: {
    level: string | null;
    topic: string | null;
    partOfSpeech: string | null;
  };
  notice: string | null;
  questions: QuickQuizQuestion[];
}

const OPTION_LABELS: Array<"A" | "B" | "C" | "D"> = ["A", "B", "C", "D"];

function stripVietnameseAccents(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (m) => `\\${m}`);
}

@Injectable()
export class AiToolsService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly phoneticLookupService: PhoneticLookupService,
  ) {}

  // TOOL 1: lookup_vocabulary (read-only: exact | semantic pgvector | phonetic_vi)

  async lookupVocabulary(
    userId: number,
    args: LookupVocabularyArgs,
  ): Promise<LookupVocabularyToolResult> {
    const rawQuery = (args.query ?? "").trim();
    const mode: LookupVocabularyMode = args.mode ?? "exact";
    const limit = Math.min(10, Math.max(1, args.limit ?? 8));

    if (!rawQuery) {
      return {
        query: "",
        mode,
        inOxford3000: false,
        usedVectorRag: false,
        items: [],
        note: "Vui lòng cung cấp từ hoặc mô tả cần tra cứu.",
      };
    }

    // Mode 3: Vietnamese phonetic lookup (delegated with skipRateLimit: true to prevent double quota deduction)
    if (mode === "phonetic_vi") {
      const phoneticRes = await this.phoneticLookupService.lookup(
        userId,
        rawQuery,
        {
          skipRateLimit: true,
        },
      );

      const flattened: ToolVocabItem[] = [];
      for (const group of phoneticRes.results) {
        for (const entry of group.entries) {
          flattened.push({
            vocabularyId: entry.vocabularyId,
            word: group.word,
            cefrLevel: entry.cefrLevel,
            partOfSpeech: entry.partOfSpeech,
            phonetic: entry.phonetic,
            vietnameseMeaning: entry.vietnameseMeaning,
            exampleEn: entry.dbExample?.en ?? entry.aiExamples[0]?.en ?? null,
            exampleVi: entry.dbExample?.vi ?? entry.aiExamples[0]?.vi ?? null,
            audioUrl: entry.audioUrl,
          });
        }
      }

      const hasOxford = phoneticRes.results.some((g) => g.inOxford3000);
      return {
        query: rawQuery,
        mode: "phonetic_vi",
        inOxford3000: hasOxford,
        usedVectorRag: false,
        items: flattened,
        phoneticGroups: phoneticRes.results,
        note:
          phoneticRes.results.length === 0
            ? "Không tìm thấy từ tiếng Anh tương ứng với âm đọc vừa nhập."
            : null,
      };
    }

    // Mode 1: Exact English word match (preserves all multi-POS records)
    if (mode === "exact") {
      const exactItems = await this.queryExactVocabularies(
        rawQuery,
        args.level,
        limit,
      );
      if (exactItems.length > 0) {
        return {
          query: rawQuery,
          mode: "exact",
          inOxford3000: true,
          usedVectorRag: false,
          items: exactItems,
          note: null,
        };
      }

      // If exact miss, try semantic/text fallback once before reporting out-of-Oxford
      const fallback = await this.querySemanticOrTextVocabularies(
        rawQuery,
        args.level,
        limit,
      );
      if (fallback.items.length > 0) {
        return {
          query: rawQuery,
          mode: "exact",
          inOxford3000: true,
          usedVectorRag: fallback.usedVectorRag,
          items: fallback.items,
          note: null,
        };
      }

      return {
        query: rawQuery,
        mode: "exact",
        inOxford3000: false,
        usedVectorRag: false,
        items: [],
        note: `Từ "${rawQuery}" nằm ngoài bộ từ vựng chuẩn Oxford 3000 của khóa học.`,
      };
    }

    // Mode 2: Semantic search (pgvector HNSW read-only RAG with graceful text fallback)
    const semantic = await this.querySemanticOrTextVocabularies(
      rawQuery,
      args.level,
      limit,
    );
    return {
      query: rawQuery,
      mode: "semantic",
      inOxford3000: semantic.items.length > 0,
      usedVectorRag: semantic.usedVectorRag,
      items: semantic.items,
      note:
        semantic.items.length === 0
          ? `Không tìm thấy từ phù hợp trong bộ từ vựng chuẩn Oxford 3000 cho "${rawQuery}".`
          : null,
    };
  }

  private async queryExactVocabularies(
    rawQuery: string,
    level?: "A1" | "A2" | "B1" | "B2",
    limit = 8,
  ): Promise<ToolVocabItem[]> {
    const normalized = rawQuery.trim().toLowerCase();
    const params: unknown[] = [normalized];
    let levelClause = "";
    if (level) {
      params.push(level);
      levelClause = `AND v.cefr_level = $${params.length}`;
    }
    params.push(limit);

    const rows = await this.dataSource.query(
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
        v.topic_id AS "topicId",
        t.name AS "topicName",
        v.audio_url AS "audioUrl"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      WHERE LOWER(v.word) = $1 ${levelClause}
      ORDER BY v.cefr_level ASC, v.part_of_speech ASC, v.sense_number ASC
      LIMIT $${params.length};
      `,
      params,
    );

    return rows.map((r: Record<string, any>) => ({
      vocabularyId: r.id,
      word: r.word,
      cefrLevel: r.cefrLevel,
      partOfSpeech: r.partOfSpeech,
      senseNumber: r.senseNumber,
      phonetic: r.phonetic,
      vietnameseMeaning: r.vietnameseMeaning,
      exampleEn: r.exampleEn ?? null,
      exampleVi: r.exampleVi ?? null,
      topicId: r.topicId ?? null,
      topicName: r.topicName ?? null,
      audioUrl: r.audioUrl ?? null,
    }));
  }

  private async querySemanticOrTextVocabularies(
    rawQuery: string,
    level?: "A1" | "A2" | "B1" | "B2",
    limit = 6,
  ): Promise<{ items: ToolVocabItem[]; usedVectorRag: boolean }> {
    // Check whether vocabulary_embeddings has vectors loaded
    let embeddingCount = 0;
    try {
      const countRows = await this.dataSource.query(
        `SELECT COUNT(*)::int AS count FROM vocabulary_embeddings;`,
      );
      embeddingCount = Number(countRows[0]?.count ?? 0);
    } catch {
      embeddingCount = 0;
    }

    if (embeddingCount > 0) {
      try {
        const vector = await this.aiProvider.embedText(rawQuery);
        const vectorLiteral = `[${vector.join(",")}]`;
        const params: unknown[] = [vectorLiteral];
        let levelClause = "";
        if (level) {
          params.push(level);
          levelClause = `WHERE v.cefr_level = $${params.length}`;
        }
        params.push(limit);

        const rows = await this.dataSource.query(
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
            v.topic_id AS "topicId",
            t.name AS "topicName",
            v.audio_url AS "audioUrl"
          FROM vocabulary_embeddings ve
          INNER JOIN vocabularies v ON v.id = ve.vocabulary_id
          LEFT JOIN topics t ON t.id = v.topic_id
          ${levelClause}
          ORDER BY ve.embedding <=> $1::vector ASC
          LIMIT $${params.length};
          `,
          params,
        );

        if (rows.length > 0) {
          return {
            usedVectorRag: true,
            items: rows.map((r: Record<string, any>) => ({
              vocabularyId: r.id,
              word: r.word,
              cefrLevel: r.cefrLevel,
              partOfSpeech: r.partOfSpeech,
              senseNumber: r.senseNumber,
              phonetic: r.phonetic,
              vietnameseMeaning: r.vietnameseMeaning,
              exampleEn: r.exampleEn ?? null,
              exampleVi: r.exampleVi ?? null,
              topicId: r.topicId ?? null,
              topicName: r.topicName ?? null,
              audioUrl: r.audioUrl ?? null,
            })),
          };
        }
      } catch {
        // Graceful fallback to PostgreSQL text/unaccent search below
      }
    }

    // Fallback: unaccent Vietnamese meaning + word prefix/trgm search (0 AI tokens)
    const normalized = stripVietnameseAccents(rawQuery.trim().toLowerCase());
    const tokens = normalized
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .slice(0, 4);
    const pattern = `%${escapeLike(normalized)}%`;
    const primaryTokenPattern =
      tokens.length > 0 ? `%${escapeLike(tokens[0])}%` : pattern;

    const params: unknown[] = [pattern, primaryTokenPattern, normalized];
    let levelClause = "";
    if (level) {
      params.push(level);
      levelClause = `AND v.cefr_level = $${params.length}`;
    }
    params.push(limit);

    const rows = await this.dataSource.query(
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
        v.topic_id AS "topicId",
        t.name AS "topicName",
        v.audio_url AS "audioUrl"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      WHERE (
        immutable_unaccent(LOWER(v.vietnamese_meaning)) LIKE $1 ESCAPE '\\'
        OR LOWER(v.word) LIKE $2 ESCAPE '\\'
        OR similarity(immutable_unaccent(LOWER(v.vietnamese_meaning)), $3) >= 0.28
      )
      ${levelClause}
      ORDER BY
        CASE WHEN immutable_unaccent(LOWER(v.vietnamese_meaning)) LIKE $1 ESCAPE '\\' THEN 0 ELSE 1 END ASC,
        similarity(immutable_unaccent(LOWER(v.vietnamese_meaning)), $3) DESC,
        v.cefr_level ASC,
        v.word ASC
      LIMIT $${params.length};
      `,
      params,
    );

    return {
      usedVectorRag: false,
      items: rows.map((r: Record<string, any>) => ({
        vocabularyId: r.id,
        word: r.word,
        cefrLevel: r.cefrLevel,
        partOfSpeech: r.partOfSpeech,
        senseNumber: r.senseNumber,
        phonetic: r.phonetic,
        vietnameseMeaning: r.vietnameseMeaning,
        exampleEn: r.exampleEn ?? null,
        exampleVi: r.exampleVi ?? null,
        topicId: r.topicId ?? null,
        topicName: r.topicName ?? null,
        audioUrl: r.audioUrl ?? null,
      })),
    };
  }

  // TOOL 2: get_user_study_status (strictly bound to JWT currentUserId, read-only)

  async getUserStudyStatus(
    currentUserId: number,
    now: Date = new Date(),
  ): Promise<UserStudyStatusToolResult> {
    const todayUtc7 = getTodayUtc7Date(now);

    const userRows = await this.dataSource.query(
      `SELECT id, full_name AS "fullName", target_level AS "targetLevel" FROM users WHERE id = $1 LIMIT 1;`,
      [currentUserId],
    );
    const user = userRows[0] ?? {
      id: currentUserId,
      fullName: "Học viên",
      targetLevel: "B1" as const,
    };

    const streakRows = await this.dataSource.query(
      `SELECT current_streak AS "currentStreak", longest_streak AS "longestStreak", last_study_date AS "lastStudyDate" FROM user_streaks WHERE user_id = $1 LIMIT 1;`,
      [currentUserId],
    );
    const streak = streakRows[0] ?? {
      currentStreak: 0,
      longestStreak: 0,
      lastStudyDate: null,
    };

    const dailyRows = await this.dataSource.query(
      `SELECT streak_qualified AS "streakQualified", words_learned AS "wordsLearned", words_reviewed AS "wordsReviewed" FROM daily_study_logs WHERE user_id = $1 AND study_date = $2 LIMIT 1;`,
      [currentUserId, todayUtc7],
    );
    const daily = dailyRows[0] ?? {
      streakQualified: false,
      wordsLearned: 0,
      wordsReviewed: 0,
    };

    const sm2Rows = await this.dataSource.query(
      `
      SELECT
        COUNT(*) FILTER (WHERE next_review_date <= $2)::int AS "dueCount",
        COUNT(*)::int AS "totalTrackedWords",
        COUNT(*) FILTER (WHERE leitner_box = 1)::int AS "box1",
        COUNT(*) FILTER (WHERE leitner_box = 2)::int AS "box2",
        COUNT(*) FILTER (WHERE leitner_box = 3)::int AS "box3",
        COUNT(*) FILTER (WHERE leitner_box = 4)::int AS "box4",
        COUNT(*) FILTER (WHERE leitner_box = 5)::int AS "box5"
      FROM user_sm2_reviews
      WHERE user_id = $1;
      `,
      [currentUserId, todayUtc7],
    );
    const sm2 = sm2Rows[0] ?? {
      dueCount: 0,
      totalTrackedWords: 0,
      box1: 0,
      box2: 0,
      box3: 0,
      box4: 0,
      box5: 0,
    };

    const lessonRows = await this.dataSource.query(
      `
      SELECT
        COUNT(*) FILTER (WHERE ulp.is_completed = TRUE)::int AS "completedLessons",
        (SELECT COUNT(*)::int FROM lessons) AS "totalLessons"
      FROM user_lesson_progress ulp
      WHERE ulp.user_id = $1;
      `,
      [currentUserId],
    );
    const lessons = lessonRows[0] ?? {
      completedLessons: 0,
      totalLessons: 0,
    };

    const dueReviewsCount = Number(sm2.dueCount ?? 0);
    const currentStreak = Number(streak.currentStreak ?? 0);
    const longestStreak = Number(streak.longestStreak ?? 0);
    const completedToday = Boolean(daily.streakQualified);
    const completedLessonsCount = Number(lessons.completedLessons ?? 0);
    const targetLevel = (user.targetLevel ?? "B1") as "A1" | "A2" | "B1" | "B2";

    let suggestedAction: string;
    if (dueReviewsCount > 0 && !completedToday) {
      suggestedAction =
        dueReviewsCount >= 10
          ? `Bạn còn ${dueReviewsCount} từ đến hạn ôn tập hôm nay. Hãy hoàn thành tối thiểu 10 từ ôn tập để giữ chuỗi ${currentStreak} ngày học nhé!`
          : `Bạn còn ${dueReviewsCount} từ đến hạn ôn tập hôm nay. Hãy ôn hết ${dueReviewsCount} từ này và học thêm bài mới để duy trì chuỗi ${currentStreak} ngày học.`;
    } else if (dueReviewsCount === 0 && completedLessonsCount === 0) {
      suggestedAction = `Bạn chưa bắt đầu bài học nào. Hãy mở Bài học 1 ở cấp độ mục tiêu ${targetLevel} để nạp 15–18 từ đầu tiên nhé!`;
    } else if (dueReviewsCount > 0) {
      suggestedAction = `Bạn đã giữ được chuỗi hôm nay rồi! Nếu còn thời gian, hãy ôn nốt ${dueReviewsCount} từ đến hạn ở Trung tâm Ôn tập.`;
    } else {
      suggestedAction = `Tuyệt vời, hôm nay không còn từ tồn đọng! Hãy tiếp tục bài học kế tiếp ở cấp độ ${targetLevel}.`;
    }

    return {
      userId: currentUserId,
      fullName: user.fullName ?? "Học viên",
      targetLevel,
      todayUtc7,
      currentStreak,
      longestStreak,
      completedToday,
      wordsLearnedToday: Number(daily.wordsLearned ?? 0),
      wordsReviewedToday: Number(daily.wordsReviewed ?? 0),
      dueReviewsCount,
      totalTrackedWords: Number(sm2.totalTrackedWords ?? 0),
      leitnerBoxes: {
        box1: Number(sm2.box1 ?? 0),
        box2: Number(sm2.box2 ?? 0),
        box3: Number(sm2.box3 ?? 0),
        box4: Number(sm2.box4 ?? 0),
        box5: Number(sm2.box5 ?? 0),
      },
      completedLessonsCount,
      totalLessonsCount: Number(lessons.totalLessons ?? 0),
      suggestedAction,
    };
  }

  // TOOL 3: generate_quick_quiz (read-only practiceOnly=true, max 10, Fisher-Yates)

  async generateQuickQuiz(
    args: GenerateQuickQuizArgs = {},
  ): Promise<GenerateQuickQuizToolResult> {
    const requestedRaw =
      typeof args.count === "number" && Number.isFinite(args.count)
        ? Math.floor(args.count)
        : 5;
    const clampedCount = Math.min(10, Math.max(1, requestedRaw));
    const cappedFromRequested = requestedRaw > 10;

    const filterClauses: string[] = [];
    const params: unknown[] = [];

    if (args.level) {
      params.push(args.level);
      filterClauses.push(`v.cefr_level = $${params.length}`);
    }

    if (args.partOfSpeech && args.partOfSpeech.trim()) {
      const cleanPos = args.partOfSpeech
        .trim()
        .toLowerCase()
        .replace(/\./g, "");
      params.push(cleanPos);
      filterClauses.push(
        `REPLACE(LOWER(v.part_of_speech), '.', '') = $${params.length}`,
      );
    }

    if (args.topic && args.topic.trim()) {
      const cleanTopic = `%${escapeLike(stripVietnameseAccents(args.topic.trim().toLowerCase()))}%`;
      params.push(cleanTopic);
      filterClauses.push(
        `(LOWER(t.name) LIKE $${params.length} ESCAPE '\\' OR LOWER(t.code) LIKE $${params.length} ESCAPE '\\' OR immutable_unaccent(LOWER(t.name_vi)) LIKE $${params.length} ESCAPE '\\')`,
      );
    }

    if (Array.isArray(args.words) && args.words.length > 0) {
      const cleanedWords = args.words
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 20);
      if (cleanedWords.length > 0) {
        params.push(cleanedWords);
        filterClauses.push(`LOWER(v.word) = ANY($${params.length}::text[])`);
      }
    }

    const whereSql = filterClauses.length
      ? `WHERE ${filterClauses.join(" AND ")}`
      : "";
    const candidateRows = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.topic_id AS "topicId",
        t.name AS "topicName"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      ${whereSql}
      LIMIT 120;
      `,
      params,
    );

    const shuffledTargets = fisherYatesShuffle(
      candidateRows as Array<Record<string, any>>,
    ).slice(0, clampedCount);

    if (shuffledTargets.length === 0) {
      return {
        practiceOnly: true,
        requestedCount: requestedRaw,
        actualCount: 0,
        cappedFromRequested,
        filters: {
          level: args.level ?? null,
          topic: args.topic ?? null,
          partOfSpeech: args.partOfSpeech ?? null,
        },
        notice:
          "Không tìm thấy từ vựng phù hợp với bộ lọc yêu cầu trong kho Oxford 3000.",
        questions: [],
      };
    }

    // Fetch distractor pool (same POS & topic preferred, with broader fallback)
    const targetTopicIds = Array.from(
      new Set(shuffledTargets.map((t) => t.topicId).filter((id) => id != null)),
    );
    const distractorPoolRows = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.part_of_speech AS "partOfSpeech",
        v.topic_id AS "topicId",
        v.vietnamese_meaning AS "vietnameseMeaning"
      FROM vocabularies v
      WHERE v.topic_id = ANY($1::int[]) OR v.id > 0
      LIMIT 200;
      `,
      [targetTopicIds.length > 0 ? targetTopicIds : [1]],
    );

    const questions: QuickQuizQuestion[] = shuffledTargets.map(
      (target, idx) => {
        const targetMeaning = String(target.vietnameseMeaning).trim();
        const targetPos = String(target.partOfSpeech).trim().toLowerCase();

        const samePosAndTopic = (
          distractorPoolRows as Array<Record<string, any>>
        ).filter(
          (row) =>
            row.id !== target.id &&
            String(row.vietnameseMeaning).trim().toLowerCase() !==
              targetMeaning.toLowerCase() &&
            String(row.partOfSpeech).trim().toLowerCase() === targetPos &&
            row.topicId === target.topicId,
        );

        const samePosOnly = (
          distractorPoolRows as Array<Record<string, any>>
        ).filter(
          (row) =>
            row.id !== target.id &&
            String(row.vietnameseMeaning).trim().toLowerCase() !==
              targetMeaning.toLowerCase() &&
            String(row.partOfSpeech).trim().toLowerCase() === targetPos,
        );

        const anyOther = (
          distractorPoolRows as Array<Record<string, any>>
        ).filter(
          (row) =>
            row.id !== target.id &&
            String(row.vietnameseMeaning).trim().toLowerCase() !==
              targetMeaning.toLowerCase(),
        );

        const pickedDistractors: string[] = [];
        const seenMeanings = new Set<string>([targetMeaning.toLowerCase()]);

        for (const bucket of [samePosAndTopic, samePosOnly, anyOther]) {
          for (const row of fisherYatesShuffle(bucket)) {
            const meaning = String(row.vietnameseMeaning).trim();
            const key = meaning.toLowerCase();
            if (seenMeanings.has(key)) continue;
            seenMeanings.add(key);
            pickedDistractors.push(meaning);
            if (pickedDistractors.length === 3) break;
          }
          if (pickedDistractors.length === 3) break;
        }

        const rawOptions = fisherYatesShuffle([
          targetMeaning,
          ...pickedDistractors,
        ]);
        const options: QuickQuizOption[] = rawOptions.map((text, optIdx) => ({
          label: OPTION_LABELS[optIdx],
          text,
        }));
        const correctOption =
          options.find((o) => o.text === targetMeaning)?.label ?? "A";

        return {
          index: idx + 1,
          vocabularyId: Number(target.id),
          word: String(target.word),
          partOfSpeech: String(target.partOfSpeech),
          cefrLevel: String(target.cefrLevel),
          phonetic: String(target.phonetic ?? ""),
          prompt: `Nghĩa tiếng Việt đúng của từ "${target.word}" (${target.partOfSpeech}, ${target.cefrLevel}) là gì?`,
          options,
          correctOption,
          correctMeaning: targetMeaning,
          exampleEn: String(target.exampleEn ?? ""),
          exampleVi: String(target.exampleVi ?? ""),
        };
      },
    );

    const notices: string[] = [];
    if (cappedFromRequested) {
      notices.push(
        `Mini-quiz chỉ hỗ trợ tối đa 10 câu/lần nên hệ thống đã tự động giới hạn từ ${requestedRaw} xuống ${questions.length} câu.`,
      );
    } else if (questions.length < clampedCount) {
      notices.push(
        `Bộ lọc hiện tại chỉ có ${questions.length} từ hợp lệ trong kho Oxford 3000 (ít hơn ${clampedCount} câu yêu cầu).`,
      );
    }
    notices.push(
      "Bài kiểm tra nhanh chỉ mang tính luyện tập tham khảo trong hội thoại, không ảnh hưởng tới lịch ôn SM-2, chuỗi Streak hay mở khóa bài học.",
    );

    return {
      practiceOnly: true,
      requestedCount: requestedRaw,
      actualCount: questions.length,
      cappedFromRequested,
      filters: {
        level: args.level ?? null,
        topic: args.topic ?? null,
        partOfSpeech: args.partOfSpeech ?? null,
      },
      notice: notices.join(" "),
      questions,
    };
  }
}
