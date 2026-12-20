import { httpClient } from '@/services/api/httpClient';
import type { AiQuotaStatus, CefrLevel } from '@/types/models';

export type CorePartOfSpeech = 'n.' | 'v.' | 'adj.' | 'adv.';
export type PosPracticeMode = 'standard' | 'weakness_drill' | 'homograph_focus';

export interface PosFilterCombinationCount {
  topicId: number;
  cefrLevel: CefrLevel;
  targetPos: CorePartOfSpeech;
  requiresPosLabel: boolean;
  count: number;
}

export interface PosFiltersOverview {
  totalQuestions: number;
  homographQuestions: number;
  sentenceInitialQuestions: number;
  topics: Array<{
    topicId: number;
    code: string;
    name: string;
    nameVi: string;
    questionCount: number;
  }>;
  levels: Array<{
    level: CefrLevel;
    count: number;
  }>;
  partsOfSpeech: Array<{
    partOfSpeech: CorePartOfSpeech;
    count: number;
  }>;
  combinations?: PosFilterCombinationCount[];
}

export interface PublicPosOption {
  label: 'A' | 'B' | 'C' | 'D';
  formId: number;
  displayText: string;
  word: string;
  partOfSpeech: CorePartOfSpeech | null;
  sourceType: 'oxford_3000' | 'extension';
  sourceTag: string;
}

export interface PublicPosQuestion {
  questionId: number;
  questionCode: string;
  wordFamilyId: number;
  rootWord: string;
  coreMeaningVi: string;
  topicId: number;
  topicName: string;
  topicNameVi: string;
  cefrLevel: CefrLevel;
  sentenceTemplate: string;
  grammarClueTag: string | null;
  requiresPosLabel: boolean;
  capitalizeOptions: boolean;
  options: PublicPosOption[];
}

export interface StartPosAttemptPayload {
  topicId?: number;
  cefrLevel?: CefrLevel;
  targetPos?: CorePartOfSpeech;
  mode?: PosPracticeMode;
  count?: number;
}

export interface StartPosAttemptResponse {
  attemptId: number;
  mode: PosPracticeMode;
  status: 'in_progress';
  totalQuestions: number;
  startedAt: string;
  questions: PublicPosQuestion[];
}

export interface FullPosOption {
  label: 'A' | 'B' | 'C' | 'D';
  formId: number;
  word: string;
  displayText: string;
  partOfSpeech: CorePartOfSpeech;
  sourceType: 'oxford_3000' | 'extension';
  sourceTag: string;
  vocabularyId: number | null;
  vietnameseMeaning: string;
  morphologicalSuffix: string | null;
  phonetic: string | null;
  audioUrl: string | null;
}

export interface CheckedPosAnswerResult {
  attemptId?: number;
  questionId: number;
  questionCode: string;
  wordFamilyId: number;
  rootWord: string;
  coreMeaningVi: string;
  sentenceTemplate: string;
  completedSentence: string;
  translationVi: string;
  explanationVi: string;
  grammarClueTag: string | null;
  expectedFormId: number;
  expectedPos: CorePartOfSpeech;
  selectedFormId: number | null;
  selectedPos: CorePartOfSpeech | null;
  isCorrect: boolean;
  hintUsed: boolean;
  responseTimeMs: number;
  options: FullPosOption[];
}

export interface SubmitPosAttemptResponse {
  attemptId: number;
  status: 'submitted';
  totalQuestions: number;
  correctCount: number;
  scorePercentage: number;
  sm2Modified: boolean;
  submittedAt: string;
  streak: {
    currentStreak: number;
    longestStreak: number;
    streakQualified: boolean;
  } | null;
  results: CheckedPosAnswerResult[];
}

export interface PosConfusionMatrix {
  totalAnswered: number;
  totalCorrect: number;
  overallAccuracyPercentage: number;
  matrix: Record<CorePartOfSpeech, Record<CorePartOfSpeech, number>>;
  accuracyByPos: Array<{
    partOfSpeech: CorePartOfSpeech;
    total: number;
    correct: number;
    accuracyPercentage: number;
  }>;
  topConfusedPairs: Array<{
    expectedPos: CorePartOfSpeech;
    selectedPos: CorePartOfSpeech;
    count: number;
  }>;
  weakGrammarClues: Array<{
    grammarClueTag: string;
    total: number;
    wrongCount: number;
    accuracyPercentage: number;
  }>;
}

export interface PosHistoryItem {
  attemptId: number;
  topicId: number | null;
  topicName: string | null;
  topicNameVi: string | null;
  cefrLevel: CefrLevel | null;
  targetPos: CorePartOfSpeech | null;
  mode: PosPracticeMode;
  status: 'in_progress' | 'submitted';
  totalQuestions: number;
  answeredCount?: number;
  correctCount: number;
  scorePercentage: number;
  startedAt: string;
  submittedAt: string | null;
}

