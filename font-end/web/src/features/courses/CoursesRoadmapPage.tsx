import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  DuoBoltIcon,
  DuoCardsIcon,
  DuoCrownIcon,
  DuoFlameIcon,
  DuoLessonCompleteIcon,
  DuoLessonStarIcon,
  DuoLockIcon,
  DuoNotebookIcon,
  DuoPlayIcon,
  DuoStarIcon,
  DuoTargetIcon,
  DuoTrophyIcon,
} from '@/components/common/DuoIcons';
import { learningApi } from '@/services/api/learning.api';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { statsApi } from '@/services/api/stats.api';
import { EmptyState, ErrorRetryBox, Skeleton } from '@/components/common/CommonUi';
import { CustomSelect } from '@/components/common/CustomSelect';
import { MimiMascot, type MimiMood } from '@/components/common/MimiMascot';
import { CefrLevelBadge } from '@/components/common/VocabBadges';
import { StageBadge } from '@/components/common/StageBadge';
import { formatXp } from '@/utils/formatters';
import type { CefrLevel, LessonProgressItem } from '@/types/models';

const CEFR_OPTIONS: Array<{ value: CefrLevel | ''; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
];

function formatLessonTitle(orderIndex: number, rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/^(?:(?:bài|lesson)\s*\d+\s*(?:[:–—-]\s*)?)+/i, '')
    .trim();
  return cleaned ? `Bài ${orderIndex}: ${cleaned}` : `Bài ${orderIndex}`;
}

const UNIT_THEMES: Record<
  CefrLevel,
  { banner: string; border: string; badge: string; nodeClass: string }
> = {
  A1: {
    banner: 'bg-[#FF9600]',
    border: 'border-b-[5px] border-[#E07A00]',
    badge: 'bg-white/25 text-white',
    nodeClass: 'duo-node-orange',
  },
  A2: {
    banner: 'bg-[#1CB0F6]',
    border: 'border-b-[5px] border-[#1899D6]',
    badge: 'bg-white/25 text-white',
    nodeClass: 'duo-node-blue',
  },
  B1: {
    banner: 'bg-[#58CC02]',
    border: 'border-b-[5px] border-[#46A302]',
    badge: 'bg-white/25 text-white',
    nodeClass: 'duo-node-green',
  },
  B2: {
    banner: 'bg-[#CE82FF]',
    border: 'border-b-[5px] border-[#A560E8]',
    badge: 'bg-white/25 text-white',
    nodeClass: 'duo-node-indigo',
  },
};

const UNIT_MASCOT_MOODS: MimiMood[] = ['hello', 'flashcard', 'read', 'speak', 'cheer', 'teach'];

// Winding S-curve horizontal offsets (desktop) so path feels playful like Duolingo Web
const WINDING_OFFSETS = [0, -48, -72, -48, 0, 48, 72, 48];

interface LessonUnitGroup {
  key: string;
  unitNumber: number;
  cefrLevel: CefrLevel;
  topicId: number;
  topicName: string;
  lessons: LessonProgressItem[];
}

