import type { ReactNode } from 'react';
import { BookOpen, Flame, Sparkles, Trophy, Volume2, Zap } from 'lucide-react';
import { formatXp } from '@/utils/formatters';

type BadgeVariant = 'streak' | 'xp' | 'words' | 'audio';

const VARIANT_STYLES: Record<
  BadgeVariant,
  {
    cardBorder: string;
    iconBox: string;
    valueColor: string;
    accentPill: string;
  }
> = {
  words: {
    cardBorder: 'border-slate-200 border-b-emerald-300/80 hover:border-emerald-300',
    iconBox: 'bg-[#10B981] border-b-4 border-[#059669] text-white',
    valueColor: 'text-slate-900',
    accentPill: 'text-emerald-700',
  },
  audio: {
    cardBorder: 'border-slate-200 border-b-sky-300/80 hover:border-sky-300',
    iconBox: 'bg-[#1CB0F6] border-b-4 border-[#0284C7] text-white',
    valueColor: 'text-slate-900',
    accentPill: 'text-sky-700',
  },
  streak: {
    cardBorder: 'border-slate-200 border-b-amber-300/90 hover:border-amber-400',
    iconBox: 'bg-[#FF9600] border-b-4 border-[#D97706] text-white',
    valueColor: 'text-slate-900',
    accentPill: 'text-amber-700',
  },
  xp: {
    cardBorder: 'border-slate-200 border-b-yellow-300/90 hover:border-yellow-400',
    iconBox: 'bg-[#FFC800] border-b-4 border-[#D97706] text-slate-900',
    valueColor: 'text-slate-900',
    accentPill: 'text-amber-700',
  },
};

function DuolingoMetricIcon({ variant, compact }: { variant: BadgeVariant; compact?: boolean }) {
  const style = VARIANT_STYLES[variant];
  const boxSize = compact ? 'h-12 w-12 rounded-2xl' : 'h-14 w-14 rounded-2xl';
  const iconSize = compact ? 'h-6 w-6' : 'h-7 w-7';

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center shadow-xs transition-transform duration-150 group-hover:scale-105 ${boxSize} ${style.iconBox}`}
    >
      {variant === 'words' && <BookOpen className={`${iconSize} stroke-[2.4]`} />}
      {variant === 'audio' && <Volume2 className={`${iconSize} stroke-[2.4]`} />}
      {variant === 'streak' && <Flame className={`${iconSize} fill-white stroke-[2]`} />}
      {variant === 'xp' && <Zap className={`${iconSize} fill-slate-900 stroke-[2]`} />}
    </div>
  );
}

interface MetricBadgeCardProps {
  variant: BadgeVariant;
  label: string;
  value: string | number;
  unit?: string;
  subtitle: string;
  subtitleIcon?: ReactNode;
  testId?: string;
  compact?: boolean;
}

export function MetricBadgeCard({
  variant,
  label,
  value,
  unit,
  subtitle,
  subtitleIcon,
  testId,
  compact = false,
}: MetricBadgeCardProps) {
  const style = VARIANT_STYLES[variant];

  return (
    <article
      className={`group flex min-w-0 items-center overflow-hidden rounded-2xl border-2 border-b-4 bg-white transition-all duration-150 hover:-translate-y-0.5 ${style.cardBorder} ${
        compact ? 'gap-3.5 px-4 py-3.5' : 'gap-4 p-4 sm:p-5'
      }`}
    >
      <DuolingoMetricIcon variant={variant} compact={compact} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <p
          data-testid={testId}
          className="mt-0.5 flex flex-wrap items-baseline gap-1 font-heading leading-tight"
        >
          <span
            className={`font-extrabold tracking-tight ${style.valueColor} ${
              compact ? 'text-2xl' : 'text-3xl'
            }`}
          >
            {value}
          </span>
          {unit ? (
            <>
              {' '}
              <span className={`font-bold text-slate-500 ${compact ? 'text-xs' : 'text-sm'}`}>
                {unit}
              </span>
            </>
          ) : null}
        </p>
        <p
          title={subtitle}
          className={`mt-1 flex w-full min-w-0 items-center gap-1 text-xs font-bold ${style.accentPill}`}
        >
          {subtitleIcon}
          <span className="min-w-0 flex-1 truncate">{subtitle}</span>
        </p>
      </div>
    </article>
  );
}

export function StreakCard({
  currentStreak,
  longestStreak,
  testId,
  compact = false,
}: {
  currentStreak: number;
  longestStreak: number;
  testId?: string;
  compact?: boolean;
}) {
  return (
    <MetricBadgeCard
      variant="streak"
      label="Streak hiện tại"
      value={currentStreak}
      unit="ngày"
      subtitle={`Cao nhất: ${longestStreak} ngày`}
      subtitleIcon={<Trophy className="h-3.5 w-3.5 shrink-0 text-[#FF9600]" />}
      testId={testId}
      compact={compact}
    />
  );
}

export function XpCard({
  totalXp,
  subtitle = 'Đồng bộ toàn hệ thống',
  testId,
  compact = false,
}: {
  totalXp: number;
  subtitle?: string;
  testId?: string;
  compact?: boolean;
}) {
  return (
    <MetricBadgeCard
      variant="xp"
      label="Tổng điểm XP"
      value={formatXp(totalXp)}
      unit="XP"
      subtitle={subtitle}
      subtitleIcon={<Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
      testId={testId}
      compact={compact}
    />
  );
}

export function LearnedWordsCard({
  learnedWordsCount,
  totalCatalog = 3813,
  compact = false,
}: {
  learnedWordsCount: number;
  totalCatalog?: number;
  compact?: boolean;
}) {
  const rawPct = totalCatalog > 0 ? (learnedWordsCount / totalCatalog) * 100 : 0;
  const formattedPct =
    rawPct > 0 && rawPct < 1 ? rawPct.toFixed(1) : String(Math.min(100, Math.round(rawPct)));

  return (
    <MetricBadgeCard
      variant="words"
      label="Từ đã thuộc"
      value={formatXp(learnedWordsCount)}
      unit="từ"
      subtitle={`${formattedPct}% Oxford 3000`}
      subtitleIcon={<BookOpen className="h-3.5 w-3.5 shrink-0 text-emerald-500" />}
      compact={compact}
    />
  );
}

export function AudioStandardCard({ compact = false }: { compact?: boolean }) {
  return (
    <MetricBadgeCard
      variant="audio"
      label="Phát âm chuẩn"
      value="US / UK"
      subtitle="Tốc độ 1.0× & 0.7×"
      subtitleIcon={<Volume2 className="h-3.5 w-3.5 shrink-0 text-[#1CB0F6]" />}
      compact={compact}
    />
  );
}