export interface InProgressPosAttempt {
  attemptId: number;
  topicId: number | null;
  topicName: string | null;
  topicNameVi: string | null;
  cefrLevel: CefrLevel | null;
  targetPos: CorePartOfSpeech | null;
  mode: PosPracticeMode;
  status: 'in_progress';
  totalQuestions: number;
  answeredCount: number;
  startedAt: string;
}

export interface ResumePosAttemptResponse {
  attemptId: number;
  mode: PosPracticeMode;
  status: 'in_progress';
  totalQuestions: number;
  answeredCount: number;
  nextQuestionIndex: number;
  startedAt: string;
  questions: PublicPosQuestion[];
  checkedResults: CheckedPosAnswerResult[];
}

export interface SocraticHintResponse {
  questionId: number;
  tier: 1 | 2;
  cached: boolean;
  fallbackMode?: boolean;
  hint: {
    tier: 1 | 2;
    syntacticClue: string;
    socraticQuestion: string;
    suffixTip: string | null;
  };
  quota: AiQuotaStatus;
}

export interface ExplainMistakeResponse {
  questionId: number;
  selectedFormId: number;
  expectedFormId: number;
  cached: boolean;
  fallbackMode?: boolean;
  diagnosis: {
    whySelectedWrong: string;
    correctRuleFormula: string;
    exampleWithSelectedWord: {
      en: string;
      vi: string;
    };
  };
  quota: AiQuotaStatus;
}

export interface WordFamilyMapResponse {
  wordFamilyId: number;
  rootWord: string;
  cached: boolean;
  fallbackMode?: boolean;
  familyMap: {
    rootAnalysis: string;
    formsBreakdown: Array<{
      partOfSpeech: CorePartOfSpeech;
      word: string;
      pattern: string;
      meaningVi: string;
    }>;
    nuanceWarnings: string[];
  };
  quota: AiQuotaStatus;
}

export const posPracticeApi = {
  getFilters(): Promise<PosFiltersOverview> {
    return httpClient.get<PosFiltersOverview>('/pos-practice/filters');
  },

  startAttempt(payload: StartPosAttemptPayload): Promise<StartPosAttemptResponse> {
    return httpClient.post<StartPosAttemptResponse>('/pos-practice/attempts/start', payload);
  },

  getInProgressAttempts(): Promise<InProgressPosAttempt[]> {
    return httpClient.get<InProgressPosAttempt[]>('/pos-practice/attempts/in-progress');
  },

  getAttemptForResume(attemptId: number): Promise<ResumePosAttemptResponse> {
    return httpClient.get<ResumePosAttemptResponse>(`/pos-practice/attempts/${attemptId}`);
  },

  discardInProgressAttempt(attemptId: number): Promise<{ deleted: boolean; attemptId: number }> {
    return httpClient.delete<{ deleted: boolean; attemptId: number }>(
      `/pos-practice/attempts/${attemptId}`,
    );
  },

  checkAnswer(
    attemptId: number,
    payload: {
      questionId: number;
      selectedFormId: number;
      hintUsed?: boolean;
      responseTimeMs: number;
    },
  ): Promise<CheckedPosAnswerResult> {
    return httpClient.post<CheckedPosAnswerResult>(
      `/pos-practice/attempts/${attemptId}/check-answer`,
      payload,
    );
  },

  submitAttempt(
    attemptId: number,
    answers: Array<{
      questionId: number;
      selectedFormId?: number | null;
      hintUsed?: boolean;
      responseTimeMs: number;
    }> = [],
  ): Promise<SubmitPosAttemptResponse> {
    return httpClient.post<SubmitPosAttemptResponse>(
      `/pos-practice/attempts/${attemptId}/submit`,
      { answers },
    );
  },

  getConfusionMatrix(): Promise<PosConfusionMatrix> {
    return httpClient.get<PosConfusionMatrix>('/pos-practice/confusion-matrix');
  },

  getHistory(limit = 10): Promise<PosHistoryItem[]> {
    return httpClient.get<PosHistoryItem[]>('/pos-practice/history', {
      params: { limit },
    });
  },

  getAiHint(questionId: number, tier: 1 | 2 = 1): Promise<SocraticHintResponse> {
    return httpClient.post<SocraticHintResponse>(
      `/pos-practice/questions/${questionId}/ai-hint`,
      { tier },
    );
  },

  explainMistake(questionId: number, selectedFormId: number): Promise<ExplainMistakeResponse> {
    return httpClient.post<ExplainMistakeResponse>(
      `/pos-practice/questions/${questionId}/ai-explain-mistake`,
      { selectedFormId },
    );
  },

  getWordFamilyMap(wordFamilyId: number): Promise<WordFamilyMapResponse> {
    return httpClient.post<WordFamilyMapResponse>(
      `/pos-practice/word-families/${wordFamilyId}/ai-map`,
      {},
    );
  },
};
