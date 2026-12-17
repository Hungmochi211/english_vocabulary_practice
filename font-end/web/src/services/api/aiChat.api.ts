import { httpClient } from '@/services/api/httpClient';
import type {
  AiQuotaStatus,
  DetectedWordCard,
  PhoneticLookupResult,
} from '@/types/models';

export interface ServerAiChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  feedbackType: string;
  relatedVocabularyId: number | null;
  detectedWords: DetectedWordCard[];
  toolsUsed: string[];
  createdAt: string;
}

export interface ServerConversationSummary {
  id: number;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServerConversationDetail {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ServerAiChatMessage[];
}

export interface ServerSendMessageResponse {
  conversation: ServerConversationSummary;
  userMessage: ServerAiChatMessage;
  assistantMessage: ServerAiChatMessage;
  quota: AiQuotaStatus;
}

export const aiChatApi = {
  async getQuota(): Promise<AiQuotaStatus> {
    return httpClient.get<AiQuotaStatus>('/ai-chat/quota');
  },

  async phoneticLookup(query: string): Promise<PhoneticLookupResult> {
    return httpClient.post<PhoneticLookupResult>('/ai-chat/phonetic-lookup', {
      query: query.trim(),
    });
  },

  async listConversations(): Promise<ServerConversationSummary[]> {
    return httpClient.get<ServerConversationSummary[]>('/ai-chat/conversations');
  },

  async createConversation(title?: string): Promise<ServerConversationDetail> {
    return httpClient.post<ServerConversationDetail>(
      '/ai-chat/conversations',
      title ? { title } : {},
    );
  },

  async getConversationDetail(conversationId: number): Promise<ServerConversationDetail> {
    return httpClient.get<ServerConversationDetail>(`/ai-chat/conversations/${conversationId}`);
  },

  async deleteConversation(conversationId: number): Promise<{ deleted: boolean; id: number }> {
    return httpClient.delete<{ deleted: boolean; id: number }>(
      `/ai-chat/conversations/${conversationId}`,
    );
  },

  async sendMessage(
    conversationId: number,
    content: string,
    relatedVocabularyId?: number | null,
  ): Promise<ServerSendMessageResponse> {
    return httpClient.post<ServerSendMessageResponse>(
      `/ai-chat/conversations/${conversationId}/messages`,
      {
        content: content.trim(),
        ...(relatedVocabularyId ? { relatedVocabularyId } : {}),
      },
    );
  },
};
