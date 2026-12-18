import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { DuoBoltIcon, DuoBookIcon, DuoFlameIcon } from '@/components/common/DuoIcons';
import { Skeleton } from '@/components/common/CommonUi';
import { formatXp } from '@/utils/formatters';
import type { DailyStudyPoint, StatsOverview } from '@/types/models';

const OXFORD_CATALOG_SIZE = 3813;

const MEMORY_STAGES = [
  { key: 'box1' as const, label: 'Mới học', barClass: 'bg-[#FF4B4B]', dotClass: 'bg-[#FF4B4B]' },
  { key: 'box2' as const, label: 'Đang quen', barClass: 'bg-[#FF9600]', dotClass: 'bg-[#FF9600]' },
  { key: 'box3' as const, label: 'Nhớ khá', barClass: 'bg-[#1CB0F6]', dotClass: 'bg-[#1CB0F6]' },
  { key: 'box4' as const, label: 'Nhớ chắc', barClass: 'bg-[#CE82FF]', dotClass: 'bg-[#CE82FF]' },
  { key: 'box5' as const, label: 'Thuộc lòng', barClass: 'bg-[#58CC02]', dotClass: 'bg-[#58CC02]' },
];

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatDayShort(isoDate: string, isToday: boolean): { weekday: string; dayMonth: string } {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: isToday ? 'Hôm nay' : '--', dayMonth: isoDate.slice(5) };
  }
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  return {
    weekday: isToday ? 'Hôm nay' : (WEEKDAY_LABELS[parsed.getDay()] ?? '--'),
    dayMonth: `${dd}/${mm}`,
  };
}

function buildFallback7Days(): DailyStudyPoint[] {
  const today = new Date();
  return Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - idx));
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return {
      date: `${yyyy}-${mm}-${dd}`,
      wordsStudied: 0,
      reviewsCompleted: 0,
      xpEarned: 0,
      completedGoal: false,
    };
  });
}

