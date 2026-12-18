import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Crown, Users, X } from 'lucide-react';
import {
  DuoBoltIcon,
  DuoCloseIcon,
  DuoFlameIcon,
  DuoRankIcon,
  DuoTrophyIcon,
} from '@/components/common/DuoIcons';
import { useAuth } from '@/app/AuthProvider';
import { leaderboardAdapter } from '@/services/adapters/leaderboard.adapter';
import { EmptyState, ErrorRetryBox, Skeleton } from '@/components/common/CommonUi';
import { MimiMascot } from '@/components/common/MimiMascot';
import { RankBadge } from '@/components/common/RankBadge';
import { formatXp, getInitials } from '@/utils/formatters';
import type { CefrLevel, LeaderboardMember } from '@/types/models';

const LEVEL_PILL_STYLE: Record<CefrLevel, string> = {
  A1: 'border-amber-300 bg-amber-50 text-amber-800',
  A2: 'border-sky-300 bg-sky-50 text-sky-700',
  B1: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  B2: 'border-indigo-300 bg-indigo-50 text-indigo-700',
};

const INITIALS_SOLID = [
  'bg-[#FF9600]',
  'bg-[#1CB0F6]',
  'bg-[#10B981]',
  'bg-[#6366F1]',
  'bg-[#F43F5E]',
];

export function getRankMedalStyle(rank: number): string {
  if (rank === 1) {
    return 'bg-[#FFC800] border-b-[3px] border-[#D97706] text-slate-900';
  }
  if (rank === 2) {
    return 'bg-[#CBD5E1] border-b-[3px] border-[#94A3B8] text-slate-800';
  }
  if (rank === 3) {
    return 'bg-[#FB923C] border-b-[3px] border-[#C2410C] text-white';
  }
  return 'bg-slate-100 border-2 border-slate-200 text-slate-600';
}

