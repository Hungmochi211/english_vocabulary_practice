import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GoogleGenAI } from '@google/genai';
import { getAiConfig } from '../../config/ai.config';
import {
  AI_PROVIDER_PORT,
  AiProviderPort,
} from '../ai-chat/providers/ai-provider.interface';
import { PronunciationProgress } from './entities/pronunciation-progress.entity';
import { PronunciationAttempt } from './entities/pronunciation-attempt.entity';
import {
  GenerateDictationDto,
  GenerateDictationFromReadingDto,
  GenerateReadingCompDto,
  GenerateTopicReflexDto,
  ImportYouTubeDictationDto,
  PronunciationAiHintDto,
  SearchYouTubeVideosDto,
  SubmitPronunciationAttemptDto,
} from './dto/pronunciation.dto';

export interface YouTubeSearchVideoItem {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
  url: string;
}

export interface SearchYouTubeVideosResult {
  status: 'ok' | 'missing_key' | 'error';
  message?: string;
  videos: YouTubeSearchVideoItem[];
  directSearchUrl: string;
}

export interface GeneratedDictationSentence {
  id: string;
  textEn: string;
  textVi: string;
  focusWord?: string;
  tipVi?: string;
  startSec?: number;
  endSec?: number;
}

export interface GeneratedDictationLesson {
  title: string;
  description: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  cefrReasonVi?: string;
  topicLabel: string;
  youtubeId?: string;
  sentences: GeneratedDictationSentence[];
}

export interface ImportYouTubeDictationResult {
  status: 'ok' | 'invalid_url' | 'no_captions' | 'ai_error';
  youtubeId?: string;
  captionSource?: 'youtube_auto' | 'user_transcript';
  message?: string;
  lesson?: GeneratedDictationLesson;
}

export interface GeneratedReadingCompItem {
  id: string;
  topicLabel: string;
  passageEn: string;
  questionVi: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  evidencePhrase: string;
  evidenceMeaningVi?: string;
  explanationVi: string;
  wordMeanings: Record<string, string>;
}

export interface GeneratedTopicReflexQuestion {
  id: string;
  topicId: number;
  topicLabel: string;
  questionText: string;
  questionVi: string;
  options: [
    { id: 'A'; text: string; vi: string },
    { id: 'B'; text: string; vi: string },
  ];
  correctOptionId: 'A' | 'B';
  structureHintVi: string;
}

const XP_PER_CORRECT_ANSWER = 10;

