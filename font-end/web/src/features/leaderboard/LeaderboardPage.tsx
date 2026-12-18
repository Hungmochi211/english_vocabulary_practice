import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import {
  DuoBoltIcon,
  DuoCrownIcon,
  DuoFlameIcon,
  DuoMedalIcon,
  DuoSparkleIcon,
  DuoTrophyIcon,
} from '@/components/common/DuoIcons';
import { useAuth } from '@/app/AuthProvider';
import { statsApi } from '@/services/api/stats.api';
import { leaderboardAdapter } from '@/services/adapters/leaderboard.adapter';
import { EmptyState, ErrorRetryBox, Skeleton } from '@/components/common/CommonUi';
import { MimiMascot } from '@/components/common/MimiMascot';
import { RankBadge } from '@/components/common/RankBadge';
import {
  LeaderboardRow,
  MemberAvatar,
  QuickProfileModal,
} from '@/features/dashboard/WeeklyLeaderboard';
import { formatXp } from '@/utils/formatters';
import type { LeaderboardMember } from '@/types/models';

const PODIUM_CONFIG: Record<
  1 | 2 | 3,
  { pillarHeight: string; pillarBg: string; border: string; badgeBg: string; label: string }
> = {
  1: {
    pillarHeight: 'h-24',
    pillarBg: 'bg-gradient-to-b from-[#FFC800] to-[#F59E0B]',
    border: 'border-[#D97706]',
    badgeBg: 'bg-[#FFC800] text-slate-900',
    label: 'Hạng 1',
  },
  2: {
    pillarHeight: 'h-16',
    pillarBg: 'bg-gradient-to-b from-slate-200 to-slate-300',
    border: 'border-slate-400',
    badgeBg: 'bg-slate-200 text-slate-800',
    label: 'Hạng 2',
  },
  3: {
    pillarHeight: 'h-12',
    pillarBg: 'bg-gradient-to-b from-orange-300 to-orange-400',
    border: 'border-orange-500',
    badgeBg: 'bg-orange-400 text-white',
    label: 'Hạng 3',
  },
};