export function MemberAvatar({
  member,
  size = 'md',
}: {
  member: LeaderboardMember;
  size?: 'md' | 'lg';
}) {
  const bgColor =
    INITIALS_SOLID[(member.rank - 1) % INITIALS_SOLID.length] ?? INITIALS_SOLID[0];
  const circleSize = size === 'lg' ? 'h-14 w-14 text-lg' : 'h-11 w-11 text-xs';

  return (
    <div className="relative shrink-0">
      <div
        className={`flex items-center justify-center overflow-hidden rounded-full border-2 border-white font-heading font-extrabold text-white shadow-xs ring-2 ring-slate-100 ${bgColor} ${circleSize}`}
      >
        {member.avatarUrl ? (
          <img
            src={member.avatarUrl}
            alt={`Ảnh đại diện của ${member.fullName}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(member.fullName)}</span>
        )}
      </div>

      {member.rank === 1 && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#FFC800] text-slate-900 shadow-xs"
        >
          <Crown className="h-3 w-3" />
        </span>
      )}

      <span
        className={`absolute -right-1 -bottom-1 rounded-full border px-1.5 py-0.5 text-[9px] font-extrabold leading-none shadow-2xs ${LEVEL_PILL_STYLE[member.level]}`}
      >
        {member.level}
      </span>
    </div>
  );
}

export function LeaderboardRow({
  member,
  onClick,
}: {
  member: LeaderboardMember;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition-all duration-150 hover:-translate-y-0.5 ${
        member.isCurrentUser
          ? 'border-[#FF9600] border-b-4 bg-amber-50/70'
          : 'border-slate-200 border-b-[3px] bg-white hover:border-slate-300 hover:bg-slate-50/80'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {member.rank <= 3 ? (
          <span
            aria-label={`Hạng ${member.rank}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center"
          >
            <DuoRankIcon rank={member.rank as 1 | 2 | 3} size={32} />
          </span>
        ) : (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-heading text-xs font-extrabold ${getRankMedalStyle(
              member.rank,
            )}`}
          >
            {member.rank}
          </span>
        )}

        <MemberAvatar member={member} />

        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-extrabold text-slate-900 transition group-hover:text-[#D97706]">
            <span className="truncate">{member.fullName}</span>
            {member.isCurrentUser && (
              <span className="shrink-0 rounded-lg bg-[#FF9600] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                Bạn
              </span>
            )}
          </p>
          <p className="mt-0.5 flex items-center gap-2.5 text-[11px] font-bold text-slate-500">
            <span>{member.wordsThisWeek} từ tuần này</span>
            <span className="inline-flex items-center gap-0.5 text-[#D97706]">
              <DuoFlameIcon size={14} />
              {member.streakDays} ngày
            </span>
          </p>
        </div>
      </div>

      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-xl border-2 px-3 py-1 text-xs font-extrabold ${
          member.isCurrentUser
            ? 'border-amber-300 bg-white text-[#D97706]'
            : 'border-slate-200 bg-slate-50 text-slate-700'
        }`}
      >
        <DuoBoltIcon size={15} />
        <span>{formatXp(member.weeklyXp)} XP</span>
      </span>
    </button>
  );
}

export function QuickProfileModal({
  member,
  onClose,
}: {
  member: LeaderboardMember | null;
  onClose: () => void;
}) {
  if (!member) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hồ sơ công khai"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <RankBadge rank={member.rank} size="sm" />
          <button
            type="button"
            aria-label="Đóng hồ sơ nhanh"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform duration-100 hover:scale-105 active:scale-95"
          >
            <DuoCloseIcon size={30} />
          </button>
        </div>

        <div className="mt-4 flex items-center gap-3.5">
          <MemberAvatar member={member} size="lg" />
          <div>
            <h3 className="font-heading text-lg font-extrabold text-slate-900">
              {member.fullName}
            </h3>
            <p className="text-xs font-bold text-slate-500">
              Mục tiêu trình độ {member.level} • Thành viên nhóm học
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-2.5">
            <span className="block text-[10px] font-extrabold uppercase text-amber-700">
              XP tuần
            </span>
            <strong className="mt-0.5 block text-sm font-extrabold text-slate-900">
              {formatXp(member.weeklyXp)}
            </strong>
          </div>
          <div className="rounded-2xl border-2 border-sky-200 bg-sky-50/60 p-2.5">
            <span className="block text-[10px] font-extrabold uppercase text-sky-700">
              Từ tuần
            </span>
            <strong className="mt-0.5 block text-sm font-extrabold text-slate-900">
              {member.wordsThisWeek}
            </strong>
          </div>
          <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-2.5">
            <span className="block text-[10px] font-extrabold uppercase text-emerald-700">
              Streak
            </span>
            <strong className="mt-0.5 block text-sm font-extrabold text-slate-900">
              {member.streakDays} ngày
            </strong>
          </div>
        </div>

        {member.badges.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {member.badges.map((badge) => (
              <span
                key={badge}
                className="rounded-full border-2 border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800"
              >
                {badge}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function GroupLeaderboardModal({
  open,
  loading,
  error,
  members,
  onRetry,
  onSelectMember,
  onClose,
}: {
  open: boolean;
  loading: boolean;
  error: boolean;
  members: LeaderboardMember[];
  onRetry: () => void;
  onSelectMember: (member: LeaderboardMember) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bảng xếp hạng nhóm tuần này"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b-2 border-slate-100 bg-amber-50/50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-amber-200 bg-amber-50">
              <DuoTrophyIcon size={20} />
            </div>
            <h2 className="font-heading text-lg font-extrabold text-slate-900">
              Bảng xếp hạng nhóm tuần này
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng bảng xếp hạng"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-2xl" />
              ))}
            </div>
          ) : error ? (
            <ErrorRetryBox message="Không thể tải bảng xếp hạng tuần." onRetry={onRetry} />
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
                  onClick={() => onSelectMember(member)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function WeeklyLeaderboardWidget({
  totalXp,
  currentStreak,
  compact = false,
}: {
  totalXp: number;
  currentStreak: number;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<LeaderboardMember | null>(null);

  const query = useQuery({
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

  const members = query.data ?? [];
  const me = members.find((m) => m.isCurrentUser);
  const topPreview = members.slice(0, 4);

  if (compact) {
    return (
      <section className="overflow-hidden rounded-3xl border-2 border-amber-200/90 border-b-4 bg-gradient-to-b from-amber-50/70 to-white p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
              Bảng xếp hạng tuần
            </h2>
            {query.isLoading ? (
              <Skeleton className="mt-2 h-6 w-40 rounded-full" />
            ) : me ? (
              <div className="mt-2">
                <RankBadge rank={me.rank} size="sm" />
              </div>
            ) : null}
            <p className="mt-2.5 text-sm font-medium leading-relaxed text-slate-600">
              {me
                ? `Bạn đang ở hạng #${me.rank} với ${formatXp(me.weeklyXp)} XP tuần này.`
                : 'Học mỗi ngày để leo top cùng nhóm học của bạn.'}
            </p>
          </div>
          <MimiMascot
            mood="medal"
            size={68}
            alt="Mèo Mimi trao huy chương bảng xếp hạng"
            className="shrink-0"
          />
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          <Link
            to="/leaderboard"
            className="duo-btn-blue inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold"
          >
            <DuoTrophyIcon size={18} />
            <span>Mở Bảng xếp hạng</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setGroupModalOpen(true)}
            className="duo-btn-ghost inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-extrabold"
          >
            <Users className="h-4 w-4 text-[#1CB0F6]" />
            <span>Xem toàn bộ nhóm</span>
          </button>
        </div>

        <GroupLeaderboardModal
          open={groupModalOpen}
          loading={query.isLoading}
          error={query.isError}
          members={members}
          onRetry={() => void query.refetch()}
          onSelectMember={(member) => setSelectedMember(member)}
          onClose={() => setGroupModalOpen(false)}
        />

        <QuickProfileModal member={selectedMember} onClose={() => setSelectedMember(null)} />
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-3xl border-2 border-slate-200 bg-white">
      {/* League Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 bg-gradient-to-r from-amber-50/80 via-white to-white px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <MimiMascot mood="medal" size={52} alt="Mèo Mimi trao huy chương bảng xếp hạng" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-lg font-extrabold text-slate-900">
                Bảng xếp hạng Tuần
              </h2>
            </div>
            {me && (
              <div className="mt-1">
                <RankBadge rank={me.rank} size="sm" />
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setGroupModalOpen(true)}
          className="duo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
        >
          <Users className="h-4 w-4 text-[#1CB0F6]" />
          <span>Xem toàn bộ nhóm</span>
        </button>
      </div>

      <div className="p-5 sm:p-6">
        {query.isLoading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
            <Skeleton className="h-16 w-full rounded-2xl" />
          </div>
        ) : (
          <div className="space-y-2.5">
            {topPreview.map((member) => (
              <LeaderboardRow
                key={member.userId}
                member={member}
                onClick={() => setSelectedMember(member)}
              />
            ))}
          </div>
        )}
      </div>

      <GroupLeaderboardModal
        open={groupModalOpen}
        loading={query.isLoading}
        error={query.isError}
        members={members}
        onRetry={() => void query.refetch()}
        onSelectMember={(member) => setSelectedMember(member)}
        onClose={() => setGroupModalOpen(false)}
      />

      <QuickProfileModal member={selectedMember} onClose={() => setSelectedMember(null)} />
    </section>
  );
}
