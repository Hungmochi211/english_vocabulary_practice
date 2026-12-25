import {
  DistractorService,
  VocabCandidate,
} from '../../src/modules/algorithm/distractor.service';

describe('DistractorService.buildQuestionsSnapshot practiceMode (T056)', () => {
  const sampleVocabs: VocabCandidate[] = [
    {
      id: 1,
      word: 'mitigate',
      cefrLevel: 'B2',
      partOfSpeech: 'v.',
      topicId: 2,
      vietnameseMeaning: 'làm giảm nhẹ',
      exampleEn: 'Policies mitigate climate risk.',
      audioUrl: 'https://cdn.example.com/mitigate.mp3',
    },
    {
      id: 2,
      word: 'resilient',
      cefrLevel: 'B2',
      partOfSpeech: 'adj.',
      topicId: 2,
      vietnameseMeaning: 'kiên cường',
      exampleEn: 'Resilient systems recover fast.',
      audioUrl: null,
    },
    {
      id: 3,
      word: 'policy',
      cefrLevel: 'B1',
      partOfSpeech: 'n.',
      topicId: 2,
      vietnameseMeaning: 'chính sách',
      exampleEn: 'New policy starts tomorrow.',
      audioUrl: null,
    },
  ];

  const makeService = () => {
    const mockDataSource = {
      query: jest.fn(async (_sql: string, params: unknown[]) => {
        const pos = params[1] ?? params[0];
        return [
          { id: 101, word: 'alpha', cefrLevel: 'B2', partOfSpeech: pos, topicId: 2, vietnameseMeaning: 'nghĩa A', audioUrl: null },
          { id: 102, word: 'beta', cefrLevel: 'B2', partOfSpeech: pos, topicId: 2, vietnameseMeaning: 'nghĩa B', audioUrl: null },
          { id: 103, word: 'gamma', cefrLevel: 'B2', partOfSpeech: pos, topicId: 2, vietnameseMeaning: 'nghĩa C', audioUrl: null },
        ];
      }),
    };
    return new DistractorService(mockDataSource as any);
  };

  it('applies dictation across the entire lesson when practiceMode is dictation (including words without audioUrl)', async () => {
    const service = makeService();
    const questions = await service.buildQuestionsSnapshot(sampleVocabs, 'dictation');
    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.practiceMode === 'dictation')).toBe(true);
    expect(questions.every((q) => q.options === null)).toBe(true);
  });

  it('applies typing (fill-in-blank) across the entire lesson when practiceMode is typing', async () => {
    const service = makeService();
    const questions = await service.buildQuestionsSnapshot(sampleVocabs, 'typing');
    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.practiceMode === 'typing')).toBe(true);
    expect(questions[0].clozeExampleEn).toBe('Policies _____ climate risk.');
  });

  it('applies multiple_choice across the entire lesson when practiceMode is multiple_choice', async () => {
    const service = makeService();
    const questions = await service.buildQuestionsSnapshot(sampleVocabs, 'multiple_choice');
    expect(questions).toHaveLength(3);
    expect(questions.every((q) => q.practiceMode === 'multiple_choice')).toBe(true);
    expect(questions.every((q) => q.options?.length === 4)).toBe(true);
  });
});