export function LeaderboardPage() {
  const { user } = useAuth();
  const [selectedMember, setSelectedMember] = useState<LeaderboardMember | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
  });

  const totalXp = overviewQuery.data?.totalXp ?? 0;
  const currentStreak = overviewQuery.data?.currentStreak ?? 0;

  const leaderboardQuery = useQuery({
    queryKey: [
      'leaderboard',
      'weekly',
      user?.fullName,
      user?.avatarUrl,
      user?.targetLevel,
      totalXp,
      currentStreak,
    ],
    queryFn: () =>
      leaderboardAdapter.getWeeklyGroupLeaderboard({
        fullName: user?.fullName ?? 'Học viên',
        avatarUrl: user?.avatarUrl ?? null,
        targetLevel: user?.targetLevel ?? 'B2',
        totalXp,
        currentStreak,
      }),
  });

  const members = leaderboardQuery.data ?? [];
  const me = members.find((m) => m.isCurrentUser);
  const aboveMe = me && me.rank > 1 ? members.find((m) => m.rank === me.rank - 1) : null;
  const xpGap = aboveMe && me ? Math.max(10, aboveMe.weeklyXp - me.weeklyXp + 10) : 0;

  // Arrange podium visually as: #2 (left), #1 (center), #3 (right)
  const podiumOrder = [members[1], members[0], members[2]].filter(
    (m): m is LeaderboardMember => Boolean(m),
  );

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-5 sm:px-6 lg:px-8">
        {/* Top League Banner */}
        <section className="overflow-hidden rounded-3xl border-2 border-[#E07A00] border-b-[6px] bg-gradient-to-r from-[#FF9600] via-[#FFA800] to-[#FFC800] p-6 text-white shadow-md sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="duo-hero-float shrink-0 rounded-2xl bg-[#FFF7E6] p-2 shadow-inner">
                <MimiMascot
                  mood="trophy"
                  size={88}
                  alt="Mèo Mimi cầm cúp Bảng xếp hạng tuần"
                />
              </div>
              <div>
                <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[11px] bg-white px-3 text-xs font-extrabold text-[#223054] shadow-xs">
                  <DuoTrophyIcon size={16} />
                  <span>Giải đấu học tập hàng tuần</span>
                </span>
                <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  Bảng xếp hạng Tuần
                </h1>
                <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                  Cùng thi đua học từ mới và ôn tập mỗi ngày với nhóm học của bạn.
                </p>
              </div>
            </div>

            {me && (
              <div className="flex flex-col items-start gap-2 rounded-2xl border-2 border-white/80 bg-white px-5 py-3.5 shadow-sm sm:items-end">
                <RankBadge rank={me.rank} size="md" />
                <p className="text-sm font-bold text-slate-700">
                  Tuần này bạn đã tích lũy{' '}
                  <strong className="text-[#EA580C]">{formatXp(me.weeklyXp)} XP</strong>
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Top 3 Podium + Full Group List */}
          <div className="space-y-6 lg:col-span-8">
            {/* Top 3 Visual Podium */}
            {!leaderboardQuery.isLoading && !leaderboardQuery.isError && podiumOrder.length >= 3 && (
              <section
                aria-label="Top 3 tuần này"
                className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-5 sm:p-6"
              >
                <div className="mb-5 flex items-center justify-between">
                  <h2 className="font-heading text-base font-extrabold text-slate-900">
                    Bục vinh danh Top 3
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                    <DuoSparkleIcon size={16} />
                    <span>Nhấn vào thành viên để xem hồ sơ</span>
                  </span>
                </div>

                <div className="grid grid-cols-3 items-end gap-3 pt-2">
                  {podiumOrder.map((member) => {
                    const rankKey = (member.rank <= 3 ? member.rank : 3) as 1 | 2 | 3;
                    const cfg = PODIUM_CONFIG[rankKey];
                    return (
                      <button
                        key={member.userId}
                        type="button"
                        onClick={() => setSelectedMember(member)}
                        className="group flex flex-col items-center text-center focus:outline-none"
                      >
                        <div className="relative mb-2 transition-transform duration-150 group-hover:-translate-y-1">
                          {member.rank === 1 && (
                            <DuoCrownIcon size={24} className="mx-auto mb-1" />
                          )}
                          <MemberAvatar member={member} size="lg" />
                        </div>

                        <p className="max-w-full truncate text-xs font-extrabold text-slate-900 sm:text-sm">
                          {member.fullName}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-[#D97706]">
                          <DuoBoltIcon size={14} />
                          <span>{formatXp(member.weeklyXp)} XP</span>
                        </p>

                        <div
                          className={`mt-2.5 flex w-full flex-col items-center justify-center gap-0.5 rounded-t-2xl border-2 border-b-0 ${cfg.pillarHeight} ${cfg.pillarBg} ${cfg.border}`}
                        >
                          <DuoMedalIcon rank={rankKey} size={32} />
                          <span className="font-heading text-sm font-extrabold text-slate-900/90">
                            #{member.rank}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Full Leaderboard List */}
            <section className="overflow-hidden rounded-3xl border-2 border-slate-200 border-b-4 bg-white">
              <div className="flex items-center justify-between border-b-2 border-slate-100 px-5 py-4 sm:px-6">
                <div>
                  <h2 className="font-heading text-lg font-extrabold text-slate-900">
                    Danh sách toàn nhóm
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    {members.length} thành viên đang tham gia tuần này
                  </p>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {leaderboardQuery.isLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Skeleton key={i} className="h-16 w-full rounded-2xl" />
                    ))}
                  </div>
                ) : leaderboardQuery.isError ? (
                  <ErrorRetryBox
                    message="Không thể tải bảng xếp hạng tuần."
                    onRetry={() => void leaderboardQuery.refetch()}
                  />
                ) : members.length === 0 ? (
                  <EmptyState
                    title="Chưa có dữ liệu xếp hạng tuần"
                    description="Hoàn thành phiên học hôm nay để ghi danh lên Bảng xếp hạng tuần."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {members.map((member) => (
                      <LeaderboardRow
                        key={member.userId}
                        member={member}
                        onClick={() => setSelectedMember(member)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Sticky Column: Climb Target + How XP Works */}
          <aside className="space-y-5 lg:col-span-4">
            <div className="space-y-5 lg:sticky lg:top-6">
              {/* Climb 1 Rank Motivation Card */}
              <section className="rounded-3xl border-2 border-amber-200 border-b-4 bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-base font-extrabold text-slate-900">
                      {me?.rank === 1 ? 'Bạn đang dẫn đầu!' : 'Mục tiêu thăng hạng'}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {me?.rank === 1 ? (
                        'Giữ vững phong độ để bảo vệ ngôi đầu bảng tuần này nhé!'
                      ) : aboveMe ? (
                        <>
                          Cần thêm <strong className="text-[#D97706]">{formatXp(xpGap)} XP</strong>{' '}
                          để vượt qua <strong className="text-slate-900">{aboveMe.fullName}</strong>{' '}
                          lên hạng #{aboveMe.rank}.
                        </>
                      ) : (
                        'Hoàn thành bài học hoặc ôn tập để nhận thêm XP và thăng hạng.'
                      )}
                    </p>
                  </div>
                  <MimiMascot
                    mood={me?.rank === 1 ? 'cheer' : 'medal'}
                    size={60}
                    alt="Mèo Mimi cổ vũ thăng hạng"
                    className="shrink-0"
                  />
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    to="/courses"
                    className="duo-btn-orange inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
                  >
                    <span>Học bài kiếm XP</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/review"
                    className="duo-btn-blue inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold"
                  >
                    <span>Ôn từ tăng tốc</span>
                  </Link>
                </div>
              </section>

              {/* Simple Rules Card */}
              <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-5">
                <h2 className="font-heading text-base font-extrabold text-slate-900">
                  Cách tính điểm tuần
                </h2>
                <ul className="mt-3 space-y-2.5 text-xs font-bold text-slate-600">
                  <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
                    <DuoBoltIcon size={18} />
                    <span>Học từ mới và làm bài thực hành để cộng XP</span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
                    <DuoFlameIcon size={18} />
                    <span>Duy trì chuỗi học mỗi ngày để giữ nhịp đều</span>
                  </li>
                  <li className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2">
                    <DuoTrophyIcon size={18} />
                    <span>Top 3 mỗi tuần nhận huy hiệu Vàng · Bạc · Đồng</span>
                  </li>
                </ul>
              </section>
            </div>
          </aside>
        </div>
      </div>

      <QuickProfileModal member={selectedMember} onClose={() => setSelectedMember(null)} />
    </div>
  );
}
