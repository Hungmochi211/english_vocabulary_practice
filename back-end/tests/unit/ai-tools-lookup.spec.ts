import { AiToolsService } from '../../src/modules/ai-chat/services/ai-tools.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('AiToolsService — Tool 1: lookup_vocabulary (T024 — US1-AS1..3)', () => {
  let mockAi: MockAiProvider;
  let phoneticLookupStub: { lookup: jest.Mock };
  let dataSourceStub: { query: jest.Mock };
  let service: AiToolsService;

  const sampleVocabs = [
    {
      id: 10,
      word: 'close',
      cefrLevel: 'A2',
      partOfSpeech: 'adj.',
      senseNumber: 1,
      phonetic: '/kləʊs/',
      vietnameseMeaning: 'gần, gần gũi',
      exampleEn: 'My house is close to the station.',
      exampleVi: 'Nhà tôi ở gần nhà ga.',
      topicId: 1,
      topicName: 'Daily Life & Routines',
      audioUrl: 'https://cdn.example.com/close_adj.mp3',
    },
    {
      id: 11,
      word: 'close',
      cefrLevel: 'B2',
      partOfSpeech: 'n.',
      senseNumber: 1,
      phonetic: '/kləʊz/',
      vietnameseMeaning: 'hồi kết, sự kết thúc',
      exampleEn: 'The meeting drew to a close.',
      exampleVi: 'Cuộc họp đi đến hồi kết.',
      topicId: 9,
      topicName: 'Academic & Education',
      audioUrl: 'https://cdn.example.com/close_n.mp3',
    },
    {
      id: 20,
      word: 'abandon',
      cefrLevel: 'B2',
      partOfSpeech: 'v.',
      senseNumber: 1,
      phonetic: '/əˈbæn.dən/',
      vietnameseMeaning: 'từ bỏ, bỏ rơi',
      exampleEn: 'They had to abandon the car in the snow.',
      exampleVi: 'Họ buộc phải bỏ lại chiếc xe giữa tuyết.',
      topicId: 9,
      topicName: 'Academic & Education',
      audioUrl: 'https://cdn.example.com/abandon.mp3',
    },
  ];

  beforeEach(() => {
    mockAi = new MockAiProvider();
    phoneticLookupStub = {
      lookup: jest.fn(async (_userId: number, query: string) => ({
        query,
        normalizedQuery: query.toLowerCase(),
        matchStrategy: 'ai_phonetic',
        cached: false,
        quota: {
          dailyUsed: 1,
          dailyLimit: 30,
          dailyRemaining: 29,
          minuteUsed: 1,
          minuteLimit: 5,
          resetAtUtc7: '2026-12-17T23:59:59+07:00',
        },
        results: [
          {
            rank: 1,
            word: 'visit',
            inOxford3000: true,
            phoneticSimilarity: 'high',
            pronunciationHint: "Đọc /ˈvɪzɪt/ — khớp gần nhất với 'vi zít'",
            entries: [
              {
                vocabularyId: 30,
                partOfSpeech: 'v.',
                cefrLevel: 'A1',
                phonetic: '/ˈvɪzɪt/',
                audioUrl: null,
                vietnameseMeaning: 'thăm, đến thăm',
                dbExample: { en: 'We visit Hanoi.', vi: 'Chúng tôi thăm Hà Nội.' },
                aiExamples: [],
              },
            ],
          },
        ],
      })),
    };

    dataSourceStub = {
      query: jest.fn(),
    };

    service = new AiToolsService(
      dataSourceStub as any,
      mockAi,
      phoneticLookupStub as any,
    );
  });

  it('US1-AS1 (exact mode): Returns all separated multi-POS records for "close" from Oxford 3000', async () => {
    dataSourceStub.query.mockResolvedValueOnce(
      sampleVocabs.filter((v) => v.word === 'close'),
    );

    const res = await service.lookupVocabulary(1, { query: '  CLOSE  ', mode: 'exact' });

    expect(res.mode).toBe('exact');
    expect(res.inOxford3000).toBe(true);
    expect(res.items).toHaveLength(2);
    expect(res.items.map((i) => `${i.cefrLevel}:${i.partOfSpeech}`)).toEqual([
      'A2:adj.',
      'B2:n.',
    ]);
  });

  it('US1-AS2 (semantic mode with pgvector): Queries vocabulary_embeddings HNSW when embeddings exist', async () => {
    // 1st query checks count of vocabulary_embeddings
    dataSourceStub.query.mockResolvedValueOnce([{ count: 3813 }]);
    // 2nd query returns vector cosine matches
    dataSourceStub.query.mockResolvedValueOnce([sampleVocabs[2]]);

    const res = await service.lookupVocabulary(1, {
      query: 'từ bỏ hoặc bỏ rơi',
      mode: 'semantic',
      level: 'B2',
    });

    expect(res.mode).toBe('semantic');
    expect(res.usedVectorRag).toBe(true);
    expect(res.inOxford3000).toBe(true);
    expect(res.items[0].word).toBe('abandon');
    expect(res.items[0].cefrLevel).toBe('B2');
  });

  it('US1-AS2 (semantic fallback): Falls back smoothly to unaccent/pg_trgm when vocabulary_embeddings is empty', async () => {
    // Embeddings table empty -> count = 0
    dataSourceStub.query.mockResolvedValueOnce([{ count: 0 }]);
    // Fallback text query returns abandon
    dataSourceStub.query.mockResolvedValueOnce([sampleVocabs[2]]);

    const res = await service.lookupVocabulary(1, {
      query: 'từ bỏ',
      mode: 'semantic',
      level: 'B2',
    });

    expect(res.mode).toBe('semantic');
    expect(res.usedVectorRag).toBe(false);
    expect(res.inOxford3000).toBe(true);
    expect(res.items[0].word).toBe('abandon');
  });

  it('Delegates phonetic_vi mode to PhoneticLookupService with skipRateLimit: true to prevent double quota deduction', async () => {
    const res = await service.lookupVocabulary(7, {
      query: 'vi zít',
      mode: 'phonetic_vi',
    });

    expect(phoneticLookupStub.lookup).toHaveBeenCalledWith(7, 'vi zít', {
      skipRateLimit: true,
    });
    expect(res.mode).toBe('phonetic_vi');
    expect(res.inOxford3000).toBe(true);
    expect(res.items[0].word).toBe('visit');
  });

  it('US1-AS3: Marks unknown word outside Oxford 3000 with inOxford3000 = false and empty items', async () => {
    dataSourceStub.query.mockResolvedValueOnce([]); // exact miss
    dataSourceStub.query.mockResolvedValueOnce([{ count: 0 }]); // semantic embeddings count
    dataSourceStub.query.mockResolvedValueOnce([]); // fallback text miss

    const res = await service.lookupVocabulary(1, {
      query: 'serendipityxyz',
      mode: 'exact',
    });

    expect(res.inOxford3000).toBe(false);
    expect(res.items).toEqual([]);
    expect(res.note).toMatch(/ngoài bộ từ vựng chuẩn Oxford 3000/i);
  });
});
