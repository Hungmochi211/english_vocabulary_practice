import { httpClient } from '@/services/api/httpClient';
import {
  normalizeLessonProgress,
  normalizePaginatedData,
  normalizeQuizAttemptStart,
  normalizeQuizSubmitResult,
} from '@/services/api/normalizers';
import type {
  ActivityHistoryItem,
  CefrLevel,
  LessonProgressItem,
  PaginatedData,
  PracticeMode,
  QuizAnswerSubmission,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@/types/models';

export type LessonPracticeModeOption = 'mixed' | PracticeMode;

export interface LearningLessonsFilter {
  level?: CefrLevel | '';
  topicId?: number | null;
}

export interface CheckQuizAnswerResult {
  vocabularyId: number;
  correctAnswer: string;
  gradingStatus: 'exact' | 'near_match' | 'phonetic_match' | 'incorrect';
  score: 1 | 0.5 | 0;
  feedbackMessage: string;
}

export const learningApi = {
  async listLessons(filter?: LearningLessonsFilter): Promise<LessonProgressItem[]> {
    const params: Record<string, string | number> = {};
    if (filter?.level) params.level = filter.level;
    if (filter?.topicId) params.topicId = filter.topicId;
    const raw = await httpClient.get<unknown[]>('/learning/lessons', { params });
    return Array.isArray(raw)
      ? raw.map((item) => normalizeLessonProgress(item as Partial<LessonProgressItem>))
      : [];
  },

  async openCard(lessonId: number, vocabularyId: number): Promise<LessonProgressItem> {
    const raw = await httpClient.post<Partial<LessonProgressItem> & { totalWords?: number }>(
      `/learning/lessons/${lessonId}/cards/${vocabularyId}/open`,
    );
    return normalizeLessonProgress(raw, lessonId);
  },

  async startLessonPractice(
    lessonId: number,
    practiceMode: LessonPracticeModeOption = 'mixed',
  ): Promise<QuizAttemptStart> {
    const raw = await httpClient.post<unknown>(`/learning/lessons/${lessonId}/practice/start`, {
      practiceMode,
    });
    return normalizeQuizAttemptStart(raw);
  },

  async switchPracticeMode(
    attemptId: number,
    practiceMode: LessonPracticeModeOption,
    lockedVocabularyIds: number[] = [],
  ): Promise<QuizAttemptStart> {
    const raw = await httpClient.patch<unknown>(`/learning/quizzes/${attemptId}/mode`, {
      practiceMode,
      lockedVocabularyIds,
    });
    return normalizeQuizAttemptStart(raw);
  },

  async checkAnswer(
    attemptId: number,
    vocabularyId: number,
    userAnswer: string | null,
  ): Promise<CheckQuizAnswerResult> {
    return httpClient.post<CheckQuizAnswerResult>(`/learning/quizzes/${attemptId}/check-answer`, {
      vocabularyId,
      userAnswer,
    });
  },

  async submitAttempt(attemptId: number, answers: QuizAnswerSubmission[]): Promise<QuizSubmitResult> {
    const raw = await httpClient.post<unknown>(`/learning/quizzes/${attemptId}/submit`, {
      answers,
    });
    return normalizeQuizSubmitResult(raw);
  },

  async listHistory(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<ActivityHistoryItem>> {
    const query: Record<string, number> = {};
    if (params?.page) query.page = Math.max(1, params.page);
    if (params?.limit) query.limit = Math.max(1, Math.min(100, params.limit));
    const raw = await httpClient.get<unknown>('/learning/history', { params: query });
    return normalizePaginatedData<ActivityHistoryItem>(raw);
  },
};
