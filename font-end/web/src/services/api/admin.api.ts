import { ApiError, getStoredSession, httpClient, rawAxios } from '@/services/api/httpClient';
import {
  normalizeAdminSystemStats,
  normalizeAdminUserRow,
  normalizeAuditLogEntry,
  normalizePaginatedData,
} from '@/services/api/normalizers';
import type {
  AdminAnalyticsReport,
  AdminCreateUserPayload,
  AdminExportFormat,
  AdminLessonPayload,
  AdminLessonRow,
  AdminReportType,
  AdminSystemStats,
  AdminUserRow,
  AdminVocabularyPayload,
  AuditLogEntry,
  CefrLevel,
  PaginatedData,
  VocabularyItem,
} from '@/types/models';

export const adminApi = {
  async getSystemStats(): Promise<AdminSystemStats> {
    const raw = await httpClient.get<unknown>('/admin/stats');
    return normalizeAdminSystemStats(raw);
  },

  async listUsers(params?: {
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<AdminUserRow>> {
    const query: Record<string, string | number> = {};
    if (params?.q?.trim()) query.q = params.q.trim();
    if (params?.page) query.page = params.page;
    if (params?.limit) query.limit = Math.max(1, Math.min(100, params.limit));
    const raw = await httpClient.get<unknown>('/admin/users', { params: query });
    return normalizePaginatedData(raw, normalizeAdminUserRow);
  },

  updateUserStatus(userId: number, isActive: boolean): Promise<AdminUserRow | null> {
    return httpClient.patch<AdminUserRow | null>(`/admin/users/${userId}/status`, { isActive });
  },

  createUser(payload: AdminCreateUserPayload): Promise<AdminUserRow> {
    return httpClient.post<AdminUserRow>('/admin/users', payload);
  },

  resetUserPassword(
    userId: number,
    newPassword: string,
  ): Promise<{ userId: number; email: string; sessionsRevoked: boolean }> {
    return httpClient.post(`/admin/users/${userId}/reset-password`, { newPassword });
  },

  async listAuditLogs(params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<AuditLogEntry>> {
    const query: Record<string, number> = {};
    if (params?.page) query.page = params.page;
    if (params?.limit) query.limit = Math.max(1, Math.min(100, params.limit));
    const raw = await httpClient.get<unknown>('/admin/audit-logs', { params: query });
    return normalizePaginatedData(raw, normalizeAuditLogEntry);
  },

  // ==================== VOCABULARIES CRUD ====================

  async listVocabularies(params?: {
    q?: string;
    level?: CefrLevel | '';
    topicId?: number | null;
    partOfSpeech?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<VocabularyItem>> {
    const query: Record<string, string | number> = {};
    if (params?.q?.trim()) query.q = params.q.trim();
    if (params?.level) query.level = params.level;
    if (params?.topicId) query.topicId = params.topicId;
    if (params?.partOfSpeech) query.partOfSpeech = params.partOfSpeech;
    if (params?.page) query.page = params.page;
    if (params?.limit) query.limit = Math.max(1, Math.min(100, params.limit));
    const raw = await httpClient.get<unknown>('/admin/vocabularies', { params: query });
    return normalizePaginatedData<VocabularyItem>(raw);
  },

  createVocabulary(payload: AdminVocabularyPayload): Promise<VocabularyItem> {
    return httpClient.post<VocabularyItem>('/admin/vocabularies', payload);
  },

  updateVocabulary(vocabId: number, payload: Partial<AdminVocabularyPayload>): Promise<VocabularyItem> {
    return httpClient.patch<VocabularyItem>(`/admin/vocabularies/${vocabId}`, payload);
  },

  deleteVocabulary(vocabId: number): Promise<{ deletedId: number }> {
    return httpClient.delete<{ deletedId: number }>(`/admin/vocabularies/${vocabId}`);
  },

  // ==================== LESSONS CRUD ====================

  async listLessons(params?: {
    q?: string;
    level?: CefrLevel | '';
    topicId?: number | null;
    page?: number;
    limit?: number;
  }): Promise<PaginatedData<AdminLessonRow>> {
    const query: Record<string, string | number> = {};
    if (params?.q?.trim()) query.q = params.q.trim();
    if (params?.level) query.level = params.level;
    if (params?.topicId) query.topicId = params.topicId;
    if (params?.page) query.page = params.page;
    if (params?.limit) query.limit = Math.max(1, Math.min(100, params.limit));
    const raw = await httpClient.get<unknown>('/admin/lessons', { params: query });
    return normalizePaginatedData<AdminLessonRow>(raw);
  },

  createLesson(payload: AdminLessonPayload): Promise<AdminLessonRow> {
    return httpClient.post<AdminLessonRow>('/admin/lessons', payload);
  },

  updateLesson(lessonId: number, payload: Partial<AdminLessonPayload>): Promise<AdminLessonRow> {
    return httpClient.patch<AdminLessonRow>(`/admin/lessons/${lessonId}`, payload);
  },

  deleteLesson(lessonId: number): Promise<{ deletedId: number }> {
    return httpClient.delete<{ deletedId: number }>(`/admin/lessons/${lessonId}`);
  },

  addVocabularyToLesson(lessonId: number, vocabularyId: number): Promise<{
    lessonId: number;
    vocabularyId: number;
    orderInLesson: number;
    wordCount: number;
  }> {
    return httpClient.post(`/admin/lessons/${lessonId}/vocabularies`, { vocabularyId });
  },

  removeVocabularyFromLesson(lessonId: number, vocabularyId: number): Promise<{
    lessonId: number;
    vocabularyId: number;
    wordCount: number;
  }> {
    return httpClient.delete(`/admin/lessons/${lessonId}/vocabularies/${vocabularyId}`);
  },

  // ==================== ANALYTICS & EXPORT ====================

  getAnalytics(params?: { from?: string; to?: string }): Promise<AdminAnalyticsReport> {
    const query: Record<string, string> = {};
    if (params?.from) query.from = params.from;
    if (params?.to) query.to = params.to;
    return httpClient.get<AdminAnalyticsReport>('/admin/reports/analytics', { params: query });
  },

  async downloadReport(params: {
    type: AdminReportType;
    format: AdminExportFormat;
    from?: string;
    to?: string;
  }): Promise<string> {
    const session = getStoredSession();
    const query: Record<string, string> = {
      type: params.type,
      format: params.format,
    };
    if (params.from) query.from = params.from;
    if (params.to) query.to = params.to;

    try {
      const response = await rawAxios.get<Blob>('/admin/reports/export', {
        params: query,
        responseType: 'blob',
        headers: session?.accessToken
          ? { Authorization: `Bearer ${session.accessToken}` }
          : undefined,
      });

      const disposition = String(response.headers?.['content-disposition'] || '');
      const match = disposition.match(/filename="?([^";]+)"?/i);
      const filename =
        match?.[1] ||
        `lexitag-report-${params.type}-${params.from || 'recent'}.${params.format}`;

      const blobUrl = window.URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
      return filename;
    } catch {
      throw new ApiError(500, 'EXPORT_FAILED', 'Không thể xuất file báo cáo lúc này.');
    }
  },
};
