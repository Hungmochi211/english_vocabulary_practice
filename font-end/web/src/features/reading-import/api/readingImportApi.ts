import { httpClient, rawAxios } from '@/services/api/httpClient';
import type {
  CommitImportRequest,
  CommitImportResponse,
  CreateManualVocabRequest,
  ExportFormat,
  ExtractReadingResponse,
  ImportContentKind,
  LibraryQueryFilters,
  LookupVocabularyRequest,
  LookupVocabularyResponse,
  PersonalLibraryListResponse,
  PersonalPracticeModeOption,
  PersonalVocabularyRow,
  PracticePlanPayload,
  PracticeSessionPayload,
  ReadingImportSetSummary,
  SubmitPracticeAnswerRequest,
  SubmitPracticeAnswerResponse,
  TargetCefrLevel,
  UpdatePersonalVocabRequest,
} from '../types/readingImport.types';

export const readingImportApi = {
  async extractReading(
    file: File,
    targetLevel: TargetCefrLevel = 'B1',
    importKind: ImportContentKind = 'auto',
  ): Promise<ExtractReadingResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('targetLevel', targetLevel);
    formData.append('importKind', importKind);
    return httpClient.post<ExtractReadingResponse>('/reading-import/extract', formData, {
      timeout: 45000,
    });
  },

  async commitImport(payload: CommitImportRequest): Promise<CommitImportResponse> {
    return httpClient.post<CommitImportResponse>('/reading-import/commit', payload);
  },

  async listImportSets(): Promise<ReadingImportSetSummary[]> {
    return httpClient.get<ReadingImportSetSummary[]>('/reading-import/sets');
  },

  async renameImportSet(setId: number, sourceTitle: string): Promise<ReadingImportSetSummary> {
    return httpClient.patch<ReadingImportSetSummary>(`/reading-import/sets/${setId}`, {
      sourceTitle,
    });
  },

  async deleteImportSet(
    setId: number,
    deleteExclusiveWords = false,
  ): Promise<{ deleted: boolean; id: number; deletedWordCount: number }> {
    return httpClient.delete<{ deleted: boolean; id: number; deletedWordCount: number }>(
      `/reading-import/sets/${setId}`,
      { params: { deleteExclusiveWords } },
    );
  },

  async getPracticePlan(setId: number): Promise<PracticePlanPayload> {
    return httpClient.get<PracticePlanPayload>(`/reading-import/sets/${setId}/practice-plan`);
  },

  async listPersonalVocabularies(
    filters: LibraryQueryFilters = {},
  ): Promise<PersonalLibraryListResponse> {
    return httpClient.get<PersonalLibraryListResponse>('/personal-library/vocabularies', {
      params: filters,
    });
  },

  async lookupVocabulary(
    payload: LookupVocabularyRequest,
  ): Promise<LookupVocabularyResponse> {
    return httpClient.post<LookupVocabularyResponse>(
      '/personal-library/vocabularies/lookup',
      payload,
      { timeout: 15000 },
    );
  },

  async createManualVocabulary(
    payload: CreateManualVocabRequest,
  ): Promise<PersonalVocabularyRow> {
    return httpClient.post<PersonalVocabularyRow>(
      '/personal-library/vocabularies',
      payload,
    );
  },

  async updatePersonalVocabulary(
    id: number,
    payload: UpdatePersonalVocabRequest,
  ): Promise<PersonalVocabularyRow> {
    return httpClient.patch<PersonalVocabularyRow>(
      `/personal-library/vocabularies/${id}`,
      payload,
    );
  },

  async deletePersonalVocabulary(id: number): Promise<{ deleted: boolean; id: number }> {
    return httpClient.delete<{ deleted: boolean; id: number }>(
      `/personal-library/vocabularies/${id}`,
    );
  },

  async exportPersonalLibrary(
    format: ExportFormat,
    filters: Omit<LibraryQueryFilters, 'page' | 'limit'> = {},
  ): Promise<{ blob: Blob; filename: string }> {
    const response = await rawAxios.get<Blob>('/personal-library/export', {
      params: { ...filters, format },
      responseType: 'blob',
      timeout: 30000,
    });
    const disposition = String(response.headers['content-disposition'] ?? '');
    const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
    const filename = match?.[1]
      ? decodeURIComponent(match[1])
      : `thu-vien-tu-vung.${format}`;
    return { blob: response.data, filename };
  },

  async createPracticeSession(params: {
    importSetId?: number | null;
    chunkIndex?: number;
    vocabIds?: number[];
    practiceMode?: PersonalPracticeModeOption;
  }): Promise<PracticeSessionPayload> {
    return httpClient.post<PracticeSessionPayload>('/personal-library/practice/session', params);
  },

  async submitPracticeAnswer(
    payload: SubmitPracticeAnswerRequest,
  ): Promise<SubmitPracticeAnswerResponse> {
    return httpClient.post<SubmitPracticeAnswerResponse>(
      '/personal-library/practice/submit',
      payload,
    );
  },
};
