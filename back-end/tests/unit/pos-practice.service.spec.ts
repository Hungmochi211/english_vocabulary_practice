import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  buildConfusionMatrixResult,
  formatOptionDisplayText,
  PosPracticeService,
  stripAnswersFromPosSnapshot,
} from '../../src/modules/pos-practice/pos-practice.service';
import { PosQuestionSnapshot } from '../../src/modules/pos-practice/entities/pos-quiz-attempt.entity';

describe('PosPracticeService & Pure Utilities (005-contextual-topic-review)', () => {
  describe('formatOptionDisplayText', () => {
    it('keeps lowercase plain text for standard non-homograph mid-sentence blanks', () => {
      expect(formatOptionDisplayText('prediction', 'n.', false, false)).toBe('prediction');
    });

    it('appends POS label for homograph questions (84 families like back/fast)', () => {
      expect(formatOptionDisplayText('back', 'n.', false, true)).toBe('back (n.)');
      expect(formatOptionDisplayText('fast', 'adv.', false, true)).toBe('fast (adv.)');
    });

    it('capitalizes first letter for sentence-initial blanks (5 questions)', () => {
      expect(formatOptionDisplayText('sadly', 'adv.', true, false)).toBe('Sadly');
      expect(formatOptionDisplayText('interest', 'v.', true, true)).toBe('Interest (v.)');
    });
  });

  describe('stripAnswersFromPosSnapshot', () => {
    const sampleSnapshot: PosQuestionSnapshot[] = [
      {
        questionId: 1,
        questionCode: 'POS-001',
        wordFamilyId: 1,
        rootWord: 'predict',
        coreMeaningVi: 'dự đoán',
        topicId: 9,
        topicName: 'Academic & Education',
        topicNameVi: 'Học thuật & Giáo dục chuyên sâu',
        cefrLevel: 'A2',
        sentenceTemplate: 'The weather bureau made an accurate _____ about the storm.',
        completedSentence: 'The weather bureau made an accurate prediction about the storm.',
        translationVi: 'Cơ quan khí tượng đã đưa ra dự đoán chính xác.',
        explanationVi: 'Sau mạo từ và tính từ cần danh từ.',
        grammarClueTag: 'det_adj_NOUN',
        requiresPosLabel: false,
        capitalizeOptions: false,
        expectedFormId: 101,
        expectedPos: 'n.',
        options: [
          {
            label: 'A',
            formId: 101,
            word: 'prediction',
            displayText: 'prediction',
            partOfSpeech: 'n.',
            sourceType: 'oxford_3000',
            sourceTag: 'OX B1',
            vocabularyId: 500,
            vietnameseMeaning: 'sự dự đoán',
            morphologicalSuffix: '-tion',
            phonetic: '/prɪˈdɪkʃn/',
            audioUrl: 'https://cdn.example.com/prediction.mp3',
          },
          {
            label: 'B',
            formId: 102,
            word: 'predict',
            displayText: 'predict',
            partOfSpeech: 'v.',
            sourceType: 'oxford_3000',
            sourceTag: 'OX A2',
            vocabularyId: 501,
            vietnameseMeaning: 'dự đoán',
            morphologicalSuffix: 'zero_derivation',
            phonetic: '/prɪˈdɪkt/',
            audioUrl: null,
          },
          {
            label: 'C',
            formId: 103,
            word: 'predictable',
            displayText: 'predictable',
            partOfSpeech: 'adj.',
            sourceType: 'extension',
            sourceTag: '+ext',
            vocabularyId: null,
            vietnameseMeaning: 'có thể dự đoán được',
            morphologicalSuffix: '-able',
            phonetic: null,
            audioUrl: null,
          },
          {
            label: 'D',
            formId: 104,
            word: 'predictably',
            displayText: 'predictably',
            partOfSpeech: 'adv.',
            sourceType: 'extension',
            sourceTag: '+ext',
            vocabularyId: null,
            vietnameseMeaning: 'một cách dễ đoán',
            morphologicalSuffix: '-ably/-ibly',
            phonetic: null,
            audioUrl: null,
          },
        ],
      },
    ];

    it('strips answer keys, completed sentence, explanations, and hides POS on non-homographs', () => {
      const pub = stripAnswersFromPosSnapshot(sampleSnapshot);
      expect(pub).toHaveLength(1);
      expect((pub[0] as any).expectedFormId).toBeUndefined();
      expect((pub[0] as any).completedSentence).toBeUndefined();
      expect((pub[0] as any).explanationVi).toBeUndefined();
      expect(pub[0].options.every((o) => o.partOfSpeech === null)).toBe(true);
    });

    it('exposes POS labels on options when requiresPosLabel is true (homograph question)', () => {
      const homographSnap = [{ ...sampleSnapshot[0], requiresPosLabel: true }];
      const pub = stripAnswersFromPosSnapshot(homographSnap);
      expect(pub[0].options.map((o) => o.partOfSpeech)).toEqual(['n.', 'v.', 'adj.', 'adv.']);
    });
  });

  describe('buildConfusionMatrixResult', () => {
    it('computes 4x4 confusion matrix, per-POS accuracy, top confused pairs, and weak grammar clues', () => {
      const result = buildConfusionMatrixResult(
        [
          { expectedPos: 'n.', selectedPos: 'n.', isCorrect: true, cnt: 9 },
          { expectedPos: 'n.', selectedPos: 'adj.', isCorrect: false, cnt: 1 },
          { expectedPos: 'adv.', selectedPos: 'adv.', isCorrect: true, cnt: 4 },
          { expectedPos: 'adv.', selectedPos: 'adj.', isCorrect: false, cnt: 6 },
          { expectedPos: 'v.', selectedPos: 'v.', isCorrect: true, cnt: 5 },
        ],
        [
          { grammarClueTag: 'verb_manner_ADV', total: 8, wrongCount: 5 },
          { grammarClueTag: 'det_adj_NOUN', total: 10, wrongCount: 1 },
        ],
      );

      expect(result.totalAnswered).toBe(25);
      expect(result.totalCorrect).toBe(18);
      expect(result.overallAccuracyPercentage).toBe(72);
      expect(result.matrix['adv.']['adj.']).toBe(6);
      expect(result.matrix['n.']['n.']).toBe(9);
      expect(result.topConfusedPairs[0]).toEqual({
        expectedPos: 'adv.',
        selectedPos: 'adj.',
        count: 6,
      });
      expect(result.accuracyByPos.find((x) => x.partOfSpeech === 'adv.')?.accuracyPercentage).toBe(40);
      expect(result.weakGrammarClues[0].grammarClueTag).toBe('verb_manner_ADV');
    });
  });

  describe('startAttempt & submitAttempt', () => {
    let dataSourceStub: any;
    let streakStub: any;
    let service: PosPracticeService;

    beforeEach(() => {
      dataSourceStub = {
        query: jest.fn(),
        createQueryRunner: jest.fn(),
      };
      streakStub = {
        recordDailyProgressAndUpdateStreak: jest.fn().mockResolvedValue({
          currentStreak: 3,
          longestStreak: 5,
          streakQualified: true,
        }),
      };
      service = new PosPracticeService(dataSourceStub, streakStub);
    });

    it('US2-AS1: shuffles 4 forms via Fisher-Yates, stores snapshot, and returns public questions without answer keys', async () => {
      // 1. Questions query
      dataSourceStub.query.mockResolvedValueOnce([
        {
          questionId: 248,
          questionCode: 'POS-248',
          wordFamilyId: 248,
          rootWord: 'back',
          coreMeaningVi: 'mặt sau / quay lại',
          topicId: 2,
          topicName: 'Travel & Transportation',
          topicNameVi: 'Du lịch & Giao thông',
          cefrLevel: 'A1',
          sentenceTemplate: 'Please check the gate printed on the _____ of your ticket.',
          completedSentence: 'Please check the gate printed on the back of your ticket.',
          translationVi: 'Vui lòng kiểm tra cửa in ở mặt sau vé.',
          explanationVi: 'Giữa the và of cần danh từ.',
          grammarClueTag: 'det_or_prep_NOUN',
          requiresPosLabel: true,
          capitalizeOptions: false,
          expectedFormId: 901,
          expectedPos: 'n.',
        },
      ]);
      // 2. Forms query (4 homograph forms of "back")
      dataSourceStub.query.mockResolvedValueOnce([
        { formId: 901, wordFamilyId: 248, partOfSpeech: 'n.', word: 'back', vietnameseMeaning: 'mặt sau', sourceType: 'oxford_3000', sourceTag: 'OX A1', vocabularyId: 10, morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
        { formId: 902, wordFamilyId: 248, partOfSpeech: 'v.', word: 'back', vietnameseMeaning: 'lùi xe', sourceType: 'oxford_3000', sourceTag: 'OX B2', vocabularyId: 11, morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
        { formId: 903, wordFamilyId: 248, partOfSpeech: 'adj.', word: 'back', vietnameseMeaning: 'phía sau', sourceType: 'oxford_3000', sourceTag: 'OX A2', vocabularyId: 12, morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
        { formId: 904, wordFamilyId: 248, partOfSpeech: 'adv.', word: 'back', vietnameseMeaning: 'trở lại', sourceType: 'oxford_3000', sourceTag: 'OX A1', vocabularyId: 13, morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
      ]);
      // 3. INSERT pos_quiz_attempts
      dataSourceStub.query.mockResolvedValueOnce([{ id: 77, startedAt: new Date('2026-12-19T09:00:00Z') }]);

      const res = await service.startAttempt(5, { mode: 'homograph_focus', count: 1 });

      expect(res.attemptId).toBe(77);
      expect(res.totalQuestions).toBe(1);
      expect(res.questions[0].options).toHaveLength(4);
      expect(res.questions[0].options.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D']);
      expect(new Set(res.questions[0].options.map((o) => o.formId)).size).toBe(4);
      expect(res.questions[0].options.every((o) => /back \((n|v|adj|adv)\.\)/.test(o.displayText))).toBe(true);
      expect((res.questions[0] as any).expectedFormId).toBeUndefined();
    });

    it('US2-AS2 & AS3: grades by selectedFormId, records confusion pair, updates Streak without touching SM-2', async () => {
      const qr = {
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        query: jest.fn(),
      };
      dataSourceStub.createQueryRunner.mockReturnValue(qr);

      const snapshot: PosQuestionSnapshot[] = [
        {
          questionId: 248,
          questionCode: 'POS-248',
          wordFamilyId: 248,
          rootWord: 'back',
          coreMeaningVi: 'mặt sau',
          topicId: 2,
          topicName: 'Travel & Transportation',
          topicNameVi: 'Du lịch & Giao thông',
          cefrLevel: 'A1',
          sentenceTemplate: 'on the _____ of your ticket.',
          completedSentence: 'on the back of your ticket.',
          translationVi: 'ở mặt sau vé của bạn.',
          explanationVi: 'Cần danh từ.',
          grammarClueTag: 'det_or_prep_NOUN',
          requiresPosLabel: true,
          capitalizeOptions: false,
          expectedFormId: 901,
          expectedPos: 'n.',
          options: [
            { label: 'A', formId: 901, word: 'back', displayText: 'back (n.)', partOfSpeech: 'n.', sourceType: 'oxford_3000', sourceTag: 'OX A1', vocabularyId: 10, vietnameseMeaning: 'mặt sau', morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
            { label: 'B', formId: 902, word: 'back', displayText: 'back (v.)', partOfSpeech: 'v.', sourceType: 'oxford_3000', sourceTag: 'OX B2', vocabularyId: 11, vietnameseMeaning: 'lùi xe', morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
            { label: 'C', formId: 903, word: 'back', displayText: 'back (adj.)', partOfSpeech: 'adj.', sourceType: 'oxford_3000', sourceTag: 'OX A2', vocabularyId: 12, vietnameseMeaning: 'phía sau', morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
            { label: 'D', formId: 904, word: 'back', displayText: 'back (adv.)', partOfSpeech: 'adv.', sourceType: 'oxford_3000', sourceTag: 'OX A1', vocabularyId: 13, vietnameseMeaning: 'trở lại', morphologicalSuffix: 'zero_derivation', phonetic: '/bæk/', audioUrl: null },
          ],
        },
      ];

      // 1. SELECT FOR UPDATE attempt
      qr.query.mockResolvedValueOnce([
        {
          id: 77,
          userId: 5,
          mode: 'homograph_focus',
          status: 'in_progress',
          questionsSnapshot: snapshot,
          totalQuestions: 1,
          startedAt: new Date('2026-12-19T09:00:00Z'),
        },
      ]);
      // 2. SELECT existing pre-checked answers (none yet)
      qr.query.mockResolvedValueOnce([]);
      // 3. INSERT pos_quiz_attempt_answers
      qr.query.mockResolvedValueOnce([]);
      // 4. UPDATE pos_quiz_attempts
      qr.query.mockResolvedValueOnce([{ submittedAt: new Date('2026-12-19T09:01:00Z') }]);

      // Learner picks formId 903 = back (adj.) instead of 901 = back (n.)
      const res = await service.submitAttempt(5, 77, {
        answers: [{ questionId: 248, selectedFormId: 903, hintUsed: true, responseTimeMs: 4200 }],
      });

      expect(res.correctCount).toBe(0);
      expect(res.scorePercentage).toBe(0);
      expect(res.sm2Modified).toBe(false);
      expect(res.results[0].isCorrect).toBe(false);
      expect(res.results[0].expectedPos).toBe('n.');
      expect(res.results[0].selectedPos).toBe('adj.');
      expect(res.results[0].hintUsed).toBe(true);
      expect(streakStub.recordDailyProgressAndUpdateStreak).toHaveBeenCalledTimes(1);
      expect(qr.commitTransaction).toHaveBeenCalledTimes(1);

      // Verify zero SQL writes to user_sm2_reviews
      for (const call of qr.query.mock.calls) {
        expect(String(call[0]).toLowerCase()).not.toContain('user_sm2_reviews');
      }
    });

    it('throws ConflictException when submitting an already-submitted attempt', async () => {
      const qr = {
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        query: jest.fn().mockResolvedValueOnce([
          { id: 77, userId: 5, status: 'submitted', questionsSnapshot: [], totalQuestions: 1 },
        ]),
      };
      dataSourceStub.createQueryRunner.mockReturnValue(qr);

      await expect(
        service.submitAttempt(5, 77, {
          answers: [{ questionId: 248, selectedFormId: 901, responseTimeMs: 1000 }],
        }),
      ).rejects.toThrow(ConflictException);
      expect(qr.rollbackTransaction).toHaveBeenCalledTimes(1);
    });

    it('throws BadRequestException when selectedFormId does not belong to the question options', async () => {
      const qr = {
        connect: jest.fn(),
        startTransaction: jest.fn(),
        commitTransaction: jest.fn(),
        rollbackTransaction: jest.fn(),
        release: jest.fn(),
        query: jest
          .fn()
          .mockResolvedValueOnce([
            {
              id: 77,
              userId: 5,
              status: 'in_progress',
              questionsSnapshot: [
                {
                  questionId: 1,
                  expectedFormId: 101,
                  expectedPos: 'n.',
                  wordFamilyId: 1,
                  options: [{ formId: 101, partOfSpeech: 'n.' }],
                },
              ],
              totalQuestions: 1,
            },
          ])
          .mockResolvedValueOnce([]),
      };
      dataSourceStub.createQueryRunner.mockReturnValue(qr);

      await expect(
        service.submitAttempt(5, 77, {
          answers: [{ questionId: 1, selectedFormId: 99999, responseTimeMs: 1000 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('checkAnswer validates selectedFormId immediately for Bottom Feedback Sheet and persists immutably', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([
          {
            id: 77,
            status: 'in_progress',
            questionsSnapshot: [
              {
                questionId: 1,
                questionCode: 'POS-001',
                wordFamilyId: 1,
                rootWord: 'predict',
                coreMeaningVi: 'dự đoán',
                topicId: 9,
                topicName: 'Academic & Education',
                topicNameVi: 'Học thuật',
                cefrLevel: 'A2',
                sentenceTemplate: 'made an accurate _____ about the storm.',
                completedSentence: 'made an accurate prediction about the storm.',
                translationVi: 'đưa ra dự đoán chính xác.',
                explanationVi: 'Cần danh từ.',
                grammarClueTag: 'det_adj_NOUN',
                requiresPosLabel: false,
                capitalizeOptions: false,
                expectedFormId: 101,
                expectedPos: 'n.',
                options: [
                  { label: 'A', formId: 101, word: 'prediction', displayText: 'prediction', partOfSpeech: 'n.', sourceType: 'oxford_3000', sourceTag: 'OX B1', vocabularyId: 500, vietnameseMeaning: 'sự dự đoán', morphologicalSuffix: '-tion', phonetic: '/prɪˈdɪkʃn/', audioUrl: null },
                  { label: 'B', formId: 103, word: 'predictable', displayText: 'predictable', partOfSpeech: 'adj.', sourceType: 'extension', sourceTag: '+ext', vocabularyId: null, vietnameseMeaning: 'dễ đoán', morphologicalSuffix: '-able', phonetic: null, audioUrl: null },
                ],
              },
            ],
          },
        ])
        .mockResolvedValueOnce([]);

      const checked = await service.checkAnswer(5, 77, {
        questionId: 1,
        selectedFormId: 103,
        hintUsed: true,
        responseTimeMs: 2500,
      });

      expect(checked.isCorrect).toBe(false);
      expect(checked.expectedFormId).toBe(101);
      expect(checked.selectedFormId).toBe(103);
      expect(checked.selectedPos).toBe('adj.');
      expect(checked.completedSentence).toContain('prediction');
    });
  });
});
