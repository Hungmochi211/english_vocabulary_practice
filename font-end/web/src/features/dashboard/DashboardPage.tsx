import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  DuoBoltIcon,
  DuoFlameIcon,
  DuoNotebookIcon,
  DuoPlayIcon,
  DuoSparkleIcon,
  DuoStarIcon,
} from '@/components/common/DuoIcons';
import { useAuth } from '@/app/AuthProvider';
import { statsApi } from '@/services/api/stats.api';
import { ErrorRetryBox } from '@/components/common/CommonUi';
import {
  MimiDuoScene,
  MimiMascot,
  type MimiDuoSceneName,
} from '@/components/common/MimiMascot';
import { LearningProgressChart } from '@/features/dashboard/LearningProgressChart';
import { WeeklyLeaderboardWidget } from '@/features/dashboard/WeeklyLeaderboard';

const DAILY_GOAL_STORAGE_KEY = 'lexitag:v1:daily-goal';
const DUO_SCENES: MimiDuoSceneName[] = ['highfive', 'pet', 'quiz', 'trophy'];

function readDailyWordGoal(): number {
  try {
    const saved = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY));
    return Number.isFinite(saved) && saved >= 5 && saved <= 100 ? Math.round(saved) : 15;
  } catch {
    return 15;
  }
}

