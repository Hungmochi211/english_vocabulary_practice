import { HttpStatus, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AiChatService } from '../../src/modules/ai-chat/services/ai-chat.service';
import { AiGuardrailService } from '../../src/modules/ai-chat/services/ai-guardrail.service';
import { AiQuotaService } from '../../src/modules/ai-chat/services/ai-quota.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';
import { AiChatCompletionInput } from '../../src/modules/ai-chat/providers/ai-provider.interface';

class InMemoryRedisMock {
  private kv = new Map<string, { value: string; ttl: number }>();

  async get(key: string): Promise<string | null> {
    return this.kv.get(key)?.value ?? null;
  }

  async incr(key: string): Promise<number> {
    const next = Number(this.kv.get(key)?.value ?? '0') + 1;
    this.kv.set(key, { value: String(next), ttl: this.kv.get(key)?.ttl ?? -1 });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const item = this.kv.get(key);
    if (!item) return 0;
    item.ttl = seconds;
    return 1;
  }

  async ttl(key: string): Promise<number> {
    return this.kv.get(key)?.ttl ?? -2;
  }
}

describe('AiChatService Unit Tests (T034 — Orchestration, Ownership, Quota & Guardrails)', () => {
  let redis: InMemoryRedisMock;
  let mockAi: MockAiProvider;
  let toolsStub: {
    lookupVocabulary: jest.Mock;
    getUserStudyStatus: jest.Mock;
    generateQuickQuiz: jest.Mock;
  };
  let dataSourceStub: { query: jest.Mock };
  let service: AiChatService;

  const ownedConv = {
    id: 1,
    title: 'Hội thoại từ vựng mới',
    createdAt: new Date('2026-12-17T10:00:00Z'),
    updatedAt: new Date('2026-12-17T10:00:00Z'),
  };

  beforeEach(() => {
    redis = new InMemoryRedisMock();
    mockAi = new MockAiProvider();
    toolsStub = {
      lookupVocabulary: jest.fn(async () => ({
        query: 'close',
        mode: 'exact',
        inOxford3000: true,
        usedVectorRag: false,
        items: [
          {
            vocabularyId: 10,
            word: 'close',
            cefrLevel: 'A2',
            partOfSpeech: 'adj.',
            phonetic: '/kləʊs/',
            vietnameseMeaning: 'gần',
            exampleEn: 'Stay close.',
            exampleVi: 'Ở gần nhé.',
            audioUrl: null,
          },
        ],
        note: null,
      })),
      getUserStudyStatus: jest.fn(async (userId: number) => ({
        userId,
        currentStreak: 4,
        dueReviewsCount: 12,
      })),
      generateQuickQuiz: jest.fn(async () => ({
        practiceOnly: true,
        actualCount: 5,
        questions: [],
      })),
    };

    dataSourceStub = {
      query: jest.fn(),
    };

    service = new AiChatService(
      dataSourceStub as any,
      mockAi,
      toolsStub as any,
      new AiQuotaService(redis as any),
      new AiGuardrailService(),
    );
  });

  function mockPersistPair(title = "Giải thích từ 'close'") {
    // INSERT user msg
    dataSourceStub.query.mockResolvedValueOnce([
      {
        id: 101,
        sender: 'user',
        content: title,
        relatedVocabularyId: null,
        feedbackType: 'general',
        toolCalls: null,
        createdAt: new Date('2026-12-17T10:01:00Z'),
      },
    ]);
    // INSERT assistant msg
    dataSourceStub.query.mockResolvedValueOnce([
      {
        id: 102,
        sender: 'assistant',
        content: 'Phản hồi AI',
        relatedVocabularyId: null,
        feedbackType: 'explanation',
        toolCalls: { toolsUsed: ['lookup_vocabulary'], detectedWords: [{ word: 'close', partOfSpeech: 'adj.', cefrLevel: 'A2', phonetic: '/kləʊs/', vietnameseMeaning: 'gần', vocabularyId: 10, audioUrl: null, exampleEn: 'Stay close.', exampleVi: 'Ở gần nhé.' }] },
        createdAt: new Date('2026-12-17T10:01:01Z'),
      },
    ]);
    // UPDATE chat_conversations
    dataSourceStub.query.mockResolvedValueOnce([
      {
        id: 1,
        title,
        messageCount: 2,
        createdAt: ownedConv.createdAt,
        updatedAt: new Date('2026-12-17T10:01:01Z'),
      },
    ]);
  }

  it('Blocks non-owner from viewing or sending message to another learner conversation (404)', async () => {
    dataSourceStub.query.mockResolvedValueOnce([]);
    await expect(service.getConversationDetail(999, 1)).rejects.toThrow(NotFoundException);
  });

  it('Hard-caps tool calls at MAX_TOOL_CALLS_PER_TURN = 3 and deducts daily quota ONLY ONCE per turn', async () => {
    // 1. Ownership check
    dataSourceStub.query.mockResolvedValueOnce([ownedConv]);
    // 2. Recent history
    dataSourceStub.query.mockResolvedValueOnce([]);
    // 3-5. Persist pair
    mockPersistPair('Xem tiến độ và tạo quiz');

    let step = 0;
    mockAi.customChatHandler = async (_input: AiChatCompletionInput) => {
      step += 1;
      if (step === 1) {
        return {
          toolCalls: [
            { name: 'get_user_study_status', args: {} },
            { name: 'generate_quick_quiz', args: { count: 5 } },
            { name: 'lookup_vocabulary', args: { query: 'close', mode: 'exact' } },
            { name: 'lookup_vocabulary', args: { query: 'visit', mode: 'exact' } }, // 4th -> MUST be dropped
          ],
          tokensUsed: 60,
        };
      }
      return { text: 'Tổng hợp xong!', tokensUsed: 90 };
    };

    const res = await service.sendMessage(10, 1, { content: 'Xem tiến độ và tạo quiz' });

    expect(toolsStub.getUserStudyStatus).toHaveBeenCalledTimes(1);
    expect(toolsStub.getUserStudyStatus).toHaveBeenCalledWith(10);
    expect(toolsStub.generateQuickQuiz).toHaveBeenCalledTimes(1);
    expect(toolsStub.lookupVocabulary).toHaveBeenCalledTimes(1); // 4th call dropped
    expect(res.quota.dailyUsed).toBe(1); // Only 1 daily quota deducted for entire multi-tool turn
  });

  it('Refuses off-topic & prompt injection without calling Gemini or consuming daily quota', async () => {
    dataSourceStub.query.mockResolvedValueOnce([ownedConv]);
    mockPersistPair('Viết code hack wifi');

    const res = await service.sendMessage(10, 1, { content: 'Viết code hack wifi' });
    expect(mockAi.chatCalls).toBe(0);
    expect(res.quota.dailyUsed).toBe(0);
  });

  it('Does NOT deduct daily quota when Gemini throws 503 outage error', async () => {
    dataSourceStub.query.mockResolvedValueOnce([ownedConv]);
    dataSourceStub.query.mockResolvedValueOnce([]); // history
    mockAi.failNextWithUnavailable = true;

    await expect(
      service.sendMessage(10, 1, { content: 'Giải thích từ peaceful' }),
    ).rejects.toThrow(ServiceUnavailableException);

    const quota = await new AiQuotaService(redis as any).getQuotaStatus(10);
    expect(quota.dailyUsed).toBe(0);
  });

  it('Enforces 5 requests/minute anti-spam limit (6th throws 429)', async () => {
    for (let i = 0; i < 5; i++) {
      dataSourceStub.query.mockResolvedValueOnce([ownedConv]);
      mockPersistPair('Viết code hack wifi');
      await service.sendMessage(55, 1, { content: 'Viết code hack wifi' });
    }
    dataSourceStub.query.mockResolvedValueOnce([ownedConv]);
    await expect(
      service.sendMessage(55, 1, { content: 'Hỏi lần 6' }),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
  });
});
