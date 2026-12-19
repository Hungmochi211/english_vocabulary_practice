import { AiToolsService } from '../../src/modules/ai-chat/services/ai-tools.service';
import { ALLOWED_AI_TOOLS } from '../../src/modules/ai-chat/providers/ai-provider.interface';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('AiToolsService — 4-POS Cloze Extensions within 3 Constitutional Tools (US4)', () => {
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

  it('keeps ALLOWED_AI_TOOLS strictly locked to the 3 constitutional tools', () => {
    expect(ALLOWED_AI_TOOLS).toEqual([
      'lookup_vocabulary',
      'get_user_study_status',
      'generate_quick_quiz',
    ]);
  });

  it('US4-AS1: generate_quick_quiz supports quizMode="pos_cloze" with read-only SELECTs, Fisher-Yates shuffle, and max 10 cap', async () => {
    dataSourceStub.query
      // 1. pos_cloze_questions query
      .mockResolvedValueOnce([
        {
          id: 1,
          questionCode: 'POS-001',
          wordFamilyId: 1,
          targetFormId: 101,
          targetPos: 'n.',
          cefrLevel: 'A2',
          sentenceTemplate: 'The weather bureau made an accurate _____ about the storm.',
          completedSentence: 'The weather bureau made an accurate prediction about the storm.',
          translationVi: 'Cơ quan khí tượng đã đưa ra dự đoán chính xác.',
          explanationVi: 'Sau mạo từ an và tính từ accurate cần danh từ.',
          requiresPosLabel: false,
          capitalizeOptions: false,
          topicName: 'Academic & Education',
        },
        {
          id: 248,
          questionCode: 'POS-248',
          wordFamilyId: 248,
          targetFormId: 901,
          targetPos: 'n.',
          cefrLevel: 'A1',
          sentenceTemplate: 'Please check the gate on the _____ of your ticket.',
          completedSentence: 'Please check the gate on the back of your ticket.',
          translationVi: 'Vui lòng kiểm tra cửa ở mặt sau vé.',
          explanationVi: 'Giữa the và of cần danh từ.',
          requiresPosLabel: true,
          capitalizeOptions: false,
          topicName: 'Travel & Transportation',
        },
      ])
      // 2. word_family_forms query
      .mockResolvedValueOnce([
        { id: 101, wordFamilyId: 1, partOfSpeech: 'n.', word: 'prediction', vietnameseMeaning: 'sự dự đoán', vocabularyId: 500, phonetic: '/prɪˈdɪkʃn/' },
        { id: 102, wordFamilyId: 1, partOfSpeech: 'v.', word: 'predict', vietnameseMeaning: 'dự đoán', vocabularyId: 501, phonetic: '/prɪˈdɪkt/' },
        { id: 103, wordFamilyId: 1, partOfSpeech: 'adj.', word: 'predictable', vietnameseMeaning: 'dễ đoán', vocabularyId: null, phonetic: null },
        { id: 104, wordFamilyId: 1, partOfSpeech: 'adv.', word: 'predictably', vietnameseMeaning: 'một cách dễ đoán', vocabularyId: null, phonetic: null },
        { id: 901, wordFamilyId: 248, partOfSpeech: 'n.', word: 'back', vietnameseMeaning: 'mặt sau', vocabularyId: 10, phonetic: '/bæk/' },
        { id: 902, wordFamilyId: 248, partOfSpeech: 'v.', word: 'back', vietnameseMeaning: 'lùi xe', vocabularyId: 11, phonetic: '/bæk/' },
        { id: 903, wordFamilyId: 248, partOfSpeech: 'adj.', word: 'back', vietnameseMeaning: 'phía sau', vocabularyId: 12, phonetic: '/bæk/' },
        { id: 904, wordFamilyId: 248, partOfSpeech: 'adv.', word: 'back', vietnameseMeaning: 'trở lại', vocabularyId: 13, phonetic: '/bæk/' },
      ]);

    const res = await service.generateQuickQuiz({
      quizMode: 'pos_cloze',
      count: 25,
      level: 'A2',
    });

    expect(res.practiceOnly).toBe(true);
    expect(res.quizMode).toBe('pos_cloze');
    expect(res.cappedFromRequested).toBe(true);
    expect(res.questions).toHaveLength(2);

    const homographQ = res.questions.find((q) => q.questionCode === 'POS-248');
    expect(homographQ?.options.every((o) => /back \((n|v|adj|adv)\.\)/.test(o.text))).toBe(true);

    for (const call of dataSourceStub.query.mock.calls) {
      const sql = String(call[0]).trim().toUpperCase();
      expect(sql.startsWith('SELECT')).toBe(true);
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/);
    }
  });

  it('US4-AS2: lookup_vocabulary attaches 4-POS wordFamily when available', async () => {
    dataSourceStub.query
      // 1. Exact vocabularies match
      .mockResolvedValueOnce([
        {
          id: 501,
          word: 'predict',
          cefrLevel: 'A2',
          partOfSpeech: 'v.',
          senseNumber: 1,
          phonetic: '/prɪˈdɪkt/',
          vietnameseMeaning: 'dự đoán',
          exampleEn: 'It is hard to predict the weather.',
          exampleVi: 'Khó để dự đoán thời tiết.',
          topicId: 9,
          topicName: 'Academic & Education',
          audioUrl: null,
        },
      ])
      // 2. word_families + word_family_forms match
      .mockResolvedValueOnce([
        { wordFamilyId: 1, rootWord: 'predict', coreMeaningVi: 'dự đoán', hasHomographForms: false, partOfSpeech: 'n.', word: 'prediction', vietnameseMeaning: 'sự dự đoán', sourceTag: 'OX B1' },
        { wordFamilyId: 1, rootWord: 'predict', coreMeaningVi: 'dự đoán', hasHomographForms: false, partOfSpeech: 'v.', word: 'predict', vietnameseMeaning: 'dự đoán', sourceTag: 'OX A2' },
        { wordFamilyId: 1, rootWord: 'predict', coreMeaningVi: 'dự đoán', hasHomographForms: false, partOfSpeech: 'adj.', word: 'predictable', vietnameseMeaning: 'có thể dự đoán', sourceTag: '+ext' },
        { wordFamilyId: 1, rootWord: 'predict', coreMeaningVi: 'dự đoán', hasHomographForms: false, partOfSpeech: 'adv.', word: 'predictably', vietnameseMeaning: 'một cách dễ đoán', sourceTag: '+ext' },
      ]);

    const res = await service.lookupVocabulary(1, { query: 'predict', mode: 'exact' });
    expect(res.inOxford3000).toBe(true);
    expect(res.wordFamily?.rootWord).toBe('predict');
    expect(res.wordFamily?.forms).toHaveLength(4);
  });

  it('US4-AS3: get_user_study_status attaches posPracticeSummary scoped strictly to currentUserId', async () => {
    dataSourceStub.query
      .mockResolvedValueOnce([{ id: 10, fullName: 'Learner A', targetLevel: 'B1' }])
      .mockResolvedValueOnce([{ currentStreak: 5, longestStreak: 10, lastStudyDate: '2026-12-18' }])
      .mockResolvedValueOnce([{ streakQualified: true, wordsLearned: 15, wordsReviewed: 10 }])
      .mockResolvedValueOnce([{ dueCount: 0, totalTrackedWords: 40, box1: 5, box2: 5, box3: 10, box4: 10, box5: 10 }])
      .mockResolvedValueOnce([{ completedLessons: 4, totalLessons: 239 }])
      .mockResolvedValueOnce([
        { expectedPos: 'n.', selectedPos: 'n.', isCorrect: true, cnt: 8 },
        { expectedPos: 'adv.', selectedPos: 'adv.', isCorrect: true, cnt: 2 },
        { expectedPos: 'adv.', selectedPos: 'adj.', isCorrect: false, cnt: 6 },
      ]);

    const res = await service.getUserStudyStatus(10);
    expect(res.posPracticeSummary).toEqual({
      totalAnswered: 16,
      overallAccuracyPercentage: 62.5,
      weakestPos: 'adv.',
      topConfusedPair: { expectedPos: 'adv.', selectedPos: 'adj.', count: 6 },
    });

    for (const call of dataSourceStub.query.mock.calls) {
      expect(call[1][0]).toBe(10);
    }
  });
});