@Injectable()
export class PronunciationService {
  private readonly logger = new Logger(PronunciationService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PronunciationProgress)
    private readonly progressRepo: Repository<PronunciationProgress>,
    @InjectRepository(PronunciationAttempt)
    private readonly attemptRepo: Repository<PronunciationAttempt>,
    @Inject(AI_PROVIDER_PORT)
    private readonly aiProvider: AiProviderPort,
  ) {}

  async getProgress(userId: number) {
    const rows = await this.progressRepo.find({
      where: { userId },
      order: { lastPracticedAt: 'DESC' },
    });

    const progressMap: Record<string, number> = {};
    for (const row of rows) {
      progressMap[row.soundId] = row.masteryPct;
    }

    return {
      progressMap,
      items: rows.map((row) => ({
        soundId: row.soundId,
        masteryPct: row.masteryPct,
        correctCount: row.correctCount,
        wrongCount: row.wrongCount,
        lastPracticedAt: row.lastPracticedAt,
      })),
    };
  }

  async practiceSound(userId: number, soundId: string, delta = 25) {
    const cleanSoundId = soundId.trim().slice(0, 32);
    const safeDelta = Math.min(100, Math.max(1, Math.round(delta)));

    let row = await this.progressRepo.findOne({
      where: { userId, soundId: cleanSoundId },
    });

    if (!row) {
      row = this.progressRepo.create({
        userId,
        soundId: cleanSoundId,
        masteryPct: Math.min(100, safeDelta),
        correctCount: 1,
        wrongCount: 0,
        lastPracticedAt: new Date(),
      });
    } else {
      row.masteryPct = Math.min(100, row.masteryPct + safeDelta);
      row.correctCount += 1;
      row.lastPracticedAt = new Date();
    }

    const saved = await this.progressRepo.save(row);
    const all = await this.getProgress(userId);
    return {
      updated: {
        soundId: saved.soundId,
        masteryPct: saved.masteryPct,
        correctCount: saved.correctCount,
        wrongCount: saved.wrongCount,
      },
      progressMap: all.progressMap,
    };
  }

  async submitAttempt(userId: number, dto: SubmitPronunciationAttemptDto) {
    const safeTotal = Math.max(1, dto.totalQuestions);
    const safeCorrect = Math.min(safeTotal, Math.max(0, dto.correctCount));
    const xpEarned = safeCorrect * XP_PER_CORRECT_ANSWER;

    const attempt = this.attemptRepo.create({
      userId,
      mode: (dto.mode ?? 'mixed_drill').trim().slice(0, 32),
      correctCount: safeCorrect,
      totalQuestions: safeTotal,
      xpEarned,
      soundOutcomesJson: dto.outcomes,
    });
    const savedAttempt = await this.attemptRepo.save(attempt);

    // Update mastery progress per sound outcome
    const aggregated = new Map<string, { correct: number; wrong: number }>();
    for (const outcome of dto.outcomes) {
      const id = outcome.soundId.trim().slice(0, 32);
      if (!id) continue;
      const prev = aggregated.get(id) ?? { correct: 0, wrong: 0 };
      if (outcome.correct) prev.correct += 1;
      else prev.wrong += 1;
      aggregated.set(id, prev);
    }

    for (const [soundId, stats] of aggregated.entries()) {
      let row = await this.progressRepo.findOne({ where: { userId, soundId } });
      const pctDelta = stats.correct * 5 - stats.wrong * 10;
      if (!row) {
        row = this.progressRepo.create({
          userId,
          soundId,
          masteryPct: Math.min(100, Math.max(0, pctDelta)),
          correctCount: stats.correct,
          wrongCount: stats.wrong,
          lastPracticedAt: new Date(),
        });
      } else {
        row.masteryPct = Math.min(100, Math.max(0, row.masteryPct + pctDelta));
        row.correctCount += stats.correct;
        row.wrongCount += stats.wrong;
        row.lastPracticedAt = new Date();
      }
      await this.progressRepo.save(row);
    }

    const all = await this.getProgress(userId);
    return {
      attempt: {
        id: savedAttempt.id,
        mode: savedAttempt.mode,
        correctCount: savedAttempt.correctCount,
        totalQuestions: savedAttempt.totalQuestions,
        xpEarned: savedAttempt.xpEarned,
        createdAt: savedAttempt.createdAt,
      },
      progressMap: all.progressMap,
    };
  }

  async getHistory(userId: number, limit = 10) {
    const safeLimit = Math.min(50, Math.max(1, limit));
    const rows = await this.attemptRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: safeLimit,
    });
    return rows.map((row) => ({
      id: row.id,
      mode: row.mode,
      correctCount: row.correctCount,
      totalQuestions: row.totalQuestions,
      xpEarned: row.xpEarned,
      createdAt: row.createdAt,
    }));
  }

  async getAiHint(_userId: number, dto: PronunciationAiHintDto) {
    const fallback =
      dto.localHint?.trim() ||
      'Hãy chú ý độ mở miệng, vị trí đầu lưỡi và đặt tay lên cổ họng để kiểm tra độ rung dây thanh quản.';

    const isTopicReflex =
      dto.drillType.toLowerCase().includes('phản xạ') ||
      dto.drillType.toLowerCase().includes('reflex');
    const isMemoryBridge =
      dto.drillType.toLowerCase().includes('bridge') ||
      dto.drillType.toLowerCase().includes('memory');

    try {
      const systemInstruction = isMemoryBridge
        ? [
            'Bạn là Mèo Mimi — trợ giảng từ vựng tiếng Anh thông minh và vui tính cho người Việt.',
            'Học viên vừa nhớ đúng nghĩa tiếng Việt của từ nhưng quên từ tiếng Anh tương ứng.',
            'Nhiệm vụ: đưa ra ĐÚNG 1 mẹo nhớ ngắn gọn (1–2 câu tiếng Việt) dùng hình ảnh liên tưởng, âm thanh gần giống hoặc tách gốc từ để giúp học viên nhớ chặt TỪ TIẾNG ANH và ghép với nghĩa đó.',
            'Có thể nhắc lại từ tiếng Anh và nghĩa, kèm 1 emoji phù hợp.',
          ].join(' ')
        : isTopicReflex
          ? [
              'Bạn là Mèo Mimi — trợ giảng giao tiếp tiếng Anh thân thiện cho người Việt.',
              'Nhiệm vụ: đưa ra ĐÚNG 1 gợi ý ngắn (1–2 câu tiếng Việt) giúp học viên hiểu DẠNG CÂU HỎI (hỏi giờ, tần suất, lý do, lời mời, cách thức...) và khung ngữ pháp trả lời chung.',
              'TUYỆT ĐỐI KHÔNG chép lại, KHÔNG trích dẫn và KHÔNG nhắc tới các từ khóa đặc trưng xuất hiện trong đáp án đúng (ví dụ không gợi ý từ "usually", "wake up", "taxi", "tea"...), KHÔNG hướng dẫn phát âm/khẩu hình.',
            ].join(' ')
          : [
              'Bạn là Mèo Mimi — trợ giảng phát âm tiếng Anh thân thiện cho người Việt.',
              'Nhiệm vụ: đưa ra ĐÚNG 1 gợi ý ngắn gọn (1–2 câu tiếng Việt dễ hiểu) về khẩu hình miệng, vị trí lưỡi, độ dài hơi hoặc độ rung cổ họng.',
              'QUAN TRỌNG: TUYỆT ĐỐI KHÔNG tiết lộ trực tiếp đáp án đúng hay từ cần chọn.',
            ].join(' ');

      const result = await this.aiProvider.generateChatTurn({
        systemInstruction,
        history: [
          {
            role: 'user',
            content: isMemoryBridge
              ? `${dto.promptSummary}. Hãy cho 1 mẹo liên tưởng ngắn để nhớ từ tiếng Anh này nhé!`
              : isTopicReflex
                ? `Chủ đề: ${dto.focusSound ?? 'Giao tiếp'}. ${dto.promptSummary}. Hãy gợi ý ngắn dạng câu hỏi và cấu trúc câu trả lời chung (KHÔNG lộ từ khóa đáp án).`
                : `Dạng bài: ${dto.drillType}. Cặp/âm trọng tâm: ${dto.focusSound ?? 'IPA'}. Mô tả: ${dto.promptSummary}. Hãy gợi ý mẹo phân biệt giúp mình nhé!`,
          },
        ],
        allowedTools: [],
      });

      const hintText = result.text?.trim();
      if (hintText) {
        return {
          hint: hintText,
          source: 'ai' as const,
        };
      }
    } catch (err) {
      this.logger.warn(
        `AI pronunciation hint fallback used: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return {
      hint: fallback,
      source: 'local' as const,
    };
  }

  async generateTopicReflex(
    dto: GenerateTopicReflexDto,
  ): Promise<{ questions: GeneratedTopicReflexQuestion[]; source: 'ai' | 'fallback' }> {
    const count = Math.min(4, Math.max(1, dto.count ?? 2));
    try {
      const lessonRows: Array<{
        lessonId: number;
        topicId: number;
        topicName: string;
        cefrLevel: string;
      }> = await this.dataSource.query(
        `
        SELECT l.id AS "lessonId", l.topic_id AS "topicId", t.name AS "topicName", l.cefr_level::text AS "cefrLevel"
        FROM lessons l
        JOIN topics t ON t.id = l.topic_id
        WHERE l.id = $1
        LIMIT 1;
        `,
        [dto.lessonId],
      );

      if (lessonRows.length === 0) {
        return { questions: [], source: 'fallback' };
      }
      const lesson = lessonRows[0];

      const wordRows: Array<{ word: string; meaning: string }> = await this.dataSource.query(
        `
        SELECT v.word, v.vietnamese_meaning AS "meaning"
        FROM lesson_vocabularies lv
        JOIN vocabularies v ON v.id = lv.vocabulary_id
        WHERE lv.lesson_id = $1
        ORDER BY lv.order_in_lesson ASC
        LIMIT 12;
        `,
        [dto.lessonId],
      );

      const vocabList = wordRows
        .map((r) => `${r.word} (${r.meaning})`)
        .filter(Boolean)
        .join(', ');

      if (!vocabList) {
        return { questions: [], source: 'fallback' };
      }

      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction: [
          'Bạn là giáo viên tiếng Anh tạo bài luyện Phản xạ Hỏi–Đáp (Speak the right reply) cho học viên Việt Nam.',
          'Trả về DUY NHẤT một JSON array hợp lệ (không markdown, không giải thích ngoài JSON).',
          `Mỗi phần tử có schema chính xác: {"questionText":"...","questionVi":"...","correctText":"...","correctVi":"...","wrongText":"...","wrongVi":"...","structureHintVi":"..."}.`,
          'YÊU CẦU BẮT BUỘC:',
          '- Câu hỏi hoặc câu trả lời đúng PHẢI sử dụng tự nhiên ít nhất 1 từ vựng trong danh sách từ của bài học.',
          '- Câu trả lời sai (wrongText) phải ngắn gọn, rõ ràng là SAI NGỮ CẢNH so với câu hỏi.',
          '- structureHintVi gợi ý dạng câu hỏi và cấu trúc trả lời chung bằng tiếng Việt, KHÔNG nhắc tới từ khóa đặc trưng của đáp án đúng.',
          `- Phù hợp trình độ ${lesson.cefrLevel} và chủ đề "${lesson.topicName}".`,
        ].join(' '),
        history: [
          {
            role: 'user',
            content: `Hãy tạo đúng ${count} câu hỏi phản xạ cho bài học chủ đề "${lesson.topicName}" (trình độ ${lesson.cefrLevel}) sử dụng các từ sau: ${vocabList}.`,
          },
        ],
        allowedTools: [],
      });

      const rawText = (aiRes.text ?? '').trim();
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return { questions: [], source: 'fallback' };
      }

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return { questions: [], source: 'fallback' };
      }

      const questions: GeneratedTopicReflexQuestion[] = [];
      for (let i = 0; i < Math.min(count, parsed.length); i += 1) {
        const item = parsed[i] as Record<string, unknown>;
        const questionText = typeof item.questionText === 'string' ? item.questionText.trim() : '';
        const questionVi = typeof item.questionVi === 'string' ? item.questionVi.trim() : '';
        const correctText = typeof item.correctText === 'string' ? item.correctText.trim() : '';
        const correctVi = typeof item.correctVi === 'string' ? item.correctVi.trim() : '';
        const wrongText = typeof item.wrongText === 'string' ? item.wrongText.trim() : '';
        const wrongVi = typeof item.wrongVi === 'string' ? item.wrongVi.trim() : '';
        const structureHintVi =
          typeof item.structureHintVi === 'string' ? item.structureHintVi.trim() : '';

        if (!questionText || !correctText || !wrongText) continue;

        const correctFirst = Math.random() < 0.5;
        questions.push({
          id: `ai-tr-${dto.lessonId}-${Date.now()}-${i}`,
          topicId: Number(lesson.topicId),
          topicLabel: lesson.topicName,
          questionText,
          questionVi: questionVi || questionText,
          options: correctFirst
            ? [
                { id: 'A', text: correctText, vi: correctVi || correctText },
                { id: 'B', text: wrongText, vi: wrongVi || wrongText },
              ]
            : [
                { id: 'A', text: wrongText, vi: wrongVi || wrongText },
                { id: 'B', text: correctText, vi: correctVi || correctText },
              ],
          correctOptionId: correctFirst ? 'A' : 'B',
          structureHintVi:
            structureHintVi ||
            'Nghe kỹ từ để hỏi và trả lời đúng trọng tâm câu hỏi.',
        });
      }

      if (questions.length === 0) {
        return { questions: [], source: 'fallback' };
      }
      return { questions, source: 'ai' };
    } catch (err) {
      this.logger.warn(
        `AI topic-reflex fallback used for lesson ${dto.lessonId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return { questions: [], source: 'fallback' };
    }
  }

  async generateReadingComp(
    dto: GenerateReadingCompDto,
  ): Promise<{ items: GeneratedReadingCompItem[]; source: 'ai' | 'fallback' }> {
    const count = Math.min(3, Math.max(1, dto.count ?? 1));
    try {
      const lessonRows: Array<{
        lessonId: number;
        topicName: string;
        cefrLevel: string;
      }> = await this.dataSource.query(
        `
        SELECT l.id AS "lessonId", t.name AS "topicName", l.cefr_level::text AS "cefrLevel"
        FROM lessons l
        JOIN topics t ON t.id = l.topic_id
        WHERE l.id = $1
        LIMIT 1;
        `,
        [dto.lessonId],
      );
      if (lessonRows.length === 0) {
        return { items: [], source: 'fallback' };
      }
      const lesson = lessonRows[0];

      const wordRows: Array<{ word: string; meaning: string }> = await this.dataSource.query(
        `
        SELECT v.word, v.vietnamese_meaning AS "meaning"
        FROM lesson_vocabularies lv
        JOIN vocabularies v ON v.id = lv.vocabulary_id
        WHERE lv.lesson_id = $1
        ORDER BY lv.order_in_lesson ASC
        LIMIT 12;
        `,
        [dto.lessonId],
      );
      const vocabList = wordRows
        .map((r) => `${r.word} (${r.meaning})`)
        .filter(Boolean)
        .join(', ');
      if (!vocabList) {
        return { items: [], source: 'fallback' };
      }

      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction: [
          'Bạn là giáo viên tiếng Anh tạo bài Đọc–Nghe hiểu đoạn ngắn kiểu Duolingo cho học viên Việt Nam.',
          'Trả về DUY NHẤT 1 JSON array hợp lệ (không markdown, không giải thích ngoài JSON).',
          'Schema mỗi phần tử: {"passageEn":"...","questionVi":"...","correctText":"...","wrongOptions":["...","..."],"evidencePhrase":"...","evidenceMeaningVi":"...","explanationVi":"...","wordMeanings":{"word":"nghĩa"}}.',
          'YÊU CẦU BẮT BUỘC:',
          `- passageEn: đoạn văn tiếng Anh ngắn đúng 2 câu tự nhiên, trình độ ${lesson.cefrLevel}, chủ đề "${lesson.topicName}", sử dụng tự nhiên ít nhất 1–2 từ trong danh sách từ của bài học.`,
          '- questionVi: phần dẫn câu hỏi NGẮN bằng tiếng Việt, kết thúc bằng "..." (ví dụ: "Bây giờ họ đang...", "Vào cuối tuần, cô ấy muốn...", "Nhân vật chính cảm thấy...").',
          '- correctText: cụm từ tiếng Anh ngắn (2–6 từ) trả lời đúng dựa trên đoạn văn.',
          '- wrongOptions: đúng 2 cụm từ tiếng Anh ngắn (2–6 từ) rõ ràng sai so với đoạn văn.',
          '- evidencePhrase: PHẢI là một cụm từ NGUYÊN VĂN (substring chính xác) nằm trong passageEn dùng làm bằng chứng cho đáp án đúng.',
          '- evidenceMeaningVi: bản dịch tiếng Việt tự nhiên, ngắn gọn của chính cụm evidencePhrase để học viên hiểu nghĩa phần được tô sáng.',
          '- explanationVi: 1 câu ngắn tiếng Việt giải thích vì sao đáp án đúng.',
          '- wordMeanings: BẮT BUỘC liệt kê nghĩa tiếng Việt ngắn (1–3 từ) cho GẦN NHƯ TẤT CẢ các từ trong passageEn (chữ thường, không dấu câu, kể cả động từ/danh từ/tính từ/trạng từ/giới từ thường gặp như every, clean, morning, afternoon, want, very, tidy...).',
        ].join(' '),
        history: [
          {
            role: 'user',
            content: `Hãy tạo đúng ${count} bài đọc hiểu ngắn cho chủ đề "${lesson.topicName}" (${lesson.cefrLevel}) dùng các từ: ${vocabList}.`,
          },
        ],
        allowedTools: [],
      });

      const rawText = (aiRes.text ?? '').trim();
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        return { items: [], source: 'fallback' };
      }
      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return { items: [], source: 'fallback' };
      }

      const ids = ['A', 'B', 'C', 'D'];
      const items: GeneratedReadingCompItem[] = [];
      for (let i = 0; i < Math.min(count, parsed.length); i += 1) {
        const raw = parsed[i] as Record<string, unknown>;
        const passageEn = typeof raw.passageEn === 'string' ? raw.passageEn.trim() : '';
        const questionVi = typeof raw.questionVi === 'string' ? raw.questionVi.trim() : '';
        const correctText = typeof raw.correctText === 'string' ? raw.correctText.trim() : '';
        const wrongOptions = Array.isArray(raw.wrongOptions)
          ? raw.wrongOptions
              .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
              .map((x) => x.trim())
              .slice(0, 3)
          : [];
        const evidencePhrase =
          typeof raw.evidencePhrase === 'string' ? raw.evidencePhrase.trim() : '';
        const evidenceMeaningVi =
          typeof raw.evidenceMeaningVi === 'string' ? raw.evidenceMeaningVi.trim() : '';
        const explanationVi =
          typeof raw.explanationVi === 'string' ? raw.explanationVi.trim() : '';
        const rawMeanings =
          raw.wordMeanings && typeof raw.wordMeanings === 'object'
            ? (raw.wordMeanings as Record<string, unknown>)
            : {};
        const wordMeanings: Record<string, string> = {};
        for (const [k, v] of Object.entries(rawMeanings)) {
          if (typeof v === 'string' && v.trim()) {
            wordMeanings[k.toLowerCase().replace(/[^a-z']/g, '')] = v.trim();
          }
        }
        // Also merge lesson vocab meanings so those words always have tooltips
        for (const w of wordRows) {
          const key = w.word.toLowerCase().replace(/[^a-z']/g, '');
          if (key && !wordMeanings[key]) {
            wordMeanings[key] = w.meaning;
          }
        }

        if (!passageEn || !questionVi || !correctText || wrongOptions.length < 2) continue;

        const allOpts = [
          { text: correctText, isCorrect: true },
          ...wrongOptions.map((text) => ({ text, isCorrect: false })),
        ].sort(() => Math.random() - 0.5);

        const options = allOpts.map((opt, idx) => ({
          id: ids[idx] ?? String(idx + 1),
          text: opt.text,
        }));
        const correctIdx = allOpts.findIndex((opt) => opt.isCorrect);

        items.push({
          id: `ai-rc-${dto.lessonId}-${Date.now()}-${i}`,
          topicLabel: lesson.topicName,
          passageEn,
          questionVi,
          options,
          correctOptionId: options[correctIdx]?.id ?? 'A',
          evidencePhrase,
          evidenceMeaningVi: evidenceMeaningVi || undefined,
          explanationVi,
          wordMeanings,
        });
      }

      if (items.length === 0) {
        return { items: [], source: 'fallback' };
      }
      return { items, source: 'ai' };
    } catch (err) {
      this.logger.warn(
        `AI reading-comp fallback for lesson ${dto.lessonId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return { items: [], source: 'fallback' };
    }
  }

  async generateDictation(
    dto: GenerateDictationDto,
  ): Promise<{ lesson: GeneratedDictationLesson | null; source: 'ai' | 'fallback' }> {
    const topic = dto.topic.trim() || 'Daily Conversation';
    const rawLevel = (dto.cefrLevel ?? 'B1').toUpperCase();
    const cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' =
      rawLevel === 'A1' || rawLevel === 'A2' || rawLevel === 'B1' || rawLevel === 'B2'
        ? rawLevel
        : 'B1';
    const count = Math.min(6, Math.max(3, dto.count ?? 4));

    try {
      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction: [
          'Bạn là biên tập viên bài luyện Nghe chép chính tả (Dictation) tiếng Anh cho người Việt.',
          'Chỉ trả về DUY NHẤT 1 JSON object hợp lệ (không bọc markdown ```json, không giải thích thêm) theo cấu trúc:',
          '{ "title": string, "description": string, "sentences": [ { "textEn": string, "textVi": string, "focusWord": string, "tipVi": string } ] }',
          'Yêu cầu bắt buộc:',
          `- Tạo đúng ${count} câu tiếng Anh ngắn gọn, tự nhiên, liên kết thành 1 đoạn hội thoại hoặc tình huống ngắn về chủ đề "${topic}" ở cấp độ ${cefrLevel}.`,
          '- A1/A2: 6–10 từ/câu; B1/B2: 8–13 từ/câu. Không dùng ký tự đặc biệt hay ngoặc kép rườm rà.',
          '- title: tiêu đề tiếng Việt ngắn gọn hấp dẫn (3–6 từ).',
          '- description: 1 câu mô tả ngắn tiếng Việt.',
          '- focusWord: 1 từ khóa quan trọng nằm NGUYÊN VĂN trong textEn.',
          '- tipVi: 1 mẹo nghe cực ngắn tiếng Việt về nối âm / âm lướt / trọng âm của câu đó (VD: "Chú ý nối âm wake up → wā-kŭp").',
        ].join(' '),
        history: [
          {
            role: 'user',
            content: `Hãy tạo 1 bài nghe chép chính tả ${count} câu chủ đề "${topic}" trình độ ${cefrLevel}.`,
          },
        ],
        allowedTools: [],
      });

      const rawText = (aiRes.text ?? '').trim();
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return { lesson: null, source: 'fallback' };
      }
      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
      const sentences: GeneratedDictationSentence[] = [];
      for (let i = 0; i < Math.min(count, rawSentences.length); i += 1) {
        const s = rawSentences[i] as Record<string, unknown>;
        const textEn = typeof s.textEn === 'string' ? s.textEn.trim() : '';
        const textVi = typeof s.textVi === 'string' ? s.textVi.trim() : '';
        if (textEn.length < 4) continue;
        sentences.push({
          id: `ai-dict-${Date.now()}-${i}`,
          textEn,
          textVi,
          focusWord: typeof s.focusWord === 'string' ? s.focusWord.trim() : undefined,
          tipVi: typeof s.tipVi === 'string' ? s.tipVi.trim() : undefined,
        });
      }

      if (sentences.length === 0) {
        return { lesson: null, source: 'fallback' };
      }

      return {
        lesson: {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : `Luyện nghe: ${topic}`,
          description:
            typeof parsed.description === 'string' && parsed.description.trim()
              ? parsed.description.trim()
              : `Bài nghe chép ngắn được AI biên soạn theo chủ đề ${topic} (${cefrLevel}).`,
          cefrLevel,
          topicLabel: topic,
          sentences,
        },
        source: 'ai',
      };
    } catch (err) {
      this.logger.warn(
        `AI dictation generation fallback for topic "${topic}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return { lesson: null, source: 'fallback' };
    }
  }

  private extractYouTubeId(rawUrl: string): string | null {
    const input = rawUrl.trim();
    if (!input) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
    try {
      const url = new URL(input);
      if (url.hostname === 'youtu.be') {
        const id = url.pathname.replace('/', '').slice(0, 11);
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (url.hostname.includes('youtube.com')) {
        const v = url.searchParams.get('v');
        if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
        const parts = url.pathname.split('/').filter(Boolean);
        const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
        if (embedIdx >= 0 && parts[embedIdx + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
          return parts[embedIdx + 1];
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  private decodeXmlEntities(raw: string): string {
    return raw
      .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }

  private async fetchYouTubeCaptions(
    youtubeId: string,
  ): Promise<{ title?: string; segments: Array<{ startSec: number; endSec: number; text: string }> } | null> {
    try {
      // Use YouTube InnerTube Android client so timedtext baseUrl returns caption body
      // (web watch-page timedtext URLs now return HTTP 200 with 0 bytes without poToken).
      const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip',
        },
        body: JSON.stringify({
          videoId: youtubeId,
          context: {
            client: {
              clientName: 'ANDROID',
              clientVersion: '20.10.38',
            },
          },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!playerRes.ok) return null;

      const parsed = (await playerRes.json()) as {
        videoDetails?: { title?: string };
        captions?: {
          playerCaptionsTracklistRenderer?: {
            captionTracks?: Array<{ baseUrl?: string; languageCode?: string; kind?: string }>;
          };
        };
      };

      const videoTitle = parsed?.videoDetails?.title?.trim() || undefined;
      const tracks = parsed?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      if (tracks.length === 0) return null;

      const enTrack =
        tracks.find((t) => t.languageCode?.startsWith('en') && t.kind !== 'asr') ??
        tracks.find((t) => t.languageCode?.startsWith('en')) ??
        tracks[0];
      if (!enTrack?.baseUrl) return null;

      const capRes = await fetch(enTrack.baseUrl, { signal: AbortSignal.timeout(8000) });
      if (!capRes.ok) return null;
      const body = (await capRes.text()).trim();
      if (!body) return null;

      const segments: Array<{ startSec: number; endSec: number; text: string }> = [];

      if (body.startsWith('{')) {
        const capJson = JSON.parse(body) as {
          events?: Array<{ tStartMs?: number; dDurationMs?: number; segs?: Array<{ utf8?: string }> }>;
        };
        for (const ev of capJson.events ?? []) {
          const text = (ev.segs ?? [])
            .map((s) => s.utf8 ?? '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
          if (!text || text === '\n') continue;
          const startSec = Number(((ev.tStartMs ?? 0) / 1000).toFixed(1));
          const endSec = Number((((ev.tStartMs ?? 0) + (ev.dDurationMs ?? 3000)) / 1000).toFixed(1));
          segments.push({ startSec, endSec, text });
        }
      } else {
        // TimedText XML format 3: <p t="9240" d="4720">...</p>
        const pRegex = /<p\b[^>]*\bt="(\d+)"[^>]*>([\s\S]*?)<\/p>/gi;
        let match: RegExpExecArray | null;
        while ((match = pRegex.exec(body)) !== null) {
          const openTag = match[0].slice(0, match[0].indexOf('>') + 1);
          const durMatch = openTag.match(/\bd="(\d+)"/i);
          const startMs = Number(match[1]);
          const durMs = durMatch ? Number(durMatch[1]) : 3000;
          const cleaned = this.decodeXmlEntities(match[2].replace(/<[^>]+>/g, ' '))
            .replace(/\s+/g, ' ')
            .trim();
          if (!cleaned) continue;
          segments.push({
            startSec: Number((startMs / 1000).toFixed(1)),
            endSec: Number(((startMs + durMs) / 1000).toFixed(1)),
            text: cleaned,
          });
        }

        // Fallback: classic TimedText XML <text start="1.2" dur="3.4">...</text>
        if (segments.length === 0) {
          const textRegex = /<text\b[^>]*\bstart="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
          while ((match = textRegex.exec(body)) !== null) {
            const openTag = match[0].slice(0, match[0].indexOf('>') + 1);
            const durMatch = openTag.match(/\bdur="([\d.]+)"/i);
            const startSecRaw = Number(match[1]);
            const durSecRaw = durMatch ? Number(durMatch[1]) : 3;
            const cleaned = this.decodeXmlEntities(match[2].replace(/<[^>]+>/g, ' '))
              .replace(/\s+/g, ' ')
              .trim();
            if (!cleaned) continue;
            segments.push({
              startSec: Number(startSecRaw.toFixed(1)),
              endSec: Number((startSecRaw + durSecRaw).toFixed(1)),
              text: cleaned,
            });
          }
        }
      }

      return segments.length > 0 ? { title: videoTitle, segments } : null;
    } catch (err) {
      this.logger.warn(
        `YouTube caption fetch skipped for ${youtubeId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return null;
    }
  }

  async importYouTubeDictation(
    dto: ImportYouTubeDictationDto,
  ): Promise<ImportYouTubeDictationResult> {
    const youtubeId = this.extractYouTubeId(dto.url);
    if (!youtubeId) {
      return {
        status: 'invalid_url',
        message: 'Link YouTube không hợp lệ. Hãy dán link dạng youtube.com/watch?v=... hoặc youtu.be/...',
      };
    }

    let rawInputText = (dto.rawTranscript ?? '').trim();
    let captionSource: 'youtube_auto' | 'user_transcript' = 'user_transcript';
    let detectedTitle = dto.title?.trim() || undefined;

    let chunks: string[] = [];

    if (!rawInputText) {
      const fetched = await this.fetchYouTubeCaptions(youtubeId);
      if (!fetched) {
        return {
          status: 'no_captions',
          youtubeId,
          message:
            'Video này chưa có phụ đề tiếng Anh công khai hoặc YouTube tạm chặn lấy tự động. Bạn dán nhanh file .srt / .vtt hoặc transcript vào ô bên dưới để AI tự chia câu & chấm trình độ nhé!',
        };
      }
      captionSource = 'youtube_auto';
      detectedTitle = detectedTitle || fetched.title;
      // Cover the full video (up to ~320 caption lines / ~6-8+ minutes) split into safe chunks
      // so Gemini never truncates its JSON output.
      const lines = fetched.segments
        .slice(0, 320)
        .map((s) => `[${s.startSec}s - ${s.endSec}s] ${s.text}`);
      const chunkSize = 45;
      for (let i = 0; i < lines.length && chunks.length < 4; i += chunkSize) {
        chunks.push(lines.slice(i, i + chunkSize).join('\n'));
      }
    } else {
      const clipped = rawInputText.length > 24000 ? rawInputText.slice(0, 24000) : rawInputText;
      const lines = clipped.split('\n');
      const chunkSize = 80;
      for (let i = 0; i < lines.length && chunks.length < 4; i += chunkSize) {
        const piece = lines.slice(i, i + chunkSize).join('\n').trim();
        if (piece) chunks.push(piece);
      }
    }

    if (chunks.length === 0) {
      return {
        status: 'ai_error',
        youtubeId,
        message: 'Nội dung phụ đề trống.',
      };
    }

    try {
      const systemInstruction = [
        'Bạn là chuyên gia thiết kế bài luyện Nghe chép chính tả (Dictation) tiếng Anh cho người Việt.',
        'Nhận vào phụ đề/transcript thô (có thể kèm mốc giây [startSec - endSec] hoặc SRT/VTT).',
        'Chỉ trả về DUY NHẤT 1 JSON object hợp lệ (không bọc markdown ```json, không giải thích thêm) theo cấu trúc:',
        '{ "title": string, "description": string, "cefrLevel": "A1"|"A2"|"B1"|"B2"|"C1", "cefrReasonVi": string, "sentences": [ { "textEn": string, "textVi": string, "focusWord": string, "tipVi": string, "startSec": number|null, "endSec": number|null } ] }',
        'Quy tắc BẮT BUỘC:',
        '- BAO PHỦ ĐẦY ĐỦ toàn bộ đoạn phụ đề được gửi, KHÔNG bỏ sót đoạn cuối. GỘP các mảnh cụt 1–3 từ và TÁCH câu quá dài thành các câu tự nhiên 6–15 từ/câu (tối đa 14 câu cho đoạn này).',
        '- Nếu dữ liệu đầu vào có mốc thời gian, GIỮ LẠI đúng startSec/endSec (dạng số giây) bao trọn câu sau khi gộp; nếu không có thì để null.',
        '- Loại bỏ ký hiệu [Music], [Applause], nhạc nền, hoặc tên người nói thừa.',
        '- cefrLevel: tự đánh giá trình độ thực tế của video dựa trên từ vựng, ngữ pháp và tốc độ nói.',
        '- cefrReasonVi: 1 câu ngắn tiếng Việt giải thích vì sao xếp cấp độ đó.',
        '- textVi: bản dịch tiếng Việt tự nhiên của từng câu.',
        '- tipVi: 1 mẹo nghe cực ngắn (nối âm / âm lướt / trọng âm).',
      ].join(' ');

      let titleFromAi: string | undefined;
      let descriptionFromAi: string | undefined;
      let cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' = 'B1';
      let cefrReasonVi: string | undefined;
      const sentences: GeneratedDictationSentence[] = [];

      const chunkResults = await Promise.all(
        chunks.map(async (chunkText) => {
          const aiRes = await this.aiProvider.generateChatTurn({
            systemInstruction,
            history: [
              {
                role: 'user',
                content: `Hãy chia lại ĐẦY ĐỦ thành từng câu hợp lý, dịch nghĩa tiếng Việt, và đánh giá trình độ CEFR cho đoạn transcript sau:\n\n${chunkText}`,
              },
            ],
            allowedTools: [],
          });
          const rawText = (aiRes.text ?? '').trim();
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (!jsonMatch) return null;
          try {
            return JSON.parse(jsonMatch[0]) as Record<string, unknown>;
          } catch {
            return null;
          }
        }),
      );

      for (const parsed of chunkResults) {
        if (!parsed) continue;
        if (!titleFromAi && typeof parsed.title === 'string' && parsed.title.trim()) {
          titleFromAi = parsed.title.trim();
        }
        if (!descriptionFromAi && typeof parsed.description === 'string' && parsed.description.trim()) {
          descriptionFromAi = parsed.description.trim();
        }
        if (!cefrReasonVi && typeof parsed.cefrReasonVi === 'string' && parsed.cefrReasonVi.trim()) {
          const rawLevel = String(parsed.cefrLevel ?? 'B1').toUpperCase();
          cefrLevel =
            rawLevel === 'A1' ||
            rawLevel === 'A2' ||
            rawLevel === 'B1' ||
            rawLevel === 'B2' ||
            rawLevel === 'C1'
              ? rawLevel
              : 'B1';
          cefrReasonVi = parsed.cefrReasonVi.trim();
        }

        const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
        for (const item of rawSentences) {
          if (sentences.length >= 50) break;
          const s = item as Record<string, unknown>;
          const textEn = typeof s.textEn === 'string' ? s.textEn.trim() : '';
          if (textEn.length < 4) continue;
          const startSec =
            typeof s.startSec === 'number' && Number.isFinite(s.startSec) ? Math.max(0, s.startSec) : undefined;
          const endSec =
            typeof s.endSec === 'number' &&
            Number.isFinite(s.endSec) &&
            startSec !== undefined &&
            s.endSec > startSec
              ? s.endSec
              : undefined;
          sentences.push({
            id: `yt-${youtubeId}-${sentences.length}`,
            textEn,
            textVi: typeof s.textVi === 'string' ? s.textVi.trim() : '',
            focusWord: typeof s.focusWord === 'string' ? s.focusWord.trim() : undefined,
            tipVi: typeof s.tipVi === 'string' ? s.tipVi.trim() : undefined,
            startSec,
            endSec,
          });
        }
      }

      if (sentences.length === 0) {
        return {
          status: 'ai_error',
          youtubeId,
          message: 'Không tách được câu tiếng Anh hợp lệ từ phụ đề.',
        };
      }

      return {
        status: 'ok',
        youtubeId,
        captionSource,
        lesson: {
          title: detectedTitle || titleFromAi || 'Bài nghe YouTube',
          description:
            descriptionFromAi ||
            'Đã được AI gộp câu hợp lý và đánh giá trình độ từ phụ đề YouTube.',
          cefrLevel,
          cefrReasonVi,
          topicLabel: 'YouTube nhúng',
          youtubeId,
          sentences,
        },
      };
    } catch (err) {
      this.logger.warn(
        `AI YouTube dictation import failed for ${youtubeId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return {
        status: 'ai_error',
        youtubeId,
        message: 'AI đang tạm bận, bạn thử lại sau ít giây nhé.',
      };
    }
  }

  async searchYouTubeVideos(dto: SearchYouTubeVideosDto): Promise<SearchYouTubeVideosResult> {
    const rawQuery = dto.query.trim() || 'english conversation practice';
    const cefr = (dto.cefrLevel ?? '').toUpperCase();
    const levelSuffix =
      cefr === 'A1' || cefr === 'A2'
        ? 'beginner slow'
        : cefr === 'B1' || cefr === 'B2'
          ? 'intermediate'
          : cefr === 'C1'
            ? 'advanced'
            : '';
    const searchQuery = [rawQuery, 'english', levelSuffix].filter(Boolean).join(' ').trim();
    const directSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
      searchQuery,
    )}&sp=EgIoAQ%253D%253D`;

    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      return {
        status: 'missing_key',
        message:
          'Chưa cấu hình YOUTUBE_API_KEY trong back-end/.env nên chưa tải danh sách trực tiếp. Bạn có thể bấm mở YouTube lọc sẵn phụ đề bên dưới hoặc dán link vào mục Thêm YouTube.',
        videos: [],
        directSearchUrl,
      };
    }

    try {
      const duration = dto.duration === 'medium' ? 'medium' : 'short';
      const params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoCaption: 'closedCaption',
        videoEmbeddable: 'true',
        relevanceLanguage: 'en',
        safeSearch: 'moderate',
        videoDuration: duration,
        maxResults: '8',
        q: searchQuery,
        key: apiKey,
      });

      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        this.logger.warn(`YouTube Data API error (${res.status}): ${errBody.slice(0, 200)}`);
        return {
          status: 'error',
          message: `YouTube API trả lỗi (${res.status}). Kiểm tra lại YOUTUBE_API_KEY hoặc quota hàng ngày nhé.`,
          videos: [],
          directSearchUrl,
        };
      }

      const json = (await res.json()) as {
        items?: Array<{
          id?: { videoId?: string };
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      };

      const videos: YouTubeSearchVideoItem[] = (json.items ?? [])
        .filter((item) => Boolean(item.id?.videoId))
        .map((item) => {
          const videoId = item.id!.videoId!;
          return {
            videoId,
            title: item.snippet?.title ?? 'Untitled video',
            channelTitle: item.snippet?.channelTitle ?? 'YouTube',
            thumbnailUrl:
              item.snippet?.thumbnails?.medium?.url ??
              item.snippet?.thumbnails?.default?.url ??
              '',
            publishedAt: item.snippet?.publishedAt ?? '',
            url: `https://www.youtube.com/watch?v=${videoId}`,
          };
        });

      return {
        status: 'ok',
        videos,
        directSearchUrl,
      };
    } catch (err) {
      this.logger.warn(
        `YouTube search failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        status: 'error',
        message: 'Không kết nối được YouTube API lúc này. Bạn thử lại sau nhé.',
        videos: [],
        directSearchUrl,
      };
    }
  }

  async generateDictationFromReading(dto: GenerateDictationFromReadingDto): Promise<{
    status: 'ok' | 'invalid_input' | 'ai_error';
    message?: string;
    extractedText?: string;
    lesson?: GeneratedDictationLesson;
  }> {
    const readingText = (dto.readingText ?? '').trim();
    const rawBase64 = (dto.imageBase64 ?? '').trim();
    const hasImage = rawBase64.length > 0;
    const hasText = readingText.length > 0;

    if (!hasImage && !hasText) {
      return {
        status: 'invalid_input',
        message: 'Hãy dán văn bản bài đọc hoặc dán/tải lên một hình ảnh chứa bài đọc tiếng Anh nhé.',
      };
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
    const rawMime = (dto.imageMimeType ?? 'image/png').toLowerCase().trim();
    const mimeType = allowedMimes.has(rawMime)
      ? rawMime === 'image/jpg'
        ? 'image/jpeg'
        : rawMime
      : 'image/png';

    const systemInstruction = [
      'Bạn là chuyên gia chuyển đổi bài đọc tiếng Anh (từ văn bản hoặc hình ảnh chụp trang sách/màn hình) thành bài luyện Nghe chép chính tả (Dictation) cho người Việt.',
      'Chỉ trả về DUY NHẤT 1 JSON object hợp lệ (không bọc markdown ```json, không giải thích ngoài JSON) theo cấu trúc:',
      '{ "title": string, "description": string, "cefrLevel": "A1"|"A2"|"B1"|"B2"|"C1", "cefrReasonVi": string, "extractedText": string, "sentences": [ { "textEn": string, "textVi": string, "focusWord": string, "tipVi": string } ] }',
      'Quy tắc BẮT BUỘC:',
      '- Nếu đầu vào là hình ảnh, hãy đọc chính xác toàn bộ nội dung bài đọc tiếng Anh trong ảnh (bỏ số trang, header/footer rác, ký hiệu câu hỏi trắc nghiệm thừa).',
      '- Tách đoạn văn thành các câu tiếng Anh tự nhiên, rõ ràng, độ dài lý tưởng 6–15 từ/câu (tối đa 20 câu) để người học dễ nghe chép.',
      '- cefrLevel: tự đánh giá trình độ thực tế của bài đọc (A1–C1).',
      '- textVi: bản dịch tiếng Việt tự nhiên của từng câu.',
      '- focusWord: 1 từ khóa quan trọng nằm NGUYÊN VĂN trong textEn.',
      '- tipVi: 1 mẹo nghe cực ngắn tiếng Việt về nối âm / âm lướt / trọng âm.',
      '- title: tiêu đề tiếng Việt ngắn gọn hấp dẫn (3–7 từ).',
      '- description: 1 câu mô tả ngắn tiếng Việt.',
    ].join(' ');

    try {
      let rawText = '';

      if (hasImage) {
        const aiConfig = getAiConfig();
        if (!aiConfig.geminiApiKey) {
          return {
            status: 'ai_error',
            message: 'Chưa cấu hình GEMINI_API_KEY để đọc ảnh. Bạn có thể dán văn bản thủ công nhé.',
          };
        }
        const ai = new GoogleGenAI({ apiKey: aiConfig.geminiApiKey });
        const userPrompt = hasText
          ? `Hãy đọc chữ tiếng Anh từ hình ảnh này (kết hợp ghi chú sau nếu có: "${readingText.slice(0, 2000)}") và chuyển thành bài nghe chép chính tả.`
          : 'Hãy đọc chính xác bài đọc tiếng Anh trong hình ảnh này và chuyển thành bài nghe chép chính tả.';

        const resp = await ai.models.generateContent({
          model: aiConfig.geminiModel,
          contents: [
            {
              role: 'user',
              parts: [
                { inlineData: { mimeType, data: cleanBase64 } },
                { text: userPrompt },
              ],
            },
          ],
          config: {
            systemInstruction,
            maxOutputTokens: 2048,
            temperature: 0.2,
          },
        });
        rawText = (resp.text ?? '').trim();
      } else {
        const aiRes = await this.aiProvider.generateChatTurn({
          systemInstruction,
          history: [
            {
              role: 'user',
              content: `Hãy tách đoạn bài đọc tiếng Anh sau thành bài luyện nghe chép chính tả:\n\n${readingText.slice(0, 8000)}`,
            },
          ],
          allowedTools: [],
        });
        rawText = (aiRes.text ?? '').trim();
      }

      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return {
          status: 'ai_error',
          message: 'AI chưa đọc được nội dung rõ ràng từ bài đọc/ảnh này. Bạn thử ảnh nét hơn hoặc dán văn bản nhé.',
        };
      }

      const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const rawLevel = String(parsed.cefrLevel ?? 'B1').toUpperCase();
      const cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' =
        rawLevel === 'A1' ||
        rawLevel === 'A2' ||
        rawLevel === 'B1' ||
        rawLevel === 'B2' ||
        rawLevel === 'C1'
          ? rawLevel
          : 'B1';

      const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
      const sentences: GeneratedDictationSentence[] = [];
      for (let i = 0; i < Math.min(20, rawSentences.length); i += 1) {
        const s = rawSentences[i] as Record<string, unknown>;
        const textEn = typeof s.textEn === 'string' ? s.textEn.trim() : '';
        if (textEn.length < 4) continue;
        sentences.push({
          id: `read-dict-${Date.now()}-${i}`,
          textEn,
          textVi: typeof s.textVi === 'string' ? s.textVi.trim() : '',
          focusWord: typeof s.focusWord === 'string' ? s.focusWord.trim() : undefined,
          tipVi: typeof s.tipVi === 'string' ? s.tipVi.trim() : undefined,
        });
      }

      if (sentences.length === 0) {
        return {
          status: 'ai_error',
          message: 'Không tách được câu tiếng Anh nào từ bài đọc/ảnh này.',
        };
      }

      return {
        status: 'ok',
        extractedText:
          typeof parsed.extractedText === 'string' ? parsed.extractedText.trim() : undefined,
        lesson: {
          title:
            dto.title?.trim() ||
            (typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : 'Bài nghe từ bài đọc'),
          description:
            typeof parsed.description === 'string' && parsed.description.trim()
              ? parsed.description.trim()
              : 'Chuyển đổi từ bài đọc/hình ảnh bởi AI, luyện nghe giọng chuẩn US/UK.',
          cefrLevel,
          cefrReasonVi:
            typeof parsed.cefrReasonVi === 'string' ? parsed.cefrReasonVi.trim() : undefined,
          topicLabel: dto.topicLabel?.trim() || 'Đời sống & Thói quen hàng ngày',
          sentences,
        },
      };
    } catch (err) {
      this.logger.warn(
        `AI reading-to-dictation failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        status: 'ai_error',
        message: 'AI đang tạm bận hoặc ảnh quá lớn. Bạn thử lại sau vài giây nhé.',
      };
    }
  }
}
