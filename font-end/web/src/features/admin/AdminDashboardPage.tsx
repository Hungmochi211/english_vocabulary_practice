import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Flame, TrendingUp } from 'lucide-react';
import { adminApi } from '@/services/api/admin.api';
import { ApiError } from '@/services/api/httpClient';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { CefrLevelBadge, PartOfSpeechBadge } from '@/components/common/VocabBadges';
import { formatXp } from '@/utils/formatters';
import type { AdminExportFormat, AdminReportType } from '@/types/models';

function toVnDateString(d: Date): string {
  const vn = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

function getPresetRange(days: number): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  return { from: toVnDateString(from), to: toVnDateString(now) };
}

const EXPORT_CARDS: Array<{
  type: Exclude<AdminReportType, 'all'>;
  title: string;
  desc: string;
  iconSrc: string;
}> = [
  {
    type: 'overview',
    title: 'Hoạt động theo ngày',
    desc: 'Số người học mới, số người vào học, lượt làm bài và điểm trung bình',
    iconSrc: '/icons/admin-reports/icons/dashboard.svg',
  },
  {
    type: 'learners',
    title: 'Tiến độ học viên',
    desc: 'Danh sách học viên, chuỗi ngày học, số bài đã xong và mức độ nhớ từ',
    iconSrc: '/icons/admin-reports/icons/users.svg',
  },
  {
    type: 'vocabulary',
    title: 'Từ hay làm sai',
    desc: 'Các từ học viên hay nhầm nhất để dễ điều chỉnh nội dung học',
    iconSrc: '/icons/admin-reports/icons/content.svg',
  },
  {
    type: 'audit_logs',
    title: 'Lịch sử thay đổi',
    desc: 'Danh sách các thao tác quản lý đã thực hiện trong khoảng thời gian chọn',
    iconSrc: '/icons/admin-reports/icons/audit.svg',
  },
];