export function LearningProgressChart({
  overview,
  dailyWordGoal,
  loading,
}: {
  overview: StatsOverview | undefined;
  dailyWordGoal: number;
  loading: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const days = useMemo<DailyStudyPoint[]>(() => {
    if (overview?.last7Days && overview.last7Days.length > 0) {
      return overview.last7Days.slice(-7);
    }
    return buildFallback7Days();
  }, [overview?.last7Days]);

  const learnedWordsCount = overview?.learnedWordsCount ?? 0;
  const currentStreak = overview?.currentStreak ?? 0;
  const totalXp = overview?.totalXp ?? 0;

  const rawOxfordPct = (learnedWordsCount / OXFORD_CATALOG_SIZE) * 100;
  const oxfordPctText =
    rawOxfordPct > 0 && rawOxfordPct < 1
      ? rawOxfordPct.toFixed(1)
      : String(Math.min(100, Math.round(rawOxfordPct)));

  const maxDayWords = useMemo(() => {
    const peak = Math.max(dailyWordGoal, ...days.map((d) => d.wordsStudied));
    return Math.max(5, Math.ceil(peak / 5) * 5);
  }, [days, dailyWordGoal]);

  const goalLineBottomPct = Math.min(92, Math.round((dailyWordGoal / maxDayWords) * 100));

  const totalWeekWords = useMemo(
    () => days.reduce((sum, item) => sum + item.wordsStudied, 0),
    [days],
  );

  const leitner = overview?.leitnerDistribution ?? {
    box1: 0,
    box2: 0,
    box3: 0,
    box4: 0,
    box5: 0,
  };
  const totalTrackedMemory =
    leitner.box1 + leitner.box2 + leitner.box3 + leitner.box4 + leitner.box5;

  const activePointIdx = hoveredIdx ?? days.length - 1;
  const activePoint = days[activePointIdx] ?? days[days.length - 1];
  const activeDayMeta = activePoint
    ? formatDayShort(activePoint.date, activePointIdx === days.length - 1)
    : { weekday: 'Hôm nay', dayMonth: '' };

  // Build SVG polyline points for the smooth trend overlay inside the 7-day chart
  const trendPath = useMemo(() => {
    if (days.length === 0) return { line: '', area: '', dots: [] as Array<{ x: number; y: number }> };
    const width = 350;
    const height = 120;
    const stepX = width / days.length;
    const dots = days.map((d, i) => {
      const x = stepX * i + stepX / 2;
      const ratio = Math.min(1, d.wordsStudied / maxDayWords);
      const y = height - 10 - ratio * (height - 24);
      return { x, y };
    });

    const line = dots.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L ${dots[dots.length - 1].x.toFixed(1)} ${height} L ${dots[0].x.toFixed(1)} ${height} Z`;
    return { line, area, dots };
  }, [days, maxDayWords]);

  if (loading) {
    return (
      <section className="rounded-3xl border-2 border-slate-200 bg-white p-6">
        <Skeleton className="h-6 w-48" />
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Skeleton className="h-56 w-full rounded-2xl lg:col-span-7" />
          <Skeleton className="h-56 w-full rounded-2xl lg:col-span-5" />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Sơ đồ tiến độ học tập"
      className="overflow-hidden rounded-3xl border-2 border-slate-200 border-b-4 bg-white"
    >
      {/* Top Header + Compact Synced Metric Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-b-4 border-[#0284C7] bg-[#1CB0F6] text-white">
            <TrendingUp className="h-5.5 w-5.5" />
          </span>
          <div>
            <h2 className="font-heading text-xl font-extrabold text-slate-900">
              Sơ đồ tiến độ tuần này
            </h2>
            <p className="text-sm font-medium text-slate-500">
              Tổng {totalWeekWords} từ đã học &amp; ôn trong 7 ngày gần nhất
            </p>
          </div>
        </div>

        {/* 3 Compact Stat Chips (keeps dashboard-xp / dashboard-streak / learnedWordsCount synced & accessible) */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-3.5 py-2 text-sm font-extrabold text-emerald-800">
            <DuoBookIcon size={18} />
            <span>{formatXp(learnedWordsCount)} từ</span>
          </div>

          <div
            data-testid="dashboard-streak"
            className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-extrabold text-amber-800"
          >
            <DuoFlameIcon size={18} />
            <span>{currentStreak} ngày</span>
          </div>

          <div
            data-testid="dashboard-xp"
            className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-yellow-300 bg-yellow-50 px-3.5 py-2 text-sm font-extrabold text-amber-900"
          >
            <DuoBoltIcon size={18} />
            <span>{formatXp(totalXp)} XP</span>
          </div>
        </div>
      </div>

      {/* Body: 7-Day Activity Bar + Trend Diagram (Left) & Memory Mastery Bars (Right) */}
      <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        {/* Left: 7-Day Bar & Trend Chart */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-slate-100 bg-slate-50/60 p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Nhịp học 7 ngày
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-700">
                {activeDayMeta.weekday} ({activeDayMeta.dayMonth}):{' '}
                <strong className="text-[#D97706]">{activePoint?.wordsStudied ?? 0} từ</strong>
                {activePoint && activePoint.reviewsCompleted > 0
                  ? ` · ${activePoint.reviewsCompleted} lượt ôn`
                  : ''}
              </p>
            </div>
            <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800">
              Mục tiêu: {dailyWordGoal} từ/ngày
            </span>
          </div>

          {/* Interactive Bar + Area Sparkline Stage */}
          <div className="relative mt-4 h-44 w-full pt-4">
            {/* Soft trend curve behind bars */}
            <svg
              viewBox="0 0 350 120"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-7 h-32 w-full"
            >
              <defs>
                <linearGradient id="lexiTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF9600" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#FF9600" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              {trendPath.area && <path d={trendPath.area} fill="url(#lexiTrendFill)" />}
              {trendPath.line && (
                <path
                  d={trendPath.line}
                  fill="none"
                  stroke="#FF9600"
                  strokeOpacity="0.45"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>

            {/* Dashed Daily Goal Line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-300/90"
              style={{ bottom: `calc(28px + ${goalLineBottomPct * 0.01 * 128}px)` }}
            />

            {/* 7 Columns */}
            <div className="relative z-10 grid h-full grid-cols-7 items-end gap-2">
              {days.map((day, idx) => {
                const isToday = idx === days.length - 1;
                const isFocused = idx === activePointIdx;
                const meta = formatDayShort(day.date, isToday);
                const heightPct =
                  day.wordsStudied > 0
                    ? Math.max(14, Math.min(100, Math.round((day.wordsStudied / maxDayWords) * 100)))
                    : 8;

                const barColor = day.completedGoal
                  ? 'bg-[#58CC02] border-b-[3px] border-[#46A302]'
                  : day.wordsStudied > 0
                    ? 'bg-[#FF9600] border-b-[3px] border-[#E07A00]'
                    : 'bg-slate-200 border-b-2 border-slate-300';

                return (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onFocus={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
                    aria-label={`${meta.weekday} ${meta.dayMonth}: ${day.wordsStudied} từ`}
                  >
                    <span
                      className={`text-[11px] font-extrabold transition-opacity ${
                        isFocused || day.wordsStudied > 0
                          ? 'text-slate-700 opacity-100'
                          : 'text-slate-400 opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {day.wordsStudied}
                    </span>

                    <div className="flex h-32 w-full items-end justify-center px-1">
                      <div
                        className={`w-full max-w-[34px] rounded-t-xl rounded-b-md transition-all duration-200 ${barColor} ${
                          isFocused ? 'scale-x-105 brightness-105' : 'opacity-90'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>

                    <span
                      className={`text-[11px] font-extrabold ${
                        isToday
                          ? 'rounded-md bg-[#FF9600]/15 px-1.5 py-0.5 text-[#D97706]'
                          : 'text-slate-500'
                      }`}
                    >
                      {meta.weekday}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Memory Mastery Diagram + Oxford 3000 Progress */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-slate-100 bg-slate-50/60 p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Độ bền trí nhớ từ vựng
              </p>
              <span className="text-sm font-extrabold text-slate-700">
                {formatXp(totalTrackedMemory)} từ
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {MEMORY_STAGES.map((stage) => {
                const count = leitner[stage.key];
                const pct =
                  totalTrackedMemory > 0
                    ? Math.max(count > 0 ? 8 : 0, Math.round((count / totalTrackedMemory) * 100))
                    : 0;
                return (
                  <div key={stage.key} className="space-y-1">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span className="flex items-center gap-2 text-slate-700">
                        <span className={`h-3 w-3 rounded-full ${stage.dotClass}`} />
                        <span>{stage.label}</span>
                      </span>
                      <span className="font-extrabold text-slate-900">{count}</span>
                    </div>
                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-[#E5E5E5]">
                      <div
                        className={`duo-progress-bar h-full rounded-full transition-all duration-300 ${stage.barClass}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Oxford 3000 Overall Milestone Bar */}
          <div className="mt-5 rounded-2xl border-2 border-[#58CC02]/40 bg-[#F2FFE5] p-3.5">
            <div className="flex items-center justify-between text-sm font-extrabold">
              <span className="text-slate-800">Chặng đường Oxford 3000</span>
              <span className="text-[#46A302]">{oxfordPctText}%</span>
            </div>
            <div className="mt-2 h-4 overflow-hidden rounded-full bg-white ring-1 ring-[#58CC02]/25">
              <div
                className="duo-progress-bar h-full rounded-full bg-[#58CC02] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(learnedWordsCount > 0 ? 4 : 0, rawOxfordPct))}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs font-bold text-slate-600">
              Bộ từ vựng cốt lõi {formatXp(OXFORD_CATALOG_SIZE)} từ (A1 – B2)
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
