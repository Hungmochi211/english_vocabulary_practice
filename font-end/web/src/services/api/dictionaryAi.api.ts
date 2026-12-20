import { httpClient } from '@/services/api/httpClient';
import type { AiQuotaStatus, CefrLevel, WordSourceType } from '@/types/models';

export type ExtendedVocabContextType =
  | 'pos_cloze'
  | 'ai_chat'
  | 'ai_explanation'
  | 'review_example'
  | 'dictionary';

export type ResolveWordResolution =
  | 'oxford_hit'
  | 'extended_hit'
  | 'alias_matched'
  | 'created_by_ai'
  | 'skipped'
  | 'ai_unavailable';

export interface ResolveWordPayload {
  word: string;
  contextSentence?: string;
  sourceContextType: ExtendedVocabContextType;
  hintTopicId?: number;
  hasBlank?: boolean;
}

export interface ResolvedVocabEntry {
  id: number;
  word: string;
  sourceType: WordSourceType;
  cefrLevel: CefrLevel;
  estimatedCefr: string | null;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  exampleEn: string;
  exampleVi: string;
  topicId: number;
  topicName: string | null;
  topicNameVi: string | null;
  audioUrl: string | null;
  verificationStatus: 'pending_review' | 'verified' | null;
}

export interface ResolveWordResponse {
  resolution: ResolveWordResolution;
  surfaceWord: string;
  aliasFrom: string | null;
  skipReason: string | null;
  contextualNoteVi: string | null;
  cached: boolean;
  fallbackMode: boolean;
  entry: ResolvedVocabEntry | null;
  quota: AiQuotaStatus | null;
}

export const dictionaryAiApi = {
  resolveWord(payload: ResolveWordPayload): Promise<ResolveWordResponse> {
    return httpClient.post<ResolveWordResponse>('/dictionary/resolve-word', payload);
  },

  saveExtendedWord(extendedVocabularyId: number): Promise<unknown> {
    return httpClient.post(`/dictionary/extended/${extendedVocabularyId}/save`);
  },

  unsaveExtendedWord(extendedVocabularyId: number): Promise<null> {
    return httpClient.delete<null>(`/dictionary/extended/${extendedVocabularyId}/save`);
  },
};