export function AdminDashboardPage() {
  const { showToast } = useToast();
  const initialRange = useMemo(() => getPresetRange(30), []);

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [activePreset, setActivePreset] = useState<number | null>(30);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const statsQuery = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => adminApi.getSystemStats(),
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'reports', 'analytics', from, to],
    queryFn: () => adminApi.getAnalytics({ from, to }),
    enabled: Boolean(from && to && from <= to),
  });

  function applyPreset(days: number) {
    const next = getPresetRange(days);
    setFrom(next.from);
    setTo(next.to);
    setActivePreset(days);
  }

  async function handleExport(type: AdminReportType, format: AdminExportFormat) {
    const key = `${type}:${format}`;
    setExportingKey(key);
    try {
      const filename = await adminApi.downloadReport({ type, format, from, to });
      showToast(`Đã tải xong tệp: ${filename}`, 'success');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Chưa tải được báo cáo, bạn thử lại sau nhé.',
        'error',
      );
    } finally {
      setExportingKey(null);
    }
  }

  const stats = statsQuery.data;
  const analytics = analyticsQuery.data;
  const summary = analytics?.summary;
  const trend = analytics?.dailyTrend ?? [];

  const maxDailyMetric = useMemo(() => {
    let maxVal = 1;
    for (const pt of trend) {
      const activity = pt.totalAttempts + pt.wordsLearned + pt.wordsReviewed;
      if (activity > maxVal) maxVal = activity;
    }
    return maxVal;
  }, [trend]);

  const visibleTrend = trend.length > 30 ? trend.slice(trend.length - 30) : trend;

  return (
    <div className="space-y-6">
      {/* Friendly LexiTag Header */}
      <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#FFC800]/60 border-b-4 bg-[#FFFBEB] p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div className="duo-hero-float hidden shrink-0 sm:block">
            <img
              src="/icons/admin-actions/mimi-admin.svg"
              alt="Mèo Mimi Admin cùng bạn quản lý LexiTag"
              draggable={false}
              className="h-20 w-20 select-none object-contain"
            />
          </div>
          <div>
            <img
              src="/icons/admin/svg/admin-portal.svg"
              alt="Admin Portal"
              draggable={false}
              className="h-8 w-auto select-none"
            />
            <h1 className="mt-2 font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Tổng quan Quản trị Hệ thống
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              Xem nhanh tình hình học tập mỗi ngày và tải báo cáo Excel khi cần.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={exportingKey !== null || from > to}
          onClick={() => void handleExport('all', 'xlsx')}
          className="duo-btn-orange inline-flex shrink-0 cursor-pointer items-center gap-2 self-start rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-50 sm:self-auto"
        >
          <img
            src="/icons/admin-reports/icons/excel.svg"
            alt=""
            aria-hidden="true"
            className="h-5 w-5 shrink-0 select-none"
            draggable={false}
          />
          <span>
            {exportingKey === 'all:xlsx'
              ? 'Đang tạo tệp Excel...'
              : 'Tải báo cáo Excel tổng hợp'}
          </span>
        </button>
      </header>

      {/* Realtime System KPIs */}
      {statsQuery.isError ? (
        <ErrorRetryBox
          message="Chưa tải được số liệu tổng quan."
          onRetry={() => void statsQuery.refetch()}
        />
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statsQuery.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-3xl border-2 border-[#E5E5E5] bg-white p-5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="mt-3 h-8 w-24" />
              </div>
            ))
          ) : (
            <>
              <article className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">
                  Tổng học viên
                </span>
                <p className="mt-2 font-heading text-3xl font-extrabold text-slate-900">
                  {formatXp(stats?.totalUsers ?? 0)}
                </p>
                {summary && (
                  <p className="mt-1 text-xs font-bold text-[#58CC02]">
                    +{summary.newLearnersInRange} bạn mới tham gia
                  </p>
                )}
              </article>

              <article className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">
                  Đang học hôm nay
                </span>
                <p className="mt-2 font-heading text-3xl font-extrabold text-[#58CC02]">
                  {formatXp(stats?.activeUsersToday ?? 0)}
                </p>
                {summary && (
                  <p className="mt-1 text-xs font-bold text-slate-500">
                    {formatXp(summary.activeLearnersInRange)} người học trong kỳ đã chọn
                  </p>
                )}
              </article>

              <article className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">
                  Kho từ vựng
                </span>
                <p className="mt-2 font-heading text-3xl font-extrabold text-[#1CB0F6]">
                  {formatXp(stats?.totalVocabularyCount ?? 0)}
                </p>
                {summary && (
                  <p className="mt-1 text-xs font-bold text-slate-500">
                    {summary.totalLessons} bài học theo chủ đề
                  </p>
                )}
              </article>

              <article className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-slate-400">
                  Lượt làm bài hôm nay
                </span>
                <p className="mt-2 font-heading text-3xl font-extrabold text-[#FF9600]">
                  {formatXp(stats?.totalAttemptsToday ?? 0)}
                </p>
                {summary && (
                  <p className="mt-1 text-xs font-bold text-slate-500">
                    Tỷ lệ đạt bài: {summary.passRatePercent}% ({formatXp(summary.totalAttemptsInRange)} lượt)
                  </p>
                )}
              </article>
            </>
          )}
        </section>
      )}

      {/* Date Range Filter Bar */}
      <section className="flex flex-col justify-between gap-3 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-700">
            <img
              src="/icons/admin-reports/icons/calendar.svg"
              alt=""
              aria-hidden="true"
              className="h-5 w-5 shrink-0 select-none"
              draggable={false}
            />
            <span>Xem theo thời gian:</span>
          </span>
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => applyPreset(d)}
              className={`cursor-pointer rounded-xl border border-b-2 px-3.5 py-1.5 text-xs font-extrabold transition ${
                activePreset === d
                  ? 'border-[#0369A1] bg-[#0284C7] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {d} ngày qua
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 font-extrabold text-slate-700">
            <span>Từ</span>
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setActivePreset(null);
              }}
              className="rounded-xl border border-slate-300 border-b-2 bg-white px-2.5 py-1.5 font-bold text-slate-800 outline-none focus:border-[#0284C7]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-extrabold text-slate-700">
            <span>Đến</span>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setActivePreset(null);
              }}
              className="rounded-xl border border-slate-300 border-b-2 bg-white px-2.5 py-1.5 font-bold text-slate-800 outline-none focus:border-[#0284C7]"
            />
          </label>
        </div>
      </section>

      {from > to && (
        <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-xs font-extrabold text-rose-700">
          Ngày bắt đầu cần nhỏ hơn hoặc bằng ngày kết thúc.
        </div>
      )}

      {/* Export Center — 4 friendly cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {EXPORT_CARDS.map((card) => (
          <div
            key={card.type}
            className="flex flex-col justify-between rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4"
          >
            <div className="flex items-start gap-3">
              <img
                src={card.iconSrc}
                alt=""
                aria-hidden="true"
                className="h-8 w-8 shrink-0 select-none"
                draggable={false}
              />
              <div>
                <h2 className="font-heading text-sm font-extrabold text-slate-900">{card.title}</h2>
                <p className="mt-1 text-xs font-medium text-slate-500">{card.desc}</p>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={exportingKey !== null || from > to}
                onClick={() => void handleExport(card.type, 'xlsx')}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-100/75 px-3 py-2 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-200/80 disabled:opacity-50"
              >
                <img
                  src="/icons/admin-reports/icons/excel.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 select-none"
                  draggable={false}
                />
                <span>{exportingKey === `${card.type}:xlsx` ? '...' : 'Tải Excel'}</span>
              </button>
              <button
                type="button"
                disabled={exportingKey !== null || from > to}
                onClick={() => void handleExport(card.type, 'csv')}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-100/75 px-3 py-2 text-xs font-extrabold text-indigo-900 transition hover:bg-indigo-200/80 disabled:opacity-50"
              >
                <img
                  src="/icons/admin-reports/icons/csv.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 select-none"
                  draggable={false}
                />
                <span>{exportingKey === `${card.type}:csv` ? '...' : 'Tải CSV'}</span>
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Trend Chart + Level Distribution + Tables */}
      {analyticsQuery.isError ? (
        <ErrorRetryBox
          message="Chưa tải được biểu đồ chi tiết."
          onRetry={() => void analyticsQuery.refetch()}
        />
      ) : analyticsQuery.isLoading || !summary ? (
        <Skeleton className="h-56 w-full rounded-3xl" />
      ) : (
        <>
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 lg:col-span-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 font-heading text-base font-extrabold text-slate-900">
                    <TrendingUp className="h-4.5 w-4.5 text-[#FF9600]" />
                    <span>Nhịp học tập mỗi ngày</span>
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    Từ mới đã học: {formatXp(summary.wordsLearnedInRange)} · Từ đã ôn:{' '}
                    {formatXp(summary.wordsReviewedInRange)} · Bài đã nộp: {formatXp(summary.totalAttemptsInRange)}
                  </p>
                </div>
                <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-500">
                  {visibleTrend.length} ngày
                </span>
              </div>

              <div className="mt-5 flex h-44 items-end gap-1.5 overflow-x-auto border-b-2 border-slate-100 pb-2">
                {visibleTrend.map((pt) => {
                  const totalActivity = pt.totalAttempts + pt.wordsLearned + pt.wordsReviewed;
                  const heightPct =
                    totalActivity > 0
                      ? Math.max(10, Math.round((totalActivity / maxDailyMetric) * 100))
                      : 4;
                  return (
                    <div
                      key={pt.date}
                      title={`${pt.date}: ${pt.activeLearners} người học | ${pt.totalAttempts} bài nộp | ${pt.wordsLearned} từ mới | ${pt.wordsReviewed} từ ôn`}
                      className="group flex h-full min-w-[14px] flex-1 flex-col items-center justify-end gap-1"
                    >
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-lg transition ${
                          totalActivity > 0
                            ? 'bg-[#FF9600] group-hover:bg-[#E08600]'
                            : 'bg-slate-100'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-[11px] font-bold text-slate-400">
                <span>{visibleTrend[0]?.date}</span>
                <span>{visibleTrend[visibleTrend.length - 1]?.date}</span>
              </div>
            </div>

            <div className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 lg:col-span-4">
              <h2 className="font-heading text-base font-extrabold text-slate-900">
                Từ vựng theo từng cấp độ
              </h2>
              <p className="text-xs font-medium text-slate-500">Tổng số từ và bài học hiện có</p>
              <div className="mt-4 space-y-3.5">
                {(analytics?.cefrSummary ?? []).map((row) => {
                  const pct =
                    summary.totalVocabularies > 0
                      ? Math.round((row.vocabCount / summary.totalVocabularies) * 100)
                      : 0;
                  return (
                    <div key={row.cefrLevel} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <div className="flex items-center gap-2">
                          <CefrLevelBadge level={row.cefrLevel} variant="mini" size="sm" />
                          <span className="text-slate-600">{row.lessonCount} bài</span>
                        </div>
                        <span className="text-slate-900">
                          {formatXp(row.vocabCount)} từ ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-[#E5E5E5]">
                        <div
                          className="h-full rounded-full bg-[#1CB0F6]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Top Hardest Words */}
          <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
            <div className="border-b-2 border-slate-100 px-6 py-4">
              <h2 className="font-heading text-base font-extrabold text-slate-900">
                Những từ học viên hay làm sai nhất
              </h2>
              <p className="text-xs font-medium text-slate-500">
                Tổng hợp từ các bài tập trong khoảng {from} đến {to}
              </p>
            </div>
            {(analytics?.hardestWords ?? []).length === 0 ? (
              <p className="px-6 py-8 text-center text-sm font-medium text-slate-500">
                Chưa có lượt làm bài nào trong khoảng thời gian này.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b-2 border-slate-100 bg-slate-50 text-xs font-extrabold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Từ vựng</th>
                      <th className="px-5 py-3">Cấp độ &amp; Loại từ</th>
                      <th className="px-5 py-3">Nghĩa</th>
                      <th className="px-5 py-3">Số lần sai / Tổng</th>
                      <th className="px-5 py-3">Tỷ lệ sai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(analytics?.hardestWords ?? []).map((w) => (
                      <tr key={w.vocabularyId} className="hover:bg-amber-50/40">
                        <td className="px-5 py-3 font-heading font-extrabold text-slate-900">
                          {w.word}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-1.5">
                            <CefrLevelBadge level={w.cefrLevel} variant="mini" size="sm" />
                            <PartOfSpeechBadge pos={w.partOfSpeech} variant="mini" size="sm" />
                          </div>
                        </td>
                        <td className="px-5 py-3 text-xs font-bold text-slate-700">
                          {w.vietnameseMeaning}
                        </td>
                        <td className="px-5 py-3 text-xs font-extrabold text-slate-700">
                          {w.wrongAnswers} / {w.totalAnswers}
                        </td>
                        <td className="px-5 py-3">
                          <span className="rounded-xl bg-rose-50 px-2.5 py-1 text-xs font-extrabold text-rose-700">
                            {w.wrongRatePercent}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Learners Progress Preview */}
          <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
            <div className="border-b-2 border-slate-100 px-6 py-4">
              <h2 className="font-heading text-base font-extrabold text-slate-900">
                Tiến độ học tập nổi bật (20 bạn đầu tiên)
              </h2>
              <p className="text-xs font-medium text-slate-500">
                Bấm "Tải Excel" ở mục Tiến độ học viên phía trên để xem đầy đủ cả danh sách
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b-2 border-slate-100 bg-slate-50 text-xs font-extrabold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Học viên</th>
                    <th className="px-5 py-3">Mục tiêu</th>
                    <th className="px-5 py-3">Chuỗi ngày học</th>
                    <th className="px-5 py-3">Bài đã hoàn thành</th>
                    <th className="px-5 py-3">Từ đã học (5 mức nhớ)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analytics?.learnersPreview ?? []).map((u) => (
                    <tr key={u.id} className="hover:bg-amber-50/40">
                      <td className="px-5 py-3">
                        <p className="font-extrabold text-slate-900">{u.fullName}</p>
                        <p className="text-xs font-medium text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-5 py-3">
                        <CefrLevelBadge level={u.targetLevel} variant="mini" size="sm" />
                      </td>
                      <td className="px-5 py-3">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#D97706]">
                          <Flame className="h-3.5 w-3.5 text-[#FF9600]" />
                          {u.currentStreak} ngày (cao nhất {u.longestStreak})
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs font-extrabold text-slate-700">
                        {u.completedLessons} bài ({u.avgBestScore}%)
                      </td>
                      <td className="px-5 py-3 text-xs font-bold text-slate-600">
                        <strong className="text-slate-900">{u.learnedWords} từ</strong>{' '}
                        <span className="text-slate-400">
                          ({u.box1} / {u.box2} / {u.box3} / {u.box4} / {u.box5})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
