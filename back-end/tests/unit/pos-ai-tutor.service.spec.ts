import { BadRequestException } from '@nestjs/common';
import {
  PosAiTutorService,
  sanitizeSocraticHintNoAnswerLeak,
} from '../../src/modules/pos-practice/pos-ai-tutor.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('PosAiTutorService (005-contextual-topic-review — US3)', () => {
  let mockAi: MockAiProvider;
  let dataSourceStub: { query: jest.Mock };
  let redisMap: Map<string, string>;
  let redisStub: { get: jest.Mock; set: jest.Mock };
  let quotaStub: {
    consumeMinuteLimit: jest.Mock;
    assertDailyQuotaAvailable: jest.Mock;
    consumeDailyQuota: jest.Mock;
    getQuotaStatus: jest.Mock;
  };
  let service: PosAiTutorService;

  const sampleQuestion = {
    questionId: 1,
    questionCode: 'POS-001',
    wordFamilyId: 1,
    rootWord: 'predict',
    coreMeaningVi: 'dự đoán',
    expectedFormId: 101,
    expectedPos: 'n.',
    cefrLevel: 'A2',
    topicName: 'Academic & Education',
    sentenceTemplate: 'The weather bureau made an accurate _____ about the approaching storm.',
    completedSentence: 'The weather bureau made an accurate prediction about the approaching storm.',
    translationVi: 'Cơ quan khí tượng đã đưa ra một dự đoán chính xác về cơn bão đang đến gần.',
    explanationVi: "Sau mạo từ 'an' và tính từ 'accurate' cần một danh từ (n.).",
    grammarClueTag: 'det_adj_NOUN',
    requiresPosLabel: false,
  };

  const sampleForms = [
    { id: 101, partOfSpeech: 'n.', word: 'prediction', vietnameseMeaning: 'sự dự đoán', sourceTag: 'OX B1', morphologicalSuffix: '-tion', phonetic: '/prɪˈdɪkʃn/' },
    { id: 102, partOfSpeech: 'v.', word: 'predict', vietnameseMeaning: 'dự đoán', sourceTag: 'OX A2', morphologicalSuffix: 'zero_derivation', phonetic: '/prɪˈdɪkt/' },
    { id: 103, partOfSpeech: 'adj.', word: 'predictable', vietnameseMeaning: 'có thể dự đoán được', sourceTag: '+ext', morphologicalSuffix: '-able', phonetic: null },
    { id: 104, partOfSpeech: 'adv.', word: 'predictably', vietnameseMeaning: 'một cách dễ đoán', sourceTag: '+ext', morphologicalSuffix: '-ably/-ibly', phonetic: null },
  ];

  beforeEach(() => {
    mockAi = new MockAiProvider();
    dataSourceStub = { query: jest.fn() };
    redisMap = new Map<string, string>();
    redisStub = {
      get: jest.fn(async (key: string) => redisMap.get(key) ?? null),
      set: jest.fn(async (key: string, val: string) => {
        redisMap.set(key, val);
        return 'OK';
      }),
    };
    quotaStub = {
      consumeMinuteLimit: jest.fn().mockResolvedValue(1),
      assertDailyQuotaAvailable: jest.fn().mockResolvedValue(undefined),
      consumeDailyQuota: jest.fn().mockResolvedValue(1),
      getQuotaStatus: jest.fn().mockResolvedValue({
        dailyUsed: 1,
        dailyLimit: 30,
        dailyRemaining: 29,
        minuteUsed: 1,
        minuteLimit: 5,
        resetAtUtc7: '2026-12-19T23:59:59+07:00',
      }),
    };

    service = new PosAiTutorService(
      dataSourceStub as any,
      redisStub as any,
      mockAi,
      quotaStub as any,
    );
  });

  describe('sanitizeSocraticHintNoAnswerLeak guardrail', () => {
    it('US3-AS1: redacts leaked target word from Socratic hint', () => {
      const sanitized = sanitizeSocraticHintNoAnswerLeak(
        {
          tier: 1,
          syntacticClue: 'Sau "an accurate", bạn cần dùng prediction là danh từ.',
          socraticQuestion: 'Bạn có thấy Prediction hợp với vị trí này không?',
          suffixTip: null,
        },
        'prediction',
        false,
      );

      expect(sanitized.syntacticClue).not.toMatch(/\bprediction\b/i);
      expect(sanitized.syntacticClue).toContain('[...]');
      expect(sanitized.socraticQuestion).not.toMatch(/\bprediction\b/i);
    });
  });

  describe('getSocraticHint', () => {
    it('US3-AS1 & AS4: calls LLM once on miss, redacts leak, caches 30 days, and skips LLM + daily quota on hit', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);

      mockAi.customChatHandler = async () => ({
        text: JSON.stringify({
          syntacticClue: 'Nhìn cụm "an accurate _____", đừng chọn prediction vội mà xét vị trí sau tính từ.',
          socraticQuestion: 'Sau mạo từ và tính từ, bạn cần từ loại nào?',
          suffixTip: null,
        }),
        tokensUsed: 90,
      });

      // 1st call -> cache miss
      const first = await service.getSocraticHint(10, 1, 1);
      expect(first.cached).toBe(false);
      expect(first.hint.syntacticClue).not.toMatch(/\bprediction\b/i);
      expect(mockAi.chatCalls).toBe(1);
      expect(quotaStub.consumeDailyQuota).toHaveBeenCalledTimes(1);
      expect(redisStub.set).toHaveBeenCalledWith(
        'ai:pos:hint:1:1',
        expect.any(String),
        'EX',
        2592000,
      );

      // 2nd call by another learner -> Redis cache hit (0 LLM calls, 0 daily quota deducted)
      const second = await service.getSocraticHint(22, 1, 1);
      expect(second.cached).toBe(true);
      expect(second.hint).toEqual(first.hint);
      expect(mockAi.chatCalls).toBe(1);
      expect(quotaStub.consumeDailyQuota).toHaveBeenCalledTimes(1);
      expect(quotaStub.consumeMinuteLimit).toHaveBeenCalledTimes(2);
    });

    it('degrades gracefully to PostgreSQL-grounded fallback without deducting daily quota or caching when LLM is 503', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);
      mockAi.failNextWithUnavailable = true;

      const res = await service.getSocraticHint(10, 1, 2);
      expect(res.fallbackMode).toBe(true);
      expect(res.cached).toBe(false);
      expect(res.hint.syntacticClue.length).toBeGreaterThan(10);
      expect(res.hint.suffixTip).toBeTruthy();
      expect(quotaStub.consumeDailyQuota).toHaveBeenCalledTimes(0);
      expect(redisStub.set).toHaveBeenCalledTimes(0);
    });
  });

  describe('explainMistake', () => {
    it('US3-AS2: returns structured 3-part contrastive mistake diagnosis and caches in Redis', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);

      mockAi.customChatHandler = async () => ({
        text: JSON.stringify({
          whySelectedWrong: 'predictable là tính từ nên không thể đứng cuối cụm danh từ "an accurate _____".',
          correctRuleFormula: 'a/an + adj. + [NOUN]',
          exampleWithSelectedWord: {
            en: 'The ending of the movie was very predictable.',
            vi: 'Cái kết của bộ phim rất dễ đoán.',
          },
        }),
        tokensUsed: 110,
      });

      const res = await service.explainMistake(10, 1, 103);
      expect(res.cached).toBe(false);
      expect(res.expectedFormId).toBe(101);
      expect(res.selectedFormId).toBe(103);
      expect(res.diagnosis.correctRuleFormula).toContain('NOUN');
      expect(res.diagnosis.exampleWithSelectedWord.en).toContain('predictable');
      expect(quotaStub.consumeDailyQuota).toHaveBeenCalledTimes(1);

      // Cache hit check
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);
      const cachedRes = await service.explainMistake(11, 1, 103);
      expect(cachedRes.cached).toBe(true);
      expect(mockAi.chatCalls).toBe(1);
      expect(quotaStub.consumeDailyQuota).toHaveBeenCalledTimes(1);
    });

    it('rejects explaining when selectedFormId is actually the correct answer', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);

      await expect(service.explainMistake(10, 1, 101)).rejects.toThrow(BadRequestException);
      expect(mockAi.chatCalls).toBe(0);
    });

    it('falls back safely when LLM returns malformed non-JSON text', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([sampleQuestion])
        .mockResolvedValueOnce(sampleForms);

      mockAi.customChatHandler = async () => ({
        text: 'NOT VALID JSON',
        tokensUsed: 20,
      });

      const res = await service.explainMistake(10, 1, 103);
      expect(res.diagnosis.whySelectedWrong).toContain('predictable');
      expect(res.diagnosis.exampleWithSelectedWord.en.length).toBeGreaterThan(5);
    });
  });

  describe('getWordFamilyMap', () => {
    it('US3-AS3: returns 4-form morphological breakdown + nuance warnings and caches in Redis', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([
          {
            id: 249,
            rootWord: 'fast',
            coreMeaningVi: 'nhanh',
            cefrLevel: 'A1',
            hasHomographForms: true,
            topicName: 'Travel & Transportation',
          },
        ])
        .mockResolvedValueOnce([
          { partOfSpeech: 'n.', word: 'fast', vietnameseMeaning: 'việc nhịn ăn', sourceTag: '+ext', morphologicalSuffix: 'zero_derivation', phonetic: null },
          { partOfSpeech: 'v.', word: 'fast', vietnameseMeaning: 'nhịn ăn', sourceTag: '+ext', morphologicalSuffix: 'zero_derivation', phonetic: null },
          { partOfSpeech: 'adj.', word: 'fast', vietnameseMeaning: 'nhanh', sourceTag: 'OX A1', morphologicalSuffix: 'zero_derivation', phonetic: '/fɑːst/' },
          { partOfSpeech: 'adv.', word: 'fast', vietnameseMeaning: 'một cách nhanh chóng', sourceTag: 'OX A1', morphologicalSuffix: 'zero_derivation', phonetic: '/fɑːst/' },
        ]);

      mockAi.customChatHandler = async () => ({
        text: JSON.stringify({
          rootAnalysis: 'Họ từ "fast" giữ nguyên mặt chữ cho cả 4 từ loại.',
          formsBreakdown: [
            { partOfSpeech: 'n.', word: 'fast', pattern: 'zero_derivation', meaningVi: 'việc nhịn ăn' },
            { partOfSpeech: 'v.', word: 'fast', pattern: 'zero_derivation', meaningVi: 'nhịn ăn' },
            { partOfSpeech: 'adj.', word: 'fast', pattern: 'zero_derivation', meaningVi: 'nhanh' },
            { partOfSpeech: 'adv.', word: 'fast', pattern: 'zero_derivation', meaningVi: 'nhanh chóng' },
          ],
          nuanceWarnings: ['Cẩn thận: fast (adj./adv.) = nhanh, nhưng fast (v./n.) = nhịn ăn, ăn chay.'],
        }),
        tokensUsed: 130,
      });

      const res = await service.getWordFamilyMap(10, 249);
      expect(res.cached).toBe(false);
      expect(res.familyMap.formsBreakdown).toHaveLength(4);
      expect(res.familyMap.nuanceWarnings[0]).toMatch(/nhịn ăn/);
      expect(redisStub.set).toHaveBeenCalledWith(
        'ai:pos:family_map:249',
        expect.any(String),
        'EX',
        2592000,
      );
    });
  });
});
