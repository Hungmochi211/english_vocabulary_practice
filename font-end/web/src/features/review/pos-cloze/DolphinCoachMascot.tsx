interface DolphinCoachMascotProps {
  jumping?: boolean;
  size?: number;
  className?: string;
}

/**
 * Animated Dolphin Coach SVG faithful to the Stitch LingoQuest prototype
 * (idle swim + celebratory jump on correct answer).
 */
export function DolphinCoachMascot({
  jumping = false,
  size = 68,
  className = '',
}: DolphinCoachMascotProps) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 select-none ${jumping ? 'pos-dolphin-jump' : 'pos-dolphin'} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
      >
        {/* Soft Water Ripple & Splash */}
        <g className="pos-splash">
          <ellipse cx="40" cy="68" rx="24" ry="4.5" fill="#84D8FF" fillOpacity="0.55" />
          <circle cx="15" cy="54" r="2.5" fill="#1CB0F6" />
          <circle cx="66" cy="24" r="2" fill="#84D8FF" />
          <circle cx="62" cy="17" r="1.5" fill="#1CB0F6" />
        </g>
        {/* Tail Fin */}
        <g className="pos-dolphin-tail">
          <path d="M18 52C12 50 7 45 9 41C12 43 16 45 20 46L18 52Z" fill="#1899D6" />
          <path d="M18 51C14 56 10 61 13 64C17 61 20 57 22 53L18 51Z" fill="#1899D6" />
        </g>
        {/* Dorsal Fin */}
        <path d="M35 20C32 10 40 7 45 14C46 16 45 19 44 21L35 20Z" fill="#1899D6" />
        {/* Dolphin Body */}
        <path
          d="M18 49C18 32 30 18 46 19C56 20 64 27 67 35C70 36 73 38 72 40C71 42 66 42 62 41C58 49 48 56 36 56C27 56 21 53 18 49Z"
          fill="#1CB0F6"
        />
        {/* Soft Belly */}
        <path
          d="M24 50C28 54 37 55 46 52C54 49 59 44 61 39C54 41 44 43 34 45C29 46 25 48 24 50Z"
          fill="#E0F4FF"
        />
        {/* Pectoral Fin */}
        <path d="M40 43C37 49 39 56 44 57C46 53 46 47 45 43L40 43Z" fill="#1899D6" />
        {/* Friendly Eye & Smile */}
        <circle cx="54" cy="31" r="4" fill="#FFFFFF" />
        <circle cx="55" cy="31" r="2.2" fill="#171E12" />
        <circle cx="55.8" cy="30.2" r="0.8" fill="#FFFFFF" />
        <path
          d="M58 37C61 38.5 64 38 66 36.5"
          stroke="#0B6E99"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
