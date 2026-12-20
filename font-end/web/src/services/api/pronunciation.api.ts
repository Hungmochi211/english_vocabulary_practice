import { httpClient } from '@/services/api/httpClient';

export interface PronunciationProgressResponse {
  progressMap: Record<string, number>;
  items: Array<{
    soundId: string;
    masteryPct: number;
    correctCount: number;
    wrongCount: number;
    lastPracticedAt: string;
  }>;
}

export interface SoundOutcomePayload {
  soundId: string;
  correct: boolean;
}

export interface SubmitPronunciationAttemptPayload {
  mode?: string;
  correctCount: number;
  totalQuestions: number;
  outcomes: SoundOutcomePayload[];
}

export interface PronunciationAttemptSummary {
  id: number;
  mode: string;
  correctCount: number;
  totalQuestions: number;
  xpEarned: number;
  createdAt: string;
}

export interface PronunciationAiHintPayload {
  drillType: string;
  promptSummary: string;
  focusSound?: string;
  localHint?: string;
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

export interface GeneratedDictationLesson {
  title: string;
  description: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  cefrReasonVi?: string;
  topicLabel: string;
  youtubeId?: string;
  sentences: Array<{
    id: string;
    textEn: string;
    textVi: string;
    focusWord?: string;
    tipVi?: string;
    startSec?: number;
    endSec?: number;
  }>;
}

export interface ImportYouTubeDictationResult {
  status: 'ok' | 'invalid_url' | 'no_captions' | 'ai_error';
  youtubeId?: string;
  captionSource?: 'youtube_auto' | 'user_transcript';
  message?: string;
  lesson?: GeneratedDictationLesson;
}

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

export const pronunciationApi = {
  async getProgress(): Promise<PronunciationProgressResponse> {
    return httpClient.get<PronunciationProgressResponse>('/pronunciation/progress');
  },

  async practiceSound(
    soundId: string,
    delta = 25,
  ): Promise<{ progressMap: Record<string, number> }> {
    return httpClient.post<{ progressMap: Record<string, number> }>(
      `/pronunciation/progress/${encodeURIComponent(soundId)}`,
      { delta },
    );
  },

  async submitAttempt(payload: SubmitPronunciationAttemptPayload): Promise<{
    attempt: PronunciationAttemptSummary;
    progressMap: Record<string, number>;
  }> {
    return httpClient.post<{
      attempt: PronunciationAttemptSummary;
      progressMap: Record<string, number>;
    }>('/pronunciation/attempts', payload);
  },

  async getHistory(limit = 10): Promise<PronunciationAttemptSummary[]> {
    return httpClient.get<PronunciationAttemptSummary[]>('/pronunciation/history', {
      params: { limit },
    });
  },

  async getAiHint(
    payload: PronunciationAiHintPayload,
  ): Promise<{ hint: string; source: 'ai' | 'local' }> {
    return httpClient.post<{ hint: string; source: 'ai' | 'local' }>(
      '/pronunciation/ai-hint',
      payload,
    );
  },

  async generateTopicReflex(
    lessonId: number,
    count = 2,
  ): Promise<{
    questions: Array<{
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
    }>;
    source: 'ai' | 'fallback';
  }> {
    return httpClient.post('/pronunciation/topic-reflex/generate', {
      lessonId,
      count,
    });
  },

  async generateReadingComp(
    lessonId: number,
    count = 1,
  ): Promise<{
    items: GeneratedReadingCompItem[];
    source: 'ai' | 'fallback';
  }> {
    return httpClient.post('/pronunciation/reading-comp/generate', {
      lessonId,
      count,
    });
  },

  async generateDictation(payload: {
    topic: string;
    cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2';
    count?: number;
  }): Promise<{
    lesson: GeneratedDictationLesson | null;
    source: 'ai' | 'fallback';
  }> {
    return httpClient.post('/pronunciation/dictation/generate', payload);
  },

  async importYouTubeDictation(payload: {
    url: string;
    title?: string;
    rawTranscript?: string;
  }): Promise<ImportYouTubeDictationResult> {
    return httpClient.post('/pronunciation/dictation/import-youtube', payload);
  },

  async searchYouTubeVideos(payload: {
    query: string;
    cefrLevel?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
    duration?: 'short' | 'medium';
  }): Promise<SearchYouTubeVideosResult> {
    return httpClient.post('/pronunciation/dictation/search-youtube', payload);
  },

  async generateDictationFromReading(payload: {
    readingText?: string;
    imageBase64?: string;
    imageMimeType?: string;
    title?: string;
    topicLabel?: string;
  }): Promise<{
    status: 'ok' | 'invalid_input' | 'ai_error';
    message?: string;
    extractedText?: string;
    lesson?: GeneratedDictationLesson;
  }> {
    return httpClient.post('/pronunciation/dictation/from-reading', payload);
  },
};
