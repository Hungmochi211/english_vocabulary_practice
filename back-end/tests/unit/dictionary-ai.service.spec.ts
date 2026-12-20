import { DictionaryAiService } from '../../src/modules/dictionary-ai/dictionary-ai.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('DictionaryAiService (006-dynamic-ai-dictionary)', () => {
  let mockAi: MockAiProvider;
  let dataSourceStub: { query: jest.Mock; transaction: jest.Mock };
  let managerQueryMock: jest.Mock;
  let redisMap: Map<string, string>;
  let locks: Set<string>;
  let redisStub: { get: jest.Mock; set: jest.Mock; del: jest.Mock };
  let quotaStub: {
    consumeMinuteLimit: jest.Mock;
    assertDailyQuotaAvailable: jest.Mock;
    consumeDailyQuota: jest.Mock;
    getQuotaStatus: jest.Mock;
  };
  let auditStub: { log: jest.Mock };
  let service: DictionaryAiService;

  const mockTopics = [
    { id: 1, code: 'daily_life', name: 'Daily Life & Routines', nameVi: 'Đời sống & Thói quen hàng ngày' },
    { id: 10, code: 'business_workplace', name: 'Business & Workplace', nameVi: 'Kinh doanh & Môi trường làm việc' },
    { id: 11, code: 'health_environment', name: 'Health & Environment', nameVi: 'Y tế & Môi trường sinh thái' },
    { id: 14, code: 'science_technology', name: 'Science & Technology', nameVi: 'Khoa học & Công nghệ' },
  ];

  beforeEach(() => {
    mockAi = new MockAiProvider();
    managerQueryMock = jest.fn();
    dataSourceStub = {
      query: jest.fn(),
      transaction: jest.fn(async (cb: (m: { query: jest.Mock }) => Promise<any>) =>
        cb({ query: managerQueryMock }),
      ),
    };
    redisMap = new Map<string, string>();
    locks = new Set<string>();
    redisStub = {
      get: jest.fn(async (key: string) => redisMap.get(key) ?? null),
      set: jest.fn(async (key: string, val: string, ...args: any[]) => {
        if (args.includes('NX') && locks.has(key)) {
          return null;
        }
        if (args.includes('NX')) {
          locks.add(key);
        }
        redisMap.set(key, val);
        return 'OK';
      }),
      del: jest.fn(async (key: string) => {
        locks.delete(key);
        redisMap.delete(key);
        return 1;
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
    auditStub = { log: jest.fn().mockResolvedValue(undefined) };

    service = new DictionaryAiService(
      dataSourceStub as any,
      redisStub as any,
      mockAi,
      quotaStub as any,
      auditStub as any,
    );
  });

  it('US1-AS1: returns Oxford 3000 hit immediately with 0 AI calls and 0 quota deducted', async () => {
    dataSourceStub.query.mockResolvedValueOnce([
      {
        id: 501,
        word: 'predict',
        cefrLevel: 'A2',
        partOfSpeech: 'v.',
        phonetic: '/prɪˈdɪkt/',
        vietnameseMeaning: 'dự đoán',
        exampleEn: 'Scientists predict rain tomorrow.',
        exampleVi: 'Các nhà khoa học dự đoán ngày mai có mưa.',
        topicId: 14,
        topicName: 'Science & Technology',
        topicNameVi: 'Khoa học & Công nghệ',
        audioUrl: null,
      },
    ]);

    const res = await service.resolveWord(7, {
      word: 'predict',
      sourceContextType: 'pos_cloze',
    });

    expect(res.resolution).toBe('oxford_hit');
    expect(res.entry?.sourceType).toBe('oxford_3000');
    expect(res.entry?.word).toBe('predict');
    expect(mockAi.classifyCalls).toBe(0);
    expect(quotaStub.consumeMinuteLimit).not.toHaveBeenCalled();
    expect(quotaStub.consumeDailyQuota).not.toHaveBeenCalled();
  });

  it('US1-AS2: matches local stemmer "launched" -> Oxford "launch" with 0 AI calls', async () => {
    dataSourceStub.query
      // 1. exact vocabularies("launched") -> empty
      .mockResolvedValueOnce([])
      // 2. exact extended_vocabularies("launched") -> empty
      .mockResolvedValueOnce([])
      // 3. aliases("launched") -> empty
      .mockResolvedValueOnce([])
      // 4. stem lookup in vocabularies(["launch"]) -> hit!
      .mockResolvedValueOnce([
        {
          id: 777,
          word: 'launch',
          cefrLevel: 'B2',
          partOfSpeech: 'v.',
          phonetic: '/lɔːntʃ/',
          vietnameseMeaning: 'ra mắt, phát động',
          exampleEn: 'They will launch the product soon.',
          exampleVi: 'Họ sẽ sớm ra mắt sản phẩm.',
          topicId: 10,
          topicName: 'Business & Workplace',
          topicNameVi: 'Kinh doanh & Môi trường làm việc',
          audioUrl: null,
        },
      ]);

    const res = await service.resolveWord(7, {
      word: 'launched',
      contextSentence: 'The company launched a new platform yesterday.',
      sourceContextType: 'pos_cloze',
    });

    expect(res.resolution).toBe('alias_matched');
    expect(res.aliasFrom).toBe('launched');
    expect(res.entry?.word).toBe('launch');
    expect(res.entry?.sourceType).toBe('oxford_3000');
    expect(mockAi.classifyCalls).toBe(0);
    expect(quotaStub.consumeDailyQuota).not.toHaveBeenCalled();
  });

  it('US1-AS4: returns existing extended_vocabularies entry, increments lookup_count, 0 AI calls', async () => {
    dataSourceStub.query
      // 1. exact vocabularies -> empty
      .mockResolvedValueOnce([])
      // 2. exact extended_vocabularies -> hit
      .mockResolvedValueOnce([
        {
          id: 91,
          word: 'sustainability',
          cefrLevel: 'B2',
          estimatedCefr: 'C1',
          partOfSpeech: 'n.',
          phonetic: '/səˌsteɪnəˈbɪləti/',
          vietnameseMeaning: 'tính bền vững',
          exampleEn: 'Sustainability is essential today.',
          exampleVi: 'Tính bền vững rất thiết yếu ngày nay.',
          topicId: 11,
          topicName: 'Health & Environment',
          topicNameVi: 'Y tế & Môi trường sinh thái',
          audioUrl: null,
          status: 'pending_review',
          contextualNoteVi: null,
        },
      ])
      // 3. increment lookup_count
      .mockResolvedValueOnce([]);

    const res = await service.resolveWord(9, {
      word: 'sustainability',
      sourceContextType: 'pos_cloze',
    });

    expect(res.resolution).toBe('extended_hit');
    expect(res.entry?.sourceType).toBe('ai_extension');
    expect(res.entry?.estimatedCefr).toBe('C1');
    expect(mockAi.classifyCalls).toBe(0);
    expect(quotaStub.consumeDailyQuota).not.toHaveBeenCalled();
    expect(dataSourceStub.query.mock.calls[2][0]).toMatch(/lookup_count\s*=\s*lookup_count\s*\+\s*1/i);
  });

  it('US2-AS1 & US2-AS3 & US2-AS6: calls Gemini, maps C1->B2, saves to extended_vocabularies with hasBlank guardrail', async () => {
    let capturedPrompt: any = null;
    mockAi.customClassifyHandler = async (input) => {
      capturedPrompt = input;
      return {
        shouldPersist: true,
        skipReason: 'none',
        lemma: 'sustainability',
        partOfSpeech: 'n.',
        estimatedCefr: 'C1',
        topicCode: 'health_environment',
        phonetic: '/səˌsteɪnəˈbɪləti/',
        vietnameseMeaning: 'tính bền vững',
        contextualNoteVi: 'Danh từ không đếm được thường gặp trong môi trường.',
        exampleEn: 'Companies now focus on sustainability.',
        exampleVi: 'Các công ty hiện nay tập trung vào tính bền vững.',
        confidence: 0.96,
        modelName: 'gemini-3.1-flash-lite',
        tokensUsed: 110,
      };
    };

    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford exact
      .mockResolvedValueOnce([]) // extended exact
      .mockResolvedValueOnce([]) // alias exact
      .mockResolvedValueOnce(mockTopics) // topics list for AI schema
      .mockResolvedValueOnce([]); // re-check lemma in Oxford after AI

    managerQueryMock
      .mockResolvedValueOnce([{ id: 42, status: 'pending_review' }]); // INSERT extended_vocabularies

    const res = await service.resolveWord(5, {
      word: 'sustainability',
      contextSentence: 'The team made an _____ plan focused on sustainability.',
      sourceContextType: 'pos_cloze',
      hintTopicId: 11,
      hasBlank: true,
    });

    expect(capturedPrompt.hasBlank).toBe(true);
    expect(res.resolution).toBe('created_by_ai');
    expect(res.entry?.sourceType).toBe('ai_extension');
    expect(res.entry?.cefrLevel).toBe('B2');
    expect(res.entry?.estimatedCefr).toBe('C1');
    expect(res.entry?.topicId).toBe(11);
    expect(quotaStub.consumeMinuteLimit).toHaveBeenCalledWith(5);
    expect(quotaStub.consumeDailyQuota).toHaveBeenCalledWith(5);
    expect(auditStub.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EXTENDED_VOCAB_CREATED', status: 'SUCCESS' }),
    );
    expect(locks.size).toBe(0);
  });

  it('US2-AS2: creates alias ONLY when AI lemmatizes irregular word to existing Oxford entry', async () => {
    mockAi.customClassifyHandler = async () => ({
      shouldPersist: true,
      skipReason: 'none',
      lemma: 'seek',
      partOfSpeech: 'v.',
      estimatedCefr: 'B2',
      topicCode: 'daily_life',
      phonetic: '/siːk/',
      vietnameseMeaning: 'tìm kiếm',
      contextualNoteVi: '"sought" là quá khứ của "seek".',
      exampleEn: 'They seek advice from experts.',
      exampleVi: 'Họ tìm kiếm lời khuyên từ chuyên gia.',
      confidence: 0.99,
      modelName: 'gemini-3.1-flash-lite',
    });

    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford exact("sought")
      .mockResolvedValueOnce([]) // extended exact
      .mockResolvedValueOnce([]) // alias exact
      .mockResolvedValueOnce(mockTopics) // topics
      .mockResolvedValueOnce([
        // re-check lemma "seek" in vocabularies -> FOUND!
        {
          id: 888,
          word: 'seek',
          cefrLevel: 'B2',
          partOfSpeech: 'v.',
          phonetic: '/siːk/',
          vietnameseMeaning: 'tìm kiếm',
          exampleEn: 'Seek help if needed.',
          exampleVi: 'Hãy tìm sự trợ giúp nếu cần.',
          topicId: 1,
          topicName: 'Daily Life & Routines',
          topicNameVi: 'Đời sống & Thói quen hàng ngày',
          audioUrl: null,
        },
      ])
      .mockResolvedValueOnce([]); // INSERT word_lookup_aliases

    const res = await service.resolveWord(5, {
      word: 'sought',
      contextSentence: 'He sought a better job.',
      sourceContextType: 'ai_chat',
    });

    expect(res.resolution).toBe('alias_matched');
    expect(res.aliasFrom).toBe('sought');
    expect(res.entry?.sourceType).toBe('oxford_3000');
    expect(res.entry?.word).toBe('seek');
    expect(dataSourceStub.transaction).not.toHaveBeenCalled();
  });

  it('US2-AS4: skips proper nouns, does not write DB, and caches skip result in Redis', async () => {
    mockAi.customClassifyHandler = async () => ({
      shouldPersist: false,
      skipReason: 'proper_noun',
      lemma: 'vietnam',
      partOfSpeech: 'n.',
      estimatedCefr: 'A1',
      topicCode: 'travel_global_issues',
      phonetic: '/ˌvjɛtˈnɑːm/',
      vietnameseMeaning: 'Việt Nam (tên riêng)',
      contextualNoteVi: 'Tên quốc gia không thêm vào từ điển từ vựng.',
      exampleEn: 'Vietnam is in Southeast Asia.',
      exampleVi: 'Việt Nam ở Đông Nam Á.',
      confidence: 0.99,
    });

    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford
      .mockResolvedValueOnce([]) // extended
      .mockResolvedValueOnce([]) // alias
      .mockResolvedValueOnce(mockTopics); // topics

    const first = await service.resolveWord(5, {
      word: 'Vietnam',
      contextSentence: 'She lives in Vietnam.',
      sourceContextType: 'ai_chat',
    });
    expect(first.resolution).toBe('skipped');
    expect(first.skipReason).toBe('proper_noun');
    expect(dataSourceStub.transaction).not.toHaveBeenCalled();
    expect(mockAi.classifyCalls).toBe(1);

    // Second lookup hits Redis skip cache with 0 extra AI call
    dataSourceStub.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const second = await service.resolveWord(5, {
      word: 'Vietnam',
      contextSentence: 'She lives in Vietnam.',
      sourceContextType: 'ai_chat',
    });
    expect(second.resolution).toBe('skipped');
    expect(second.cached).toBe(true);
    expect(mockAi.classifyCalls).toBe(1);
  });

  it('US2-AS5: avoids duplicate AI calls when Redis lock is already held by another request', async () => {
    locks.add('ai:dict:lock:ubiquitous');
    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford
      .mockResolvedValueOnce([]) // extended
      .mockResolvedValueOnce([]) // alias
      .mockResolvedValueOnce([]); // recheck after lock miss

    const res = await service.resolveWord(5, {
      word: 'ubiquitous',
      contextSentence: 'Smartphones are ubiquitous nowadays.',
      sourceContextType: 'ai_chat',
    });

    expect(res.resolution).toBe('ai_unavailable');
    expect(res.fallbackMode).toBe(true);
    expect(mockAi.classifyCalls).toBe(0);
  });

  it('US2-AS7: handles Gemini 503 safely without persisting garbage', async () => {
    mockAi.failNextWithUnavailable = true;
    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford
      .mockResolvedValueOnce([]) // extended
      .mockResolvedValueOnce([]) // alias
      .mockResolvedValueOnce(mockTopics); // topics

    const res = await service.resolveWord(5, {
      word: 'ubiquitous',
      contextSentence: 'Smartphones are ubiquitous nowadays.',
      sourceContextType: 'ai_chat',
    });

    expect(res.resolution).toBe('ai_unavailable');
    expect(res.fallbackMode).toBe(true);
    expect(res.entry).toBeNull();
    expect(dataSourceStub.transaction).not.toHaveBeenCalled();
    expect(locks.size).toBe(0);
  });

  it('006-rejected: returns skipped (rejected_by_admin) with 0 AI calls when extended_vocabularies row is rejected', async () => {
    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford exact -> empty
      .mockResolvedValueOnce([
        // extended exact -> rejected
        {
          id: 99,
          word: 'badword',
          cefrLevel: 'B2',
          estimatedCefr: 'B2',
          partOfSpeech: 'n.',
          phonetic: '/bædwɜːrd/',
          vietnameseMeaning: 'từ bị từ chối',
          exampleEn: 'Example.',
          exampleVi: 'Ví dụ.',
          topicId: 1,
          topicName: 'Daily Life',
          topicNameVi: 'Đời sống',
          audioUrl: null,
          status: 'rejected',
          contextualNoteVi: null,
        },
      ]);

    const res = await service.resolveWord(7, {
      word: 'badword',
      sourceContextType: 'pos_cloze',
    });

    expect(res.resolution).toBe('skipped');
    expect(res.skipReason).toBe('rejected_by_admin');
    expect(res.entry).toBeNull();
    expect(mockAi.classifyCalls).toBe(0);
    expect(quotaStub.consumeMinuteLimit).not.toHaveBeenCalled();
    expect(quotaStub.consumeDailyQuota).not.toHaveBeenCalled();
    // Must not bump lookup_count for rejected entries
    expect(dataSourceStub.query).toHaveBeenCalledTimes(2);
  });

  it('006-rejected: returns skipped (rejected_by_admin) with 0 AI calls when alias targets a rejected extended word', async () => {
    dataSourceStub.query
      .mockResolvedValueOnce([]) // oxford exact
      .mockResolvedValueOnce([]) // extended exact
      .mockResolvedValueOnce([
        // alias hit -> rejected extended entry
        {
          vocabularyId: null,
          extendedVocabularyId: 99,
          v_id: null,
          ev_id: 99,
          ev_word: 'badword',
          ev_cefr_level: 'B2',
          ev_estimated_cefr: 'B2',
          ev_pos: 'n.',
          ev_phonetic: '/bædwɜːrd/',
          ev_meaning: 'từ bị từ chối',
          ev_ex_en: 'Example.',
          ev_ex_vi: 'Ví dụ.',
          ev_topic_id: 1,
          ev_topic_name: 'Daily Life',
          ev_topic_name_vi: 'Đời sống',
          ev_audio_url: null,
          ev_status: 'rejected',
          ev_note_vi: null,
        },
      ]);

    const res = await service.resolveWord(7, {
      word: 'badwords',
      sourceContextType: 'pos_cloze',
    });

    expect(res.resolution).toBe('skipped');
    expect(res.skipReason).toBe('rejected_by_admin');
    expect(res.aliasFrom).toBe('badwords');
    expect(res.entry).toBeNull();
    expect(mockAi.classifyCalls).toBe(0);
    expect(quotaStub.consumeDailyQuota).not.toHaveBeenCalled();
    expect(dataSourceStub.query).toHaveBeenCalledTimes(3);
  });
});
