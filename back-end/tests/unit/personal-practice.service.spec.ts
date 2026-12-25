import { Sm2LeitnerService } from '../../src/modules/algorithm/sm2-leitner.service';
import {
  evaluatePracticeLessonOutcome,
  PersonalPracticeService,
} from '../../src/modules/reading-import/services/personal-practice.service';

describe('PersonalPracticeService (US3)', () => {
  const sm2Service = new Sm2LeitnerService();

  it('evaluates passing threshold >= 80% accurately across exact boundaries and excludes skipped deleted words', () => {
    expect(
      evaluatePracticeLessonOutcome([
        ...Array.from({ length: 79 }, () => ({ skipped: false, countsAsCorrect: true })),
        ...Array.from({ length: 21 }, () => ({ skipped: false, countsAsCorrect: false })),
      ]),
    ).toMatchObject({ effectiveTotalCount: 100, passedCount: 79, scorePercent: 79, status: 'failed' });

    expect(
      evaluatePracticeLessonOutcome([
        ...Array.from({ length: 4 }, () => ({ skipped: false, countsAsCorrect: true })),
        { skipped: false, countsAsCorrect: false },
      ]),
    ).toMatchObject({ effectiveTotalCount: 5, passedCount: 4, scorePercent: 80, status: 'passed' });

    expect(
      evaluatePracticeLessonOutcome([
        ...Array.from({ length: 12 }, () => ({ skipped: false, countsAsCorrect: true })),
        ...Array.from({ length: 4 }, () => ({ skipped: false, countsAsCorrect: false })),
      ]),
    ).toMatchObject({ effectiveTotalCount: 16, passedCount: 12, scorePercent: 75, status: 'failed' });

    expect(
      evaluatePracticeLessonOutcome([
        ...Array.from({ length: 13 }, () => ({ skipped: false, countsAsCorrect: true })),
        ...Array.from({ length: 3 }, () => ({ skipped: false, countsAsCorrect: false })),
      ]),
    ).toMatchObject({ effectiveTotalCount: 16, passedCount: 13, scorePercent: 81.25, status: 'passed' });

    // Skipped word excluded from denominator: 4/5 = 80% even with 2 skipped
    expect(
      evaluatePracticeLessonOutcome([
        ...Array.from({ length: 4 }, () => ({ skipped: false, countsAsCorrect: true })),
        { skipped: false, countsAsCorrect: false },
        { skipped: true, countsAsCorrect: false },
        { skipped: true, countsAsCorrect: false },
      ]),
    ).toMatchObject({ effectiveTotalCount: 5, passedCount: 4, skippedCount: 2, scorePercent: 80, status: 'passed' });

    // 0/0 all-skipped terminates safely without dividing by zero
    expect(
      evaluatePracticeLessonOutcome([
        { skipped: true, countsAsCorrect: false },
        { skipped: true, countsAsCorrect: false },
      ]),
    ).toMatchObject({
      effectiveTotalCount: 0,
      passedCount: 0,
      skippedCount: 2,
      scorePercent: null,
      status: 'no_valid_items',
    });
  });

  it('enforces strict same-POS & same-topic distractors (fallback to typing when <3 valid) and skips dictation when audioUrl is missing', async () => {
    const vocabs = [
      {
        id: 1,
        userId: 10,
        word: 'mitigate',
        partOfSpeech: 'v.',
        topicId: 2,
        phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
        vietnameseMeaning: 'làm giảm nhẹ',
        userNote: 'note 1',
        latestContextSentence: 'Mitigate climate risk.',
        audioUrl: 'https://cdn.example.com/mitigate.mp3',
      },
      {
        id: 2,
        userId: 10,
        word: 'policy',
        partOfSpeech: 'n.',
        topicId: 3,
        phonetic: '/ˈpɒl.ə.si/',
        vietnameseMeaning: 'chính sách',
        userNote: null,
        latestContextSentence: 'Public policy matters.',
        audioUrl: null,
      },
      {
        id: 3,
        userId: 10,
        word: 'resilient',
        partOfSpeech: 'adj.',
        topicId: 2,
        phonetic: '/rɪˈzɪl.jənt/',
        vietnameseMeaning: 'kiên cường',
        userNote: null,
        latestContextSentence: 'Resilient systems.',
        audioUrl: null, // missing audio -> dictation must fallback to typing!
      },
      {
        id: 4,
        userId: 10,
        word: 'rareterm',
        partOfSpeech: 'exclam.',
        topicId: 9,
        phonetic: '/reə/',
        vietnameseMeaning: 'từ hiếm',
        userNote: null,
        latestContextSentence: null,
        audioUrl: null,
      },
    ];

    const oxfordRepo = {
      find: jest.fn(async ({ where }: any) => {
        if (where.partOfSpeech === 'v.' && where.topicId === 2) {
          return [
            { word: 'mitigate', vietnameseMeaning: 'làm giảm nhẹ' },
            { word: 'reduce', vietnameseMeaning: 'cắt giảm' },
            { word: 'pollute', vietnameseMeaning: 'gây ô nhiễm' },
            { word: 'protect', vietnameseMeaning: 'bảo vệ' },
          ];
        }
        // Fewer than 3 valid distractors for rare POS/topic
        return [{ word: 'onlyone', vietnameseMeaning: 'duy nhất' }];
      }),
    };

    const service = new PersonalPracticeService(
      {} as any,
      { find: jest.fn().mockResolvedValue(vocabs) } as any,
      {} as any,
      {} as any,
      oxfordRepo as any,
      sm2Service,
    );

    const session = await service.createPracticeSession(10, { vocabIds: [1, 2, 3, 4] });
    expect(session.passingThresholdPercent).toBe(80);
    expect(session.flashcards).toHaveLength(4);
    expect(session.questions).toHaveLength(4);

    // #0 (mitigate): valid 3 same-POS & same-topic distractors -> multiple_choice with 4 options
    expect(session.questions[0].exerciseType).toBe('multiple_choice');
    expect(session.questions[0].options).toHaveLength(4);
    expect(session.questions[0].options).toContain('làm giảm nhẹ');
    expect(oxfordRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { partOfSpeech: 'v.', topicId: 2 } }),
    );

    // #2 (resilient): mixed mode allows dictation with TTS fallback when audioUrl is null (FR-009c)
    expect(session.questions[2].exerciseType).toBe('dictation');
    expect(session.questions[2].spokenWord).toBe('resilient');

    // #1 (policy): typing mode includes clozeSentence with masked blank
    expect(session.questions[1].exerciseType).toBe('typing');
    expect(session.questions[1].clozeSentence).toContain('_____');

    // #3 (rareterm): preferred multiple_choice (3 % 3 === 0) but <3 distractors -> must fallback to typing
    expect(session.questions[3].exerciseType).toBe('typing');

    // Explicit full-lesson practiceMode = 'dictation' -> all 4 questions are dictation
    const dictSession = await service.createPracticeSession(10, {
      vocabIds: [1, 2, 3, 4],
      practiceMode: 'dictation',
    });
    expect(dictSession.questions).toHaveLength(4);
    expect(dictSession.questions.every((q) => q.exerciseType === 'dictation')).toBe(true);
    expect(dictSession.questions.map((q) => q.spokenWord)).toEqual([
      'mitigate',
      'policy',
      'resilient',
      'rareterm',
    ]);

    // Explicit full-lesson practiceMode = 'typing' -> all 4 questions are typing (fill-in-blank)
    const typingSession = await service.createPracticeSession(10, {
      vocabIds: [1, 2, 3, 4],
      practiceMode: 'typing',
    });
    expect(typingSession.questions).toHaveLength(4);
    expect(typingSession.questions.every((q) => q.exerciseType === 'typing')).toBe(true);
    expect(typingSession.questions[0].clozeSentence).toContain('_____');
  });

  it('grades typing near-match (distance <= 1) as countsAsCorrect=true, updates SM-2, and handles mid-session deleted word safely', async () => {
    const savedSm2: any[] = [];
    const readingVocabRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where.id === 101) {
          return {
            id: 101,
            userId: 10,
            word: 'mitigate',
            partOfSpeech: 'v.',
            topicId: 2,
            vietnameseMeaning: 'làm giảm nhẹ',
          };
        }
        return null;
      }),
    };
    const sm2Repo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: (x: any) => x,
      save: jest.fn(async (row: any) => {
        savedSm2.push(row);
        return row;
      }),
    };

    const service = new PersonalPracticeService(
      {} as any,
      readingVocabRepo as any,
      {} as any,
      sm2Repo as any,
      {} as any,
      sm2Service,
    );

    // Adjacent transposition ("mitgiate" -> distance 1 from "mitigate")
    const nearMatch = await service.submitPracticeAnswer(10, {
      userReadingVocabId: 101,
      exerciseType: 'typing',
      answer: 'mitgiate',
    });
    expect(nearMatch.skipped).toBe(false);
    expect(nearMatch.evaluation).toBe('near_match');
    expect(nearMatch.countsAsCorrect).toBe(true);
    expect(nearMatch.sm2?.repetitions).toBe(1);
    expect(nearMatch.sm2?.leitnerBox).toBe(2);
    expect(savedSm2).toHaveLength(1);

    // Deleted word mid-session -> skipped=true
    const deletedRes = await service.submitPracticeAnswer(10, {
      userReadingVocabId: 999,
      exerciseType: 'typing',
      answer: 'anything',
    });
    expect(deletedRes.skipped).toBe(true);
    expect(deletedRes.skipReason).toBe('word_deleted');
    expect(deletedRes.countsAsCorrect).toBe(false);
    expect(deletedRes.sm2).toBeNull();
  });
});