export function CoursesRoadmapPage() {
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);

  const topicsQuery = useQuery({
    queryKey: ['topics'],
    queryFn: () => vocabularyApi.listTopics(),
    staleTime: 10 * 60_000,
  });

  const lessonsQuery = useQuery({
    queryKey: ['learning', 'lessons', selectedLevel, selectedTopicId],
    queryFn: () => learningApi.listLessons({ level: selectedLevel, topicId: selectedTopicId }),
  });

  const overviewQuery = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
  });

  const leaderboardQuery = useQuery({
    queryKey: ['stats', 'leaderboard', 5],
    queryFn: () => statsApi.getWeeklyLeaderboard(5),
  });

  const topics = topicsQuery.data ?? [];
  const lessons = lessonsQuery.data ?? [];
  const overview = overviewQuery.data;
  const leaderboard = leaderboardQuery.data ?? [];

  const units = useMemo<LessonUnitGroup[]>(() => {
    const map = new Map<string, LessonUnitGroup>();
    let unitSeq = 1;
    for (const lesson of lessons) {
      const key = `${lesson.cefrLevel}-${lesson.topicId}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          unitNumber: unitSeq++,
          cefrLevel: lesson.cefrLevel,
          topicId: lesson.topicId,
          topicName: lesson.topicName || 'Tổng hợp',
          lessons: [],
        };
        map.set(key, group);
      }
      group.lessons.push(lesson);
    }
    return Array.from(map.values());
  }, [lessons]);

  const activeLessonId = useMemo(() => {
    const nextUnlocked = lessons.find((l) => l.isUnlocked && !l.isCompleted);
    return nextUnlocked?.lessonId ?? lessons[0]?.lessonId ?? null;
  }, [lessons]);

  const completedCount = lessons.filter((l) => l.isCompleted).length;
  const currentUserRank = leaderboard.find((m) => m.isCurrentUser);
  const todayPoint = overview?.last7Days?.[overview.last7Days.length - 1];
  const todayWords = (todayPoint?.wordsStudied ?? 0) + (todayPoint?.reviewsCompleted ?? 0);
  const dailyWordTarget = 15;
  const dailyWordProgress = Math.min(100, Math.round((todayWords / dailyWordTarget) * 100));

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* CENTER COLUMN: Duolingo-style Unit Banners & Winding Node Path */}
        <div className="space-y-6 lg:col-span-8">
          <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:flex-row sm:items-center">
            <div>
              <h1 className="font-heading text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Khóa học &amp; Lộ trình học
              </h1>
              <p className="mt-1.5 text-sm font-medium text-slate-600 sm:text-base">
                Học hết thẻ từ rồi làm bài thực hành để mở khóa bài kế tiếp.
              </p>
            </div>
            <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-2xl border-2 border-emerald-200 bg-emerald-50/80 px-4 py-2 text-sm font-extrabold text-emerald-800 sm:self-auto">
              <DuoTargetIcon size={20} />
              <span>
                {completedCount}/{lessons.length} bài hoàn thành
              </span>
            </div>
          </header>

          {/* Filter Bar: CEFR + Topic */}
          <section className="flex flex-col gap-3 rounded-3xl border-2 border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div
              className="sidebar-scroll flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0"
              role="group"
              aria-label="Lọc theo trình độ"
            >
              {CEFR_OPTIONS.map((opt) => {
                const active = selectedLevel === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSelectedLevel(opt.value)}
                    aria-pressed={active}
                    className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-extrabold sm:px-4 sm:py-2.5 ${
                      active ? 'duo-btn-orange' : 'duo-btn-ghost'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="topic-filter" className="text-sm font-bold text-slate-600">
                Chủ đề:
              </label>
              <CustomSelect
                id="topic-filter"
                ariaLabel="Lọc theo chủ đề"
                value={selectedTopicId ? String(selectedTopicId) : ''}
                onChange={(val) => setSelectedTopicId(val ? Number(val) : null)}
                options={[
                  { value: '', label: 'Tất cả chủ đề' },
                  ...topics.map((topic) => ({ value: String(topic.id), label: topic.name })),
                ]}
                align="right"
              />
            </div>
          </section>

          {/* Units & Winding Lesson Path */}
          {lessonsQuery.isError ? (
            <ErrorRetryBox
              message="Không thể tải danh sách bài học. Vui lòng thử lại."
              onRetry={() => void lessonsQuery.refetch()}
            />
          ) : lessonsQuery.isLoading ? (
            <div className="space-y-5">
              <Skeleton className="h-24 w-full rounded-2xl" />
              <div className="flex flex-col items-center gap-6 py-4">
                <Skeleton className="h-20 w-20 rounded-full" />
                <Skeleton className="h-20 w-20 rounded-full" />
                <Skeleton className="h-20 w-20 rounded-full" />
              </div>
            </div>
          ) : lessons.length === 0 ? (
            <EmptyState
              title="Không tìm thấy bài học phù hợp"
              description="Thử chọn trình độ hoặc chủ đề khác để tiếp tục hành trình học từ vựng."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLevel('');
                    setSelectedTopicId(null);
                  }}
                  className="duo-btn-orange rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  Đặt lại bộ lọc
                </button>
              }
            />
          ) : (
            <div className="space-y-8">
              {units.map((unit, unitIdx) => {
                const theme = UNIT_THEMES[unit.cefrLevel] ?? UNIT_THEMES.A1;
                const unitDoneCount = unit.lessons.filter((l) => l.isCompleted).length;
                const unitAllDone = unitDoneCount === unit.lessons.length && unit.lessons.length > 0;
                const unitMood: MimiMood = unitAllDone
                  ? 'trophy'
                  : UNIT_MASCOT_MOODS[unitIdx % UNIT_MASCOT_MOODS.length];

                return (
                  <section key={unit.key} className="space-y-5">
                    {/* Duolingo-style Unit Header Banner */}
                    <div
                      className={`flex flex-col justify-between gap-3 rounded-3xl p-6 text-white shadow-sm sm:flex-row sm:items-center ${theme.banner} ${theme.border}`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <StageBadge stage={unit.unitNumber} completed={unitAllDone} />
                          <CefrLevelBadge level={unit.cefrLevel} variant="icon" size="sm" />
                          <span className="text-sm font-bold text-white/90">
                            {unitDoneCount}/{unit.lessons.length} bài hoàn thành
                          </span>
                        </div>
                        <h2 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-white">
                          {unit.topicName}
                        </h2>
                      </div>

                      <Link
                        to={`/dictionary?topicId=${unit.topicId}`}
                        className="inline-flex shrink-0 items-center gap-2 self-start rounded-2xl border-2 border-white/35 border-b-4 bg-white/15 px-4 py-2.5 text-sm font-extrabold uppercase tracking-wide text-white backdrop-blur-xs transition-all duration-150 hover:-translate-y-0.5 hover:bg-white/25 hover:shadow-md active:translate-y-0.5 active:border-b-2 sm:self-auto"
                      >
                        <DuoNotebookIcon size={19} />
                        <span>Sổ tay từ vựng</span>
                      </Link>
                    </div>

                    {/* Winding Path Area with Companion Mimi */}
                    <div className="relative rounded-3xl border-2 border-slate-200/90 bg-white px-5 py-8 sm:px-8">
                      {/* Companion Orange Mimi floating beside the path on desktop */}
                      <div className="pointer-events-none hidden flex-col items-center sm:flex sm:absolute sm:top-10 sm:right-6">
                        <div className="duo-hero-float">
                          <MimiMascot
                            mood={unitMood}
                            size={122}
                            alt={`Mèo Mimi đồng hành chặng ${unit.topicName}`}
                          />
                        </div>
                        <span className="mt-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800">
                          {unitAllDone ? 'Xuất sắc!' : 'Cùng học nhé!'}
                        </span>
                      </div>

                      <ol className="relative mx-auto flex max-w-lg flex-col items-center gap-7">
                        {unit.lessons.map((lesson, idx) => {
                          const openPercent =
                            lesson.wordCount > 0
                              ? Math.round((lesson.openedCount / lesson.wordCount) * 100)
                              : 0;
                          const isCurrent = lesson.lessonId === activeLessonId && lesson.isUnlocked;
                          const offsetPx = WINDING_OFFSETS[idx % WINDING_OFFSETS.length];
                          const ringRadius = 44;
                          const ringCirc = 2 * Math.PI * ringRadius;
                          const ringDashOffset = ringCirc * (1 - openPercent / 100);

                          return (
                            <li
                              key={lesson.lessonId}
                              className="flex w-full flex-col items-center"
                            >
                              {/* Node + Floating START Pill */}
                              <div
                                className="relative flex flex-col items-center transition-transform"
                                style={{ transform: `translateX(${offsetPx}px)` }}
                              >
                                {isCurrent && (
                                  <div className="duo-start-pill mb-2 rounded-xl border-2 border-slate-200 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FF9600] shadow-xs">
                                    BẮT ĐẦU
                                  </div>
                                )}

                                <div className="relative flex h-[96px] w-[96px] items-center justify-center">
                                  {lesson.isUnlocked ? (
                                    <Link
                                      to={`/courses/${lesson.lessonId}/study`}
                                      draggable={false}
                                      aria-label={`Mở ${formatLessonTitle(lesson.orderIndex, lesson.title)}`}
                                      className="relative flex h-[96px] w-[96px] items-center justify-center rounded-full transition-transform duration-100 hover:-translate-y-0.5 active:translate-y-1 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FF9600]/40"
                                    >
                                      {lesson.isCompleted ? (
                                        <DuoLessonCompleteIcon size={96} className="h-full w-full" />
                                      ) : (
                                        <>
                                          <DuoLessonStarIcon size={96} className="h-full w-full" />
                                          {openPercent > 0 && (
                                            <svg
                                              className="pointer-events-none absolute inset-0 -rotate-90"
                                              width="96"
                                              height="96"
                                              viewBox="0 0 96 96"
                                              aria-hidden="true"
                                            >
                                              <circle
                                                cx="48"
                                                cy="48"
                                                r={ringRadius}
                                                fill="none"
                                                stroke="#FF9600"
                                                strokeWidth="6"
                                                strokeLinecap="round"
                                                strokeDasharray={ringCirc}
                                                strokeDashoffset={ringDashOffset}
                                              />
                                            </svg>
                                          )}
                                        </>
                                      )}
                                    </Link>
                                  ) : (
                                    <div
                                      aria-label={`Bài ${lesson.orderIndex} đang khóa`}
                                      className="flex h-[68px] w-[72px] -translate-y-[3px] cursor-not-allowed items-center justify-center rounded-full bg-slate-200 shadow-[0_6px_0_0_#cbd5e1]"
                                    >
                                      <DuoLockIcon size={28} />
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Compact Lesson Card directly beneath each Node */}
                              <article
                                className={`mt-2 w-full rounded-2xl border-2 p-4 transition ${
                                  isCurrent
                                    ? 'border-[#FF9600]/60 bg-amber-50/40 shadow-xs'
                                    : lesson.isUnlocked
                                      ? 'border-slate-200 bg-white'
                                      : 'border-slate-200/70 bg-slate-50/80 opacity-85'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h3 className="font-heading text-base font-extrabold text-slate-900 sm:text-lg">
                                    {formatLessonTitle(lesson.orderIndex, lesson.title)}
                                  </h3>

                                  {lesson.isCompleted ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                                      <DuoCrownIcon size={16} />
                                      <span>
                                        Đạt {lesson.bestScore !== null ? `${lesson.bestScore}%` : '≥ 80%'}
                                      </span>
                                    </span>
                                  ) : lesson.isUnlocked ? (
                                    <span className="rounded-full bg-sky-50 px-3 py-1 text-xs font-extrabold text-sky-700">
                                      {lesson.openedCount}/{lesson.wordCount} thẻ ({openPercent}%)
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-3 py-1 text-xs font-bold text-slate-600">
                                      <DuoLockIcon size={14} />
                                      <span>Đang khóa</span>
                                    </span>
                                  )}
                                </div>

                                <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                                  {lesson.isUnlocked ? (
                                    <>
                                      <Link
                                        to={`/courses/${lesson.lessonId}/study`}
                                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold ${
                                          isCurrent ? 'duo-btn-orange' : 'duo-btn-blue'
                                        }`}
                                      >
                                        <DuoCardsIcon size={17} />
                                        <span>Học thẻ</span>
                                      </Link>

                                      {lesson.acquisitionCompleted ? (
                                        <Link
                                          to={`/courses/${lesson.lessonId}/practice`}
                                          className="duo-btn-green inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
                                        >
                                          <DuoPlayIcon size={18} />
                                          <span>Thực hành</span>
                                        </Link>
                                      ) : (
                                        <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-500">
                                          <DuoLockIcon size={15} />
                                          <span>Mở đủ thẻ để Thực hành</span>
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled
                                      className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border-2 border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-400"
                                    >
                                      <DuoLockIcon size={15} />
                                      <span>Hoàn thành bài trước để mở khóa</span>
                                    </button>
                                  )}
                                </div>
                              </article>
                            </li>
                          );
                        })}

                        {/* Unit Treasure Chest Milestone */}
                        {unit.lessons.length >= 2 && (
                          <li className="flex flex-col items-center pt-1">
                            <div
                              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-2.5 ${
                                unitAllDone
                                  ? 'border-amber-300 bg-amber-50'
                                  : 'border-dashed border-slate-200 bg-slate-50/70 opacity-75'
                              }`}
                            >
                              <MimiMascot
                                mood={unitAllDone ? 'medal' : 'treasure'}
                                size={48}
                                alt="Mốc rương thưởng chặng học"
                              />
                              <div className="text-left">
                                <p className="text-xs font-extrabold text-slate-900">
                                  {unitAllDone
                                    ? `Hoàn thành Chặng ${unit.unitNumber}!`
                                    : `Mốc thưởng Chặng ${unit.unitNumber}`}
                                </p>
                                <p className="text-[11px] font-medium text-slate-500">
                                  {unitAllDone
                                    ? 'Bạn đã mở khóa toàn bộ bài trong chủ đề này.'
                                    : 'Hoàn thành tất cả bài học trên để mở rương thưởng.'}
                                </p>
                              </div>
                            </div>
                          </li>
                        )}
                      </ol>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR COLUMN (Duolingo Web style: Streak Mimi + Weekly League + Daily Quests) */}
        <aside className="space-y-5 lg:col-span-4">
          <div className="space-y-5 lg:sticky lg:top-6">
            {/* 1. Mimi Streak & Review Card */}
            <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6">
              <div className="flex items-center gap-4">
                <div className="duo-hero-float shrink-0">
                  <MimiMascot
                    mood={overview?.completedToday ? 'streak' : 'sleep'}
                    size={84}
                    alt="Mèo Mimi theo dõi chuỗi ngày học"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#D97706]">
                    <DuoFlameIcon size={20} />
                    <span>Chuỗi {overview?.currentStreak ?? 0} ngày</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-600">
                    {overview?.completedToday
                      ? 'Tuyệt vời! Bạn đã giữ vững chuỗi học hôm nay.'
                      : 'Học thêm 1 bài hoặc ôn từ hôm nay để giữ lửa nhé!'}
                  </p>
                </div>
              </div>

              {(overview?.dueReviewsCount ?? 0) > 0 && (
                <Link
                  to="/review"
                  className="duo-btn-blue mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
                >
                  <DuoBoltIcon size={18} />
                  <span>Ôn {overview?.dueReviewsCount} từ đến hạn</span>
                </Link>
              )}
            </section>

            {/* 2. Weekly League Card (Duolingo style) */}
            <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
                  Bảng xếp hạng tuần
                </h2>
                <Link
                  to="/leaderboard"
                  className="text-sm font-extrabold text-[#1CB0F6] hover:underline"
                >
                  Xem bảng
                </Link>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-200 bg-amber-50">
                  <DuoTrophyIcon size={32} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-extrabold text-slate-900">
                    {currentUserRank ? `Bạn đang đứng hạng #${currentUserRank.rank}` : 'Thi đua tuần này'}
                  </p>
                  <p className="mt-0.5 text-sm font-medium text-slate-500">
                    Tổng tích lũy:{' '}
                    <strong className="text-slate-800">{formatXp(overview?.totalXp ?? 0)} XP</strong>
                  </p>
                </div>
              </div>
            </section>

            {/* 3. Daily Quests Card (Duolingo style) */}
            <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
                  Nhiệm vụ hôm nay
                </h2>
              </div>

              <div className="mt-4 space-y-4">
                {/* Quest 1: Daily Words */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoBoltIcon size={20} />
                      <span>Học &amp; ôn {dailyWordTarget} từ</span>
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-500">
                      {Math.min(todayWords, dailyWordTarget)}/{dailyWordTarget}
                    </span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="duo-progress-bar h-full rounded-full bg-[#FFC800] transition-all"
                      style={{ width: `${dailyWordProgress}%` }}
                    />
                  </div>
                </div>

                {/* Quest 2: Keep Streak */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoFlameIcon size={20} />
                      <span>Hoàn thành mục tiêu ngày</span>
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-500">
                      {overview?.completedToday ? '1/1' : '0/1'}
                    </span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="duo-progress-bar h-full rounded-full bg-[#58CC02] transition-all"
                      style={{ width: overview?.completedToday ? '100%' : '0%' }}
                    />
                  </div>
                </div>

                {/* Quest 3: Clear Due Words */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoStarIcon size={20} tone="blue" />
                      <span>Ôn hết từ đến hạn</span>
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-500">
                      {(overview?.dueReviewsCount ?? 0) === 0 ? 'Xong' : `Còn ${overview?.dueReviewsCount}`}
                    </span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="duo-progress-bar h-full rounded-full bg-[#1CB0F6] transition-all"
                      style={{ width: (overview?.dueReviewsCount ?? 0) === 0 ? '100%' : '25%' }}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}
