export interface StageBadgeProps {
  stage: number;
  completed?: boolean;
  className?: string;
}

export function StageBadge({ stage, completed = false, className = '' }: StageBadgeProps) {
  const width = 98 + Math.max(0, String(stage).length - 1) * 8;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height="30"
      viewBox={`0 0 ${width} 30`}
      role="img"
      aria-label={`Chặng ${stage}${completed ? ' (Đã hoàn thành)' : ''}`}
      className={`inline-block shrink-0 select-none align-middle ${className}`}
    >
      <path fill="#4032B8" d="M10 2H7Q0 2 0 9V12A4 4 0 0 1 0 20V23Q0 30 7 30H10Z" />
      <rect x="9" y="2" width={width - 18} height="28" fill="#4032B8" />
      <g transform={`translate(${width} 0)`}>
        <path fill="#4032B8" d="M-10 2H-7Q0 2 0 9V12A4 4 0 0 0 0 20V23Q0 30-7 30H-10Z" />
        <path fill="#6050EC" d="M-10 0H-7Q0 0 0 7V9.5A4 4 0 0 0 0 17.5V20Q0 27-7 27H-10Z" />
      </g>
      <rect x="9" width={width - 18} height="27" fill="#6050EC" />
      <path fill="#7666FF" d="M29 0H7Q0 0 0 7V9.5A4 4 0 0 1 0 17.5V20Q0 27 7 27H29Z" />
      <path
        stroke="#BCB5FF"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M29 2V4M29 9V11M29 16V18M29 23V25"
      />
      {completed ? (
        <>
          <path
            fill="#F69C10"
            transform="translate(0 1.6)"
            d="M15 5Q16 3 17 5L19 9 23 9.6Q25 10 23.5 11.5L20.5 14.6 21 19Q21.2 21 19.5 20L16 18.2 12 20Q10.6 20.6 11 18.8L11.5 14.6 8.5 11.5Q7 10 9 9.6L13 9Z"
          />
          <path
            fill="#FFDC37"
            d="M15 5Q16 3 17 5L19 9 23 9.6Q25 10 23.5 11.5L20.5 14.6 21 19Q21.2 21 19.5 20L16 18.2 12 20Q10.6 20.6 11 18.8L11.5 14.6 8.5 11.5Q7 10 9 9.6L13 9Z"
          />
          <path
            fill="#FFF493"
            d="M16 4Q15.4 4 15 5L13 9 9 9.6Q7 10 8.5 11.5L11.5 14.6 11 18.8Z"
          />
        </>
      ) : (
        <path
          fill="#5B4CD4"
          stroke="#A89CFF"
          strokeWidth="1.15"
          strokeLinejoin="round"
          d="M15 5Q16 3 17 5L19 9 23 9.6Q25 10 23.5 11.5L20.5 14.6 21 19Q21.2 21 19.5 20L16 18.2 12 20Q10.6 20.6 11 18.8L11.5 14.6 8.5 11.5Q7 10 9 9.6L13 9Z"
        />
      )}
      <text
        x={62 + (width - 98) / 2}
        y="18"
        textAnchor="middle"
        fontFamily="Segoe UI,Arial,sans-serif"
        fontSize="12"
        fontWeight="800"
        fill="#FFFFFF"
      >
        CHẶNG {stage}
      </text>
    </svg>
  );
}
