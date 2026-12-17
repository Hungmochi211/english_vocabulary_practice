import {
  aiChatApi,
  type ServerAiChatMessage,
  type ServerConversationDetail,
  type ServerConversationSummary,
} from '@/services/api/aiChat.api';
import type {
  AiChatMessage,
  AiConversation,
  AiQuotaStatus,
} from '@/types/models';

export const AI_CONVERSATIONS_STORAGE_KEY = 'lexitag:v1:ai-conversations';

export interface AiMessageReply {
  conversation: AiConversation;
  userMessage: AiChatMessage;
  assistantMessage: AiChatMessage;
  quota?: AiQuotaStatus;
}

const WELCOME_MESSAGE: AiChatMessage = {
  id: 'welcome-static',
  role: 'assistant',
  content:
    'Xin chào! Mình là Trợ lý AI LexiTag (Oxford 3000). Bạn có thể hỏi nghĩa đa từ loại, tra từ theo âm Việt hóa ("vi zít"), xem tiến độ ôn tập cá nhân hoặc yêu cầu tạo Quick Quiz tối đa 10 câu nhé!',
  detectedWords: [],
  wordCards: [],
  toolsUsed: [],
  createdAt: new Date(0).toISOString(),
};

function mapServerMessage(msg: ServerAiChatMessage): AiChatMessage {
  const cards = Array.isArray(msg.detectedWords) ? msg.detectedWords : [];
  const uniqueWords = Array.from(new Set(cards.map((c) => c.word)));
  return {
    id: String(msg.id),
    role: msg.role,
    content: msg.content,
    feedbackType: msg.feedbackType,
    detectedWords: uniqueWords,
    wordCards: cards,
    toolsUsed: Array.isArray(msg.toolsUsed) ? msg.toolsUsed : [],
    createdAt: msg.createdAt,
  };
}

function mapSummaryToConversation(summary: ServerConversationSummary): AiConversation {
  return {
    id: String(summary.id),
    title: summary.title,
    messageCount: summary.messageCount,
    updatedAt: summary.updatedAt,
    messages: [],
  };
}

function mapDetailToConversation(detail: ServerConversationDetail): AiConversation {
  const mapped = detail.messages.map(mapServerMessage);
  return {
    id: String(detail.id),
    title: detail.title,
    messageCount: mapped.length,
    updatedAt: detail.updatedAt,
    messages: mapped.length > 0 ? mapped : [{ ...WELCOME_MESSAGE, createdAt: detail.createdAt }],
  };
}

export const aiTutorAdapter = {
  async getQuota(): Promise<AiQuotaStatus | null> {
    try {
      return await aiChatApi.getQuota();
    } catch {
      return null;
    }
  },

  async listConversations(): Promise<AiConversation[]> {
    const summaries = await aiChatApi.listConversations();
    if (summaries.length === 0) {
      const created = await aiChatApi.createConversation();
      return [mapDetailToConversation(created)];
    }

    const firstDetail = await aiChatApi.getConversationDetail(summaries[0].id);
    return [
      mapDetailToConversation(firstDetail),
      ...summaries.slice(1).map(mapSummaryToConversation),
    ];
  },

  async getConversation(conversationId: string): Promise<AiConversation> {
    const detail = await aiChatApi.getConversationDetail(Number(conversationId));
    return mapDetailToConversation(detail);
  },

  async createConversation(title?: string): Promise<AiConversation> {
    const created = await aiChatApi.createConversation(title);
    return mapDetailToConversation(created);
  },

  async sendMessage(
    conversationId: string,
    prompt: string,
    relatedVocabularyId?: number | null,
  ): Promise<AiMessageReply> {
    const numericId = Number(conversationId);
    const res = await aiChatApi.sendMessage(numericId, prompt.trim(), relatedVocabularyId);
    const detail = await aiChatApi.getConversationDetail(res.conversation.id);

    return {
      conversation: mapDetailToConversation(detail),
      userMessage: mapServerMessage(res.userMessage),
      assistantMessage: mapServerMessage(res.assistantMessage),
      quota: res.quota,
    };
  },

  async deleteConversation(conversationId: string): Promise<void> {
    await aiChatApi.deleteConversation(Number(conversationId));
  },
};
