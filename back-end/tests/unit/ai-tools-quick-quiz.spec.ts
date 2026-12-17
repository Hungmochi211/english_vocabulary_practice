import { AiToolsService } from '../../src/modules/ai-chat/services/ai-tools.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';

function makeVocabRows(count: number, level = 'A2', pos = 'n.', topicId = 3) {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    word: `travel_word_${idx + 1}`,
    cefrLevel: level,
    partOfSpeech: pos,
    phonetic: `/word${idx + 1}/`,
    vietnameseMeaning: `nghĩa du lịch ${idx + 1}`,
    exampleEn: `Example sentence with travel_word_${idx + 1}.`,
    exampleVi: `Câu ví dụ ${idx + 1}.`,
    topicId,
    topicName: 'Travel & Transportation',
  }));
}

describe('AiToolsService — Tool 3: generate_quick_quiz (T029 — US3-AS1..4)', () => {
  let mockAi: MockAiProvider;
  let dataSourceStub: { query: jest.Mock };
  let service: AiToolsService;

  beforeEach(() => {
    mockAi = new MockAiProvider();
    dataSourceStub = { query: jest.fn() };
    service = new AiToolsService(
      dataSourceStub as any,
      mockAi,
      { lookup: jest.fn() } as any,
    );
  });

  it('US3-AS1: Generates 5 questions for Travel/A2 with 4 unique shuffled options A/B/C/D and practiceOnly=true', async () => {
    const pool = makeVocabRows(12, 'A2', 'n.', 3);
    // 1. Target pool query
    dataSourceStub.query.mockResolvedValueOnce(pool);
    // 2. Distractor pool query
    dataSourceStub.query.mockResolvedValueOnce(pool);

    const res = await service.generateQuickQuiz({
      count: 5,
      level: 'A2',
      topic: 'Travel',
    });

    expect(res.practiceOnly).toBe(true);
    expect(res.cappedFromRequested).toBe(false);
    expect(res.actualCount).toBe(5);
    expect(res.questions).toHaveLength(5);

    for (const q of res.questions) {
      expect(q.options).toHaveLength(4);
      expect(q.options.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D']);
      const uniqueTexts = new Set(q.options.map((o) => o.text));
      expect(uniqueTexts.size).toBe(4);
      expect(q.options.some((o) => o.label === q.correctOption)).toBe(true);
    }
  });

  it('US3-AS2: Caps requested 50 questions strictly to max 10 and notifies caller', async () => {
    const pool = makeVocabRows(20, 'B1', 'v.', 5);
    dataSourceStub.query.mockResolvedValueOnce(pool);
    dataSourceStub.query.mockResolvedValueOnce(pool);

    const res = await service.generateQuickQuiz({ count: 50, level: 'B1' });

    expect(res.requestedCount).toBe(50);
    expect(res.actualCount).toBe(10);
    expect(res.cappedFromRequested).toBe(true);
    expect(res.questions).toHaveLength(10);
    expect(res.notice).toMatch(/10/);
  });

  it('Edge case: Returns maximum available questions when topic/level pool has fewer words than requested', async () => {
    const smallPool = makeVocabRows(3, 'B2', 'adj.', 9);
    const distractorPool = makeVocabRows(8, 'B2', 'adj.', 9);
    dataSourceStub.query.mockResolvedValueOnce(smallPool);
    dataSourceStub.query.mockResolvedValueOnce(distractorPool);

    const res = await service.generateQuickQuiz({ count: 8, level: 'B2' });

    expect(res.actualCount).toBe(3);
    expect(res.questions).toHaveLength(3);
    expect(res.notice).toMatch(/3/);
  });

  it('US3-AS4: Executes strictly read-only SELECT queries (0 writes to SM-2, Streak, or lesson progress)', async () => {
    const pool = makeVocabRows(6, 'A1', 'n.', 1);
    dataSourceStub.query.mockResolvedValueOnce(pool);
    dataSourceStub.query.mockResolvedValueOnce(pool);

    const res = await service.generateQuickQuiz({ count: 3, level: 'A1' });

    expect(res.practiceOnly).toBe(true);
    for (const call of dataSourceStub.query.mock.calls) {
      const sql = String(call[0]).trim().toUpperCase();
      expect(sql.startsWith('SELECT')).toBe(true);
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/);
    }
  });
});
