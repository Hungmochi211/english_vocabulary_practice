import { AiToolsService } from '../../src/modules/ai-chat/services/ai-tools.service';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('AiToolsService — Tool 2: get_user_study_status (T027 — US2-AS1..3)', () => {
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

  it('US2-AS1: Returns exact dueCount, streak, 5 Leitner boxes, completed lessons and streak reminder for authenticated user', async () => {
    // 1. User profile
    dataSourceStub.query.mockResolvedValueOnce([
      { id: 10, fullName: 'Nguyễn Văn A', targetLevel: 'B1' },
    ]);
    // 2. Streak row
    dataSourceStub.query.mockResolvedValueOnce([
      { currentStreak: 4, longestStreak: 9, lastStudyDate: '2026-12-16' },
    ]);
    // 3. Daily study log today (UTC+7)
    dataSourceStub.query.mockResolvedValueOnce([
      { streakQualified: false, wordsLearned: 0, wordsReviewed: 2 },
    ]);
    // 4. SM-2 due count & 5 Leitner boxes
    dataSourceStub.query.mockResolvedValueOnce([
      {
        dueCount: 12,
        totalTrackedWords: 45,
        box1: 12,
        box2: 10,
        box3: 8,
        box4: 9,
        box5: 6,
      },
    ]);
    // 5. Completed lessons & total lessons
    dataSourceStub.query.mockResolvedValueOnce([
      { completedLessons: 3, totalLessons: 239 },
    ]);

    const res = await service.getUserStudyStatus(10, new Date('2026-12-17T04:00:00.000Z'));

    expect(res.userId).toBe(10);
    expect(res.dueReviewsCount).toBe(12);
    expect(res.currentStreak).toBe(4);
    expect(res.longestStreak).toBe(9);
    expect(res.completedToday).toBe(false);
    expect(res.leitnerBoxes).toEqual({ box1: 12, box2: 10, box3: 8, box4: 9, box5: 6 });
    expect(res.completedLessonsCount).toBe(3);
    expect(res.suggestedAction).toMatch(/10 từ ôn tập/i);
  });

  it('US2-AS2: Strictly binds all SQL queries to authenticated JWT userId (never leaks another learner)', async () => {
    dataSourceStub.query
      .mockResolvedValueOnce([{ id: 10, fullName: 'Learner A', targetLevel: 'A2' }])
      .mockResolvedValueOnce([{ currentStreak: 4, longestStreak: 4, lastStudyDate: '2026-12-16' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ dueCount: 12, totalTrackedWords: 12, box1: 12, box2: 0, box3: 0, box4: 0, box5: 0 }])
      .mockResolvedValueOnce([{ completedLessons: 1, totalLessons: 239 }]);

    const res = await service.getUserStudyStatus(10);

    expect(res.userId).toBe(10);
    // Every single query executed must scope to userId = 10, never another userId
    for (const call of dataSourceStub.query.mock.calls) {
      const params = call[1] as unknown[];
      expect(params[0]).toBe(10);
    }
  });

  it('US2-AS3: New learner with 0 due words and 0 streak gets suggestion to start Lesson 1 at targetLevel', async () => {
    dataSourceStub.query
      .mockResolvedValueOnce([{ id: 99, fullName: 'New Learner', targetLevel: 'A1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ dueCount: 0, totalTrackedWords: 0, box1: 0, box2: 0, box3: 0, box4: 0, box5: 0 }])
      .mockResolvedValueOnce([{ completedLessons: 0, totalLessons: 239 }]);

    const res = await service.getUserStudyStatus(99);

    expect(res.dueReviewsCount).toBe(0);
    expect(res.currentStreak).toBe(0);
    expect(res.completedLessonsCount).toBe(0);
    expect(res.targetLevel).toBe('A1');
    expect(res.suggestedAction).toMatch(/Bài học 1.*A1/i);
  });
});
