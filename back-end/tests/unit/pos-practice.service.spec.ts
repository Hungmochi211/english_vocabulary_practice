import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  buildConfusionMatrixResult,
  formatOptionDisplayText,
  PosPracticeService,
  rankByRecencyWithShuffle,
  selectPosQuestionsForAttempt,
  stripAnswersFromPosSnapshot,
} from '../../src/modules/pos-practice/pos-practice.service';
import { PosQuestionSnapshot } from '../../src/modules/pos-practice/entities/pos-quiz-attempt.entity';

describe('PosPracticeService & Pure Utilities (005-contextual-topic-review)', () => {
  describe('formatOptionDisplayText', () => {
    it('keeps lowercase plain text for standard non-homograph mid-sentence blanks', () => {
      expect(formatOptionDisplayText('prediction', 'n.', false, false)).toBe('prediction');
    });

    it('omits POS labels (n./v./adj./adv.) even on homograph words so options never spoil part of speech', () => {
      expect(formatOptionDisplayText('back', 'n.', false, true)).toBe('back');
      expect(formatOptionDisplayText('fast', 'adv.', false, true)).toBe('fast');
    });

    it('capitalizes first letter for sentence-initial blanks (5 questions) without appending POS', () => {
      expect(formatOptionDisplayText('sadly', 'adv.', true, false)).toBe('Sadly');
      expect(formatOptionDisplayText('interest', 'v.', true, true)).toBe('Interest');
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

    it('never exposes POS labels on options before submission even when requiresPosLabel is true', () => {
      const homographSnap = [{ ...sampleSnapshot[0], requiresPosLabel: true }];
      const pub = stripAnswersFromPosSnapshot(homographSnap);
      expect(pub[0].options.every((o) => o.partOfSpeech === null)).toBe(true);
      expect(pub[0].options.every((o) => !/\((n|v|adj|adv)\.\)/.test(o.displayText))).toBe(true);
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
      expect(res.questions[0].options.every((o) => o.displayText === 'back' && o.partOfSpeech === null)).toBe(true);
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
            { label: 'A', formId: 901, word: 'prediction', displayText: 'prediction', partOfSpeech: 'n.', sourceType: 'oxford_3000', sourceTag: 'OX B1', vocabularyId: 10, vietnameseMeaning: 'sự dự đoán', morphologicalSuffix: '-tion', phonetic: '/prɪˈdɪkʃn/', audioUrl: null },
            { label: 'B', formId: 902, word: 'predict', displayText: 'predict', partOfSpeech: 'v.', sourceType: 'oxford_3000', sourceTag: 'OX A2', vocabularyId: 11, vietnameseMeaning: 'dự đoán', morphologicalSuffix: 'zero_derivation', phonetic: '/prɪˈdɪkt/', audioUrl: null },
            { label: 'C', formId: 903, word: 'predictable', displayText: 'predictable', partOfSpeech: 'adj.', sourceType: 'extension', sourceTag: '+ext', vocabularyId: null, vietnameseMeaning: 'dễ đoán', morphologicalSuffix: '-able', phonetic: null, audioUrl: null },
            { label: 'D', formId: 904, word: 'predictably', displayText: 'predictably', partOfSpeech: 'adv.', sourceType: 'extension', sourceTag: '+ext', vocabularyId: null, vietnameseMeaning: 'một cách dễ đoán', morphologicalSuffix: '-ably/-ibly', phonetic: null, audioUrl: null },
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

    it('getAttemptForResume restores in-progress attempt with answered results and points to first unanswered question', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([
          {
            id: 88,
            mode: 'standard',
            status: 'in_progress',
            totalQuestions: 2,
            startedAt: new Date('2026-12-19T09:00:00Z'),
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
                ],
              },
              {
                questionId: 2,
                questionCode: 'POS-002',
                wordFamilyId: 2,
                rootWord: 'define',
                coreMeaningVi: 'định nghĩa',
                topicId: 9,
                topicName: 'Academic & Education',
                topicNameVi: 'Học thuật',
                cefrLevel: 'B1',
                sentenceTemplate: 'You should _____ review the glossary.',
                completedSentence: 'You should definitely review the glossary.',
                translationVi: 'Bạn chắc chắn nên xem lại.',
                explanationVi: 'Cần trạng từ.',
                grammarClueTag: 'aux_ADV_verb',
                requiresPosLabel: false,
                capitalizeOptions: false,
                expectedFormId: 204,
                expectedPos: 'adv.',
                options: [
                  { label: 'A', formId: 204, word: 'definitely', displayText: 'definitely', partOfSpeech: 'adv.', sourceType: 'oxford_3000', sourceTag: 'OX A2', vocabularyId: 502, vietnameseMeaning: 'chắc chắn', morphologicalSuffix: '-ly', phonetic: '/ˈdefɪnətli/', audioUrl: null },
                ],
              },
            ],
          },
        ])
        .mockResolvedValueOnce([
          {
            questionId: 1,
            selectedFormId: 101,
            selectedPos: 'n.',
            isCorrect: true,
            hintUsed: false,
            responseTimeMs: 1800,
          },
        ]);

      const resumed = await service.getAttemptForResume(5, 88);
      expect(resumed.attemptId).toBe(88);
      expect(resumed.answeredCount).toBe(1);
      expect(resumed.nextQuestionIndex).toBe(1);
      expect(resumed.checkedResults).toHaveLength(1);
      expect(resumed.questions[1].questionId).toBe(2);
      expect((resumed.questions[1] as any).expectedFormId).toBeUndefined();
    });

    it('US2-AS5: weakness_drill queries latest status via DISTINCT ON and excludes questions later answered correctly', async () => {
      const makeQuestion = (id: number, expectedPos: 'n.' | 'v.' | 'adj.' | 'adv.') => ({
        questionId: id,
        questionCode: `POS-${String(id).padStart(3, '0')}`,
        wordFamilyId: id,
        rootWord: `word${id}`,
        coreMeaningVi: `nghia ${id}`,
        topicId: 1,
        topicName: 'Topic 1',
        topicNameVi: 'Chủ đề 1',
        cefrLevel: 'B1',
        sentenceTemplate: `Sentence ${id} _____ here.`,
        completedSentence: `Sentence ${id} ans here.`,
        translationVi: 'Dich',
        explanationVi: 'Giai thich',
        grammarClueTag: 'det_adj_NOUN',
        requiresPosLabel: false,
        capitalizeOptions: false,
        expectedFormId: id * 10 + 1,
        expectedPos,
      });

      const makeForms = (id: number) => [
        { formId: id * 10 + 1, wordFamilyId: id, partOfSpeech: 'n.', word: `n${id}`, vietnameseMeaning: 'n', sourceType: 'oxford_3000', sourceTag: 'OX', vocabularyId: id, morphologicalSuffix: null, phonetic: null, audioUrl: null },
        { formId: id * 10 + 2, wordFamilyId: id, partOfSpeech: 'v.', word: `v${id}`, vietnameseMeaning: 'v', sourceType: 'oxford_3000', sourceTag: 'OX', vocabularyId: id + 100, morphologicalSuffix: null, phonetic: null, audioUrl: null },
        { formId: id * 10 + 3, wordFamilyId: id, partOfSpeech: 'adj.', word: `adj${id}`, vietnameseMeaning: 'adj', sourceType: 'extension', sourceTag: '+ext', vocabularyId: null, morphologicalSuffix: null, phonetic: null, audioUrl: null },
        { formId: id * 10 + 4, wordFamilyId: id, partOfSpeech: 'adv.', word: `adv${id}`, vietnameseMeaning: 'adv', sourceType: 'extension', sourceTag: '+ext', vocabularyId: null, morphologicalSuffix: null, phonetic: null, audioUrl: null },
      ];

      // 1. Matching active questions: Q1 (was wrong then fixed), Q2 (still wrong), Q3 (unseen adv.), Q4 (unseen n.)
      dataSourceStub.query.mockResolvedValueOnce([
        makeQuestion(1, 'n.'),
        makeQuestion(2, 'adv.'),
        makeQuestion(3, 'adv.'),
        makeQuestion(4, 'n.'),
      ]);
      // 2. Latest answer status per question (DISTINCT ON): Q1 is now TRUE, Q2 is FALSE
      dataSourceStub.query.mockResolvedValueOnce([
        { questionId: 1, expectedPos: 'n.', latestIsCorrect: true, lastAnsweredAt: new Date('2026-12-20T09:10:00Z') },
        { questionId: 2, expectedPos: 'adv.', latestIsCorrect: false, lastAnsweredAt: new Date('2026-12-20T09:05:00Z') },
      ]);
      // 3. Forms for selected questions (Q2 and Q3)
      dataSourceStub.query.mockResolvedValueOnce([...makeForms(2), ...makeForms(3)]);
      // 4. INSERT pos_quiz_attempts
      dataSourceStub.query.mockResolvedValueOnce([{ id: 91, startedAt: new Date('2026-12-20T09:20:00Z') }]);

      const res = await service.startAttempt(5, { mode: 'weakness_drill', count: 2 });

      // Verify SQL uses DISTINCT ON (question_id) to inspect latest answer status
      const historySql = String(dataSourceStub.query.mock.calls[1][0]);
      expect(historySql).toMatch(/DISTINCT\s+ON\s*\(\s*question_id\s*\)/i);

      // Q2 (unresolved wrong) comes first, Q3 (unseen weak POS 'adv.') comes second; Q1 (already fixed) is excluded!
      expect(res.questions.map((q) => q.questionId)).toEqual([2, 3]);
    });

    it('US2-AS6: standard mode avoids repeating recently answered questions across consecutive sessions', async () => {
      const questions = Array.from({ length: 12 }, (_, idx) => ({
        questionId: idx + 1,
        expectedPos: 'n.' as const,
      }));
      // Session 1 just answered Q1..Q6 recently; Q7..Q12 are unseen
      const latestHistory = [1, 2, 3, 4, 5, 6].map((id, i) => ({
        questionId: id,
        expectedPos: 'n.' as const,
        latestIsCorrect: true,
        lastAnsweredAt: new Date(Date.UTC(2026, 11, 20, 9, 0, i)),
      }));

      const session2 = selectPosQuestionsForAttempt(questions, 'standard', 6, latestHistory);
      const session2Ids = new Set(session2.map((q) => q.questionId));
      // Zero overlap with Session 1 (Q1..Q6); picks all unseen Q7..Q12
      expect(session2).toHaveLength(6);
      for (let id = 1; id <= 6; id += 1) {
        expect(session2Ids.has(id)).toBe(false);
      }

      // Now Session 2 also answered Q7..Q12 at 09:05 -> Session 3 must pick from oldest wave (Q1..Q6), 0 overlap with Session 2
      const latestHistoryAfterS2 = [
        ...latestHistory,
        ...[7, 8, 9, 10, 11, 12].map((id, i) => ({
          questionId: id,
          expectedPos: 'n.' as const,
          latestIsCorrect: true,
          lastAnsweredAt: new Date(Date.UTC(2026, 11, 20, 9, 5, i)),
        })),
      ];
      const session3 = selectPosQuestionsForAttempt(questions, 'standard', 6, latestHistoryAfterS2);
      const session3Ids = new Set(session3.map((q) => q.questionId));
      expect(session3).toHaveLength(6);
      for (let id = 7; id <= 12; id += 1) {
        expect(session3Ids.has(id)).toBe(false);
      }
    });

    it('rankByRecencyWithShuffle preserves minimum overlap when pool is smaller than 2x requestedCount', () => {
      const pool = [1, 2, 3, 4, 5].map((id) => ({ questionId: id }));
      const lastSeen = new Map<number, number>([
        [1, 1000],
        [2, 2000],
        [3, 3000],
      ]);
      // Q4 & Q5 are unseen -> must appear before Q1..Q3
      const ranked = rankByRecencyWithShuffle(pool, lastSeen, 3);
      const firstTwoIds = new Set(ranked.slice(0, 2).map((q) => q.questionId));
      expect(firstTwoIds).toEqual(new Set([4, 5]));
    });

    it('US2-AS7: getFiltersOverview returns combinations array grouped by topic, cefrLevel, targetPos, requiresPosLabel', async () => {
      dataSourceStub.query
        .mockResolvedValueOnce([{ totalQuestions: 10, homographQuestions: 3, sentenceInitialQuestions: 1 }])
        .mockResolvedValueOnce([{ topicId: 9, code: 'academic', name: 'Academic', nameVi: 'Học thuật', questionCount: 10 }])
        .mockResolvedValueOnce([{ level: 'B1', count: 10 }])
        .mockResolvedValueOnce([{ partOfSpeech: 'n.', count: 6 }, { partOfSpeech: 'v.', count: 4 }])
        .mockResolvedValueOnce([
          { topicId: 9, cefrLevel: 'B1', targetPos: 'n.', requiresPosLabel: false, count: 4 },
          { topicId: 9, cefrLevel: 'B1', targetPos: 'n.', requiresPosLabel: true, count: 2 },
          { topicId: 9, cefrLevel: 'B1', targetPos: 'v.', requiresPosLabel: true, count: 1 },
          { topicId: 9, cefrLevel: 'B1', targetPos: 'v.', requiresPosLabel: false, count: 3 },
        ]);

      const overview = await service.getFiltersOverview();
      expect(overview.combinations).toEqual([
        { topicId: 9, cefrLevel: 'B1', targetPos: 'n.', requiresPosLabel: false, count: 4 },
        { topicId: 9, cefrLevel: 'B1', targetPos: 'n.', requiresPosLabel: true, count: 2 },
        { topicId: 9, cefrLevel: 'B1', targetPos: 'v.', requiresPosLabel: true, count: 1 },
        { topicId: 9, cefrLevel: 'B1', targetPos: 'v.', requiresPosLabel: false, count: 3 },
      ]);
    });
  });
});