function getShortDisplayName(fullName?: string | null): string {
  const cleaned = (fullName ?? '').trim();
  if (!cleaned) return 'bạn';
  const parts = cleaned.split(/\s+/);
  return parts[parts.length - 1] || cleaned;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [sceneIdx, setSceneIdx] = useState(0);
  const deniedAdmin = searchParams.get('denied') === 'admin';
  const dailyWordGoal = readDailyWordGoal();

  const overviewQuery = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
  });

  const overview = overviewQuery.data;
  const firstName = getShortDisplayName(user?.fullName);

  const todayPoint = overview?.last7Days?.[overview.last7Days.length - 1];
  const wordsToday = todayPoint?.wordsStudied ?? 0;
  const goalPercent = Math.min(100, Math.round((wordsToday / dailyWordGoal) * 100));
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - goalPercent / 100);

  const dueCount = overview?.dueReviewsCount ?? 0;
  const currentScene = DUO_SCENES[sceneIdx % DUO_SCENES.length] ?? 'highfive';

  if (overviewQuery.isError) {
    return (
      <div className="space-y-4 p-5 sm:p-6">
        <h1 className="font-heading text-2xl font-extrabold text-slate-900">
          Bảng điều khiển Trang chủ
        </h1>
        <ErrorRetryBox
          message="Không thể tải dữ liệu tổng quan học tập. Vui lòng thử lại."
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      {/* Accessible Page Title */}
      <h1 className="sr-only">Bảng điều khiển Trang chủ</h1>

      {deniedAdmin && (
        <div className="mx-auto max-w-[1360px] px-4 pt-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Bạn không có quyền truy cập khu vực dành cho Quản trị viên.</span>
            </span>
            <button
              type="button"
              aria-label="Đóng thông báo quyền truy cập"
              onClick={() => {
                searchParams.delete('denied');
                setSearchParams(searchParams, { replace: true });
              }}
              className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-5 sm:px-6 lg:px-8">
        {/* ROW 1: Split into 2 Separate Cards — Hero Greeting w/ Animated Duo (Left) + Daily Goal Ring (Right) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Card 1: Vibrant Duolingo Orange Welcome Hero with Animated Duo Scene */}
          <section className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border-2 border-[#E07A00] border-b-[6px] bg-gradient-to-br from-[#FF9600] via-[#FF8800] to-[#F97316] p-6 text-white shadow-md sm:flex-row sm:items-center sm:px-8 sm:py-7 lg:col-span-8">
            <div className="relative z-10 flex-1 space-y-3.5">
              <span className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-1.5 text-sm font-extrabold text-[#223054] shadow-xs">
                <DuoSparkleIcon size={18} />
                <span>Mục tiêu {user?.targetLevel ?? 'B2'} · Oxford 3000</span>
              </span>

              <h2 className="font-heading text-4xl font-extrabold tracking-tight text-white sm:text-[44px] sm:leading-[1.12]">
                Chào {firstName}!
              </h2>

              <p className="max-w-lg text-base font-semibold leading-relaxed text-white/95 sm:text-lg">
                {dueCount > 0 ? (
                  <>
                    Hôm nay có{' '}
                    <strong className="rounded-lg bg-white/20 px-2 py-0.5 font-extrabold text-white">
                      {dueCount} từ đến hạn
                    </strong>{' '}
                    ôn. Cùng Mimi ôn lại để nhớ lâu hơn nhé!
                  </>
                ) : (
                  'Hôm nay không có từ tồn đọng. Cùng Mimi học thêm vài từ mới cho vui nhé!'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {dueCount > 0 ? (
                  <>
                    <Link
                      to="/review"
                      className="duo-btn-white inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
                    >
                      <DuoPlayIcon size={20} />
                      <span>Ôn {dueCount} từ ngay</span>
                      <ArrowRight className="h-5 w-5 stroke-[2.6]" />
                    </Link>
                    <Link
                      to="/courses"
                      className="duo-btn-blue inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold"
                    >
                      <DuoNotebookIcon size={20} />
                      <span>Học bài mới</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/courses"
                      className="duo-btn-white inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
                    >
                      <DuoPlayIcon size={20} />
                      <span>Bắt đầu học ngay</span>
                      <ArrowRight className="h-5 w-5 stroke-[2.6]" />
                    </Link>
                    <Link
                      to="/review"
                      className="duo-btn-blue inline-flex items-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold"
                    >
                      <DuoNotebookIcon size={20} />
                      <span>Vào ôn tập</span>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Animated Duo Scene inside Sunlit Pulsing Circular Halo + Twinkling Sparkles */}
            <button
              type="button"
              onClick={() => setSceneIdx((i) => (i + 1) % DUO_SCENES.length)}
              title="Nhấn để đổi hoạt ảnh Mimi"
              aria-label="Đổi hoạt ảnh cùng Mèo Mimi"
              className="group relative mx-auto flex h-48 w-48 shrink-0 cursor-pointer items-center justify-center sm:mx-0 sm:h-56 sm:w-56"
            >
              {/* Outer pulsing aura */}
              <span
                aria-hidden="true"
                className="duo-halo-pulse pointer-events-none absolute inset-0 rounded-full bg-white/30"
              />
              {/* Main sunlit circular backdrop */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full bg-[#FFF7E6] shadow-inner transition-transform duration-200 group-hover:scale-[1.03]"
              />

              {/* Floating twinkling stars around Mimi */}
              <span
                aria-hidden="true"
                className="duo-sparkle-1 pointer-events-none absolute top-2 right-4"
              >
                <DuoSparkleIcon size={24} />
              </span>
              <span
                aria-hidden="true"
                className="duo-sparkle-2 pointer-events-none absolute bottom-5 left-2 h-3.5 w-3.5 rounded-full bg-[#1CB0F6] ring-2 ring-white"
              />
              <span
                aria-hidden="true"
                className="duo-sparkle-3 pointer-events-none absolute top-10 left-3 h-3 w-3 rounded-full bg-[#FFC800] ring-2 ring-white"
              />

              <div key={currentScene} className="duo-scene-pop relative z-10">
                <div className="duo-hero-float">
                  <MimiDuoScene
                    scene={currentScene}
                    size={206}
                    alt="Bạn và Mèo Mimi tương tác vui vẻ"
                    className="transition-transform duration-200 group-hover:scale-105 group-active:scale-95"
                  />
                </div>
              </div>
            </button>
          </section>

          {/* Card 2: Standalone Daily Goal Card (crisp Duolingo high-contrast white card) */}
          <section className="flex flex-col justify-between rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
                Mục tiêu hôm nay
              </p>
              <span
                className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                  goalPercent >= 100
                    ? 'bg-[#58CC02] text-white'
                    : 'bg-[#FF9600] text-white'
                }`}
              >
                {goalPercent}%
              </span>
            </div>

            <div className="my-4 flex items-center gap-5">
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#E5E5E5"
                    strokeWidth="10"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke={goalPercent >= 100 ? '#58CC02' : '#FF9600'}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500"
                  />
                </svg>
                <span className="absolute font-heading text-xl font-extrabold text-slate-900">
                  {goalPercent}%
                </span>
              </div>

              <div>
                <p className="font-heading text-3xl font-extrabold text-slate-900">
                  {wordsToday} / {dailyWordGoal} từ
                </p>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-600">
                  {overview?.completedToday
                    ? 'Tuyệt vời! Bạn đã hoàn thành mục tiêu hôm nay.'
                    : 'Học thêm vài từ hoặc ôn bài hôm nay để giữ lửa nhé.'}
                </p>
              </div>
            </div>

            <div className="h-4 w-full overflow-hidden rounded-full bg-[#E5E5E5]">
              <div
                className={`duo-progress-bar h-full rounded-full transition-all duration-500 ${
                  goalPercent >= 100 ? 'bg-[#58CC02]' : 'bg-[#FF9600]'
                }`}
                style={{ width: `${goalPercent}%` }}
              />
            </div>
          </section>
        </div>

        {/* ROW 2: Visual Progress Diagram (Left 8 cols) + Compact Leaderboard & Daily Quests (Right 4 cols) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <LearningProgressChart
              overview={overview}
              dailyWordGoal={dailyWordGoal}
              loading={overviewQuery.isLoading}
            />
          </div>

          <aside className="space-y-5 lg:col-span-4">
            {/* Compact Rank Card linking to standalone /leaderboard feature */}
            <WeeklyLeaderboardWidget
              totalXp={overview?.totalXp ?? 0}
              currentStreak={overview?.currentStreak ?? 0}
              compact
            />

            {/* Daily Quests Widget (plain non-jargon Vietnamese) */}
            <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
                  Nhiệm vụ hôm nay
                </h2>
                <MimiMascot
                  mood={overview?.completedToday ? 'streak' : 'sleep'}
                  size={50}
                  alt="Mèo Mimi giữ chuỗi"
                />
              </div>

              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoBoltIcon size={20} />
                      <span>Học {dailyWordGoal} từ hôm nay</span>
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-500">
                      {Math.min(wordsToday, dailyWordGoal)}/{dailyWordGoal}
                    </span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="duo-progress-bar h-full rounded-full bg-[#FFC800] transition-all"
                      style={{ width: `${goalPercent}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoFlameIcon size={20} />
                      <span>Giữ chuỗi {overview?.currentStreak ?? 0} ngày</span>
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

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm font-bold text-slate-700">
                    <span className="inline-flex items-center gap-2">
                      <DuoStarIcon size={20} tone="blue" />
                      <span>Ôn hết từ đến hạn</span>
                    </span>
                    <span className="font-mono text-sm font-extrabold text-slate-500">
                      {dueCount === 0 ? 'Xong' : `Còn ${dueCount}`}
                    </span>
                  </div>
                  <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                    <div
                      className="duo-progress-bar h-full rounded-full bg-[#1CB0F6] transition-all"
                      style={{ width: dueCount === 0 ? '100%' : '30%' }}
                    />
                  </div>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
