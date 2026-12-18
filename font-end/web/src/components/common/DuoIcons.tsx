interface DuoIconProps {
  size?: number;
  className?: string;
}

function AssetIcon({
  src,
  size = 20,
  className = '',
}: {
  src: string;
  size?: number;
  className?: string;
}) {
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 select-none object-contain ${className}`}
    />
  );
}

/** Custom LexiTag Flame (Streak) */
export function DuoFlameIcon({ size = 20, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/streak.svg" size={size} className={className} />;
}

/** Custom LexiTag Lightning Bolt (XP) */
export function DuoBoltIcon({ size = 20, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/xp.svg" size={size} className={className} />;
}

/** Custom LexiTag Star (Review / Quests) */
export function DuoStarIcon({
  size = 20,
  className = '',
}: DuoIconProps & { tone?: 'blue' | 'gold' }) {
  return <AssetIcon src="/icons/ui/star.svg" size={size} className={className} />;
}

/** Custom LexiTag Sparkles (Goals / Milestones) */
export function DuoSparkleIcon({ size = 20, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/sparkles.svg" size={size} className={className} />;
}

/** Custom LexiTag Word Count / Book (Learned Words) */
export function DuoBookIcon({ size = 20, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/word-count.svg" size={size} className={className} />;
}

/** Custom LexiTag Golden Trophy (Leaderboard) */
export function DuoTrophyIcon({ size = 22, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/trophy.svg" size={size} className={className} />;
}

/** Custom LexiTag Target (Completed Lessons / Goal) */
export function DuoTargetIcon({ size = 20, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/target.svg" size={size} className={className} />;
}

/** Custom LexiTag Crown (Mastered / Rank #1) */
export function DuoCrownIcon({ size = 18, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/crown.svg" size={size} className={className} />;
}

/** Custom LexiTag Clock (Timer / History) */
export function DuoClockIcon({ size = 18, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/clock.svg" size={size} className={className} />;
}

/** Custom LexiTag AI Icon */
export function DuoAiIcon({ size = 18, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/ai.svg" size={size} className={className} />;
}

/** Custom LexiTag Close Icon */
export function DuoCloseIcon({
  size = 18,
  light = false,
  className = '',
}: DuoIconProps & { light?: boolean }) {
  return (
    <AssetIcon
      src={light ? '/icons/ui/close-light.svg' : '/icons/ui/close.svg'}
      size={size}
      className={className}
    />
  );
}

/** Custom LexiTag Rank #1/#2/#3 Badges */
export function DuoRankIcon({
  rank,
  size = 28,
  className = '',
}: DuoIconProps & { rank: 1 | 2 | 3 }) {
  const src =
    rank === 1
      ? '/icons/ui/rank-1-gold.svg'
      : rank === 2
        ? '/icons/ui/rank-2-silver.svg'
        : '/icons/ui/rank-3-bronze.svg';
  return <AssetIcon src={src} size={size} className={className} />;
}

/** Custom LexiTag Podium Medals */
export function DuoMedalIcon({
  rank,
  size = 32,
  className = '',
}: DuoIconProps & { rank: 1 | 2 | 3 }) {
  const src =
    rank === 1
      ? '/icons/ui/medal-gold.svg'
      : rank === 2
        ? '/icons/ui/medal-silver.svg'
        : '/icons/ui/medal-bronze.svg';
  return <AssetIcon src={src} size={size} className={className} />;
}

/** Custom LexiTag Lesson Node States (Active Star / Completed Check) */
export function DuoLessonStarIcon({ size = 34, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/lesson-star.svg" size={size} className={className} />;
}

export function DuoLessonCompleteIcon({ size = 34, className = '' }: DuoIconProps) {
  return <AssetIcon src="/icons/ui/lesson-complete.svg" size={size} className={className} />;
}

/** Chunky lineless Rounded Padlock (Locked Lesson / Gate) */
export function DuoLockIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M7.5 10V7.8a4.5 4.5 0 0 1 9 0V10"
        stroke="#94A3B8"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <rect x="4.5" y="9.5" width="15" height="11.5" rx="3.5" fill="#94A3B8" />
      <path d="M12 9.5h4a3.5 3.5 0 0 1 3.5 3.5v4.5a3.5 3.5 0 0 1-3.5 3.5h-4V9.5Z" fill="#64748B" opacity="0.3" />
      <circle cx="12" cy="14.5" r="1.6" fill="#F8FAFC" />
      <rect x="11.2" y="15.3" width="1.6" height="2.6" rx="0.8" fill="#F8FAFC" />
    </svg>
  );
}

/** Solid filled Duolingo Guidebook / Spiral Notebook icon (exact solid glyph w/ cutouts) */
export function DuoNotebookIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* 3 chunky spiral binder rings on the left */}
      <rect x="2.5" y="5.2" width="4.4" height="2.6" rx="1.3" fill="currentColor" />
      <rect x="2.5" y="10.7" width="4.4" height="2.6" rx="1.3" fill="currentColor" />
      <rect x="2.5" y="16.2" width="4.4" height="2.6" rx="1.3" fill="currentColor" />
      {/* Solid filled notebook body with crisp inner cutout lines using evenodd */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8.4 3.2h9.2c1.8 0 3.2 1.4 3.2 3.2v11.2c0 1.8-1.4 3.2-3.2 3.2H8.4c-1.5 0-2.7-1.2-2.7-2.7v-0.6h1.2c1.1 0 2-0.9 2-2s-0.9-2-2-2H5.7v-1.5h1.2c1.1 0 2-0.9 2-2s-0.9-2-2-2H5.7V6.5h1.2c1.1 0 2-0.9 2-2s-0.9-2-2-2H5.7v0.7c0-0 1.2-0 2.7 0Zm2.1 4.2c-.6 0-1.1.5-1.1 1.1s.5 1.1 1.1 1.1h6.4c.6 0 1.1-.5 1.1-1.1s-.5-1.1-1.1-1.1h-6.4Zm0 4.1c-.6 0-1.1.5-1.1 1.1s.5 1.1 1.1 1.1h6.4c.6 0 1.1-.5 1.1-1.1s-.5-1.1-1.1-1.1h-6.4Zm0 4.1c-.6 0-1.1.5-1.1 1.1s.5 1.1 1.1 1.1h4.1c.6 0 1.1-.5 1.1-1.1s-.5-1.1-1.1-1.1h-4.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Chunky Rounded Stacked Cards Icon (Flashcards / Vocab Handbook) */
export function DuoCardsIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect x="6" y="3" width="14" height="15" rx="3" fill="currentColor" opacity="0.4" />
      <rect x="4" y="6" width="14" height="15" rx="3" fill="currentColor" />
      <rect x="7" y="10" width="8" height="2.2" rx="1.1" fill="#0F172A" opacity="0.22" />
      <rect x="7" y="14" width="5.5" height="2.2" rx="1.1" fill="#0F172A" opacity="0.22" />
    </svg>
  );
}

/** Chunky Rounded Play Pill Icon (Practice Step) */
export function DuoPlayIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="9.5" fill="currentColor" opacity="0.24" />
      <path
        d="M9.8 7.8c0-1 1.1-1.6 1.9-1.1l6.1 4.2c.8.5.8 1.7 0 2.2l-6.1 4.2c-.8.5-1.9-.1-1.9-1.1V7.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Solid Filled Duolingo Speaker Icon (Audio Playback) */
export function DuoSpeakerIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M3.5 9.2h3.1l4.8-4c.8-.6 1.9-.1 1.9.9v11.8c0 1-1.1 1.5-1.9.9l-4.8-4H3.5c-1 0-1.8-.8-1.8-1.8V11c0-1 .8-1.8 1.8-1.8Z"
        fill="currentColor"
      />
      <path
        d="M16.2 8.4a5.2 5.2 0 0 1 0 7.2M18.9 5.9a8.7 8.7 0 0 1 0 12.2"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Solid Filled Emerald Check Badge (Completed / Verified) */
export function DuoCheckCircleIcon({ size = 18, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="9.8" fill="#10B981" />
      <path
        d="m8.2 12.3 2.5 2.5 5.2-5.4"
        stroke="#FFFFFF"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Chunky lineless Golden Duolingo Bell (Notifications) */
export function DuoBellIcon({ size = 20, className = '' }: DuoIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="19.2" r="2.4" fill="#E07A00" />
      <path
        d="M12 2.6a1.4 1.4 0 0 1 1.4 1.4v.8A6.5 6.5 0 0 1 18.5 11v3.6l1.3 1.7c.6.8 0 1.9-1 1.9H5.2c-1 0-1.6-1.1-1-1.9l1.3-1.7V11a6.5 6.5 0 0 1 5.1-6.2V4A1.4 1.4 0 0 1 12 2.6Z"
        fill="#FFC800"
      />
      <path
        d="M12 2.6a1.4 1.4 0 0 1 1.4 1.4v.8A6.5 6.5 0 0 1 18.5 11v3.6l1.3 1.7c.6.8 0 1.9-1 1.9H12V2.6Z"
        fill="#FF9600"
        opacity="0.35"
      />
      <path
        d="M8.5 10.6a3.7 3.7 0 0 1 2.2-3.4"
        stroke="#FFF7CC"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
