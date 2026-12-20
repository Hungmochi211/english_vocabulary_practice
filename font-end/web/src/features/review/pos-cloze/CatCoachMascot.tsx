import { useId } from 'react';

export type CatCoachMood = 'study' | 'thinking' | 'celebrate' | 'encourage';
export type CatCoachVariant = 'stage' | 'mini';

interface CatCoachMascotProps {
  mood?: CatCoachMood;
  variant?: CatCoachVariant;
  jumping?: boolean;
  shaking?: boolean;
  size?: number;
  className?: string;
  label?: string;
}

/**
 * Mochi — Fluffy Cream & Caramel Calico Scholar Cat animated SVG mascot.
 * Designed specifically for the LingoCat 4-POS Cloze practice experience:
 * - Distinct soft-shaded kawaii character (rounded ears, tabby stripes, rosy cheeks,
 *   vintage bronze reading glasses, sage scholar ribbon bow + gold bell).
 * - Multi-layered 60fps CSS animations: breathing bob, natural eye blink & reading scan,
 *   playful ear twitch, swishing striped tail, writing pencil paw, flipping book page,
 *   rising teacup steam, glasses glint, and mood-reactive sparkles/tears/hearts.
 * - Uses React useId() so multiple instances never collide on SVG gradient/clip IDs.
 */
export function CatCoachMascot({
  mood = 'study',
  variant = 'stage',
  jumping = false,
  shaking = false,
  size,
  className = '',
  label,
}: CatCoachMascotProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const resolvedMood: CatCoachMood = jumping ? 'celebrate' : mood;
  const isCelebrate = resolvedMood === 'celebrate';
  const isThinking = resolvedMood === 'thinking';
  const isEncourage = resolvedMood === 'encourage';

  const id = (name: string) => `mochi-${uid}-${name}`;

  if (variant === 'mini') {
    const dim = size ?? 74;
    return (
      <div
        style={{ width: dim, height: dim }}
        className={`shrink-0 select-none ${
          isCelebrate
            ? 'cat-celebrate-hop'
            : shaking
              ? 'cat-wrong-react'
              : isEncourage
                ? 'cat-encourage-tilt'
                : 'cat-mini-bob'
        } ${className}`}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full overflow-visible"
        >
          <defs>
            <radialGradient id={id('mini-halo')} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFEDD5" stopOpacity="0.95" />
              <stop offset="72%" stopColor="#FFF7ED" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#FFF7ED" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={id('mini-cream')} x1="60" y1="26" x2="60" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFDF9" />
              <stop offset="65%" stopColor="#FFF1DF" />
              <stop offset="100%" stopColor="#FCDCC0" />
            </linearGradient>
            <linearGradient id={id('mini-ginger')} x1="30" y1="12" x2="90" y2="85" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="55%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
            <linearGradient id={id('mini-ear-in')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="100%" stopColor="#FED7AA" />
            </linearGradient>
            <linearGradient id={id('mini-bow')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A3E635" />
              <stop offset="100%" stopColor="#4D7C0F" />
            </linearGradient>
            <radialGradient id={id('mini-eye')} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#2C1A12" />
              <stop offset="68%" stopColor="#451A03" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>
            <clipPath id={id('mini-head-clip')}>
              <path d="M22 61C22 39 38 26 60 26C82 26 98 39 98 61C98 79 82 91 60 91C38 91 22 79 22 61Z" />
            </clipPath>
          </defs>

          {/* Soft ambient halo */}
          <circle
            cx="60"
            cy="62"
            r="52"
            fill={isEncourage ? '#FFE4E6' : `url(#${id('mini-halo')})`}
            fillOpacity={isEncourage ? '0.68' : undefined}
          />

          {/* Ground shadow */}
          <ellipse cx="60" cy="106" rx="28" ry="6" fill="#E5E7EB" fillOpacity="0.85" />

          {/* Curling mini tail */}
          <g
            className={isEncourage ? 'cat-tail-droop' : 'cat-tail-swish'}
            style={{ transformOrigin: '84px 92px' }}
          >
            <path
              d="M82 93C97 91 106 80 100 70C97 65 91 67 93 73C94 78 90 83 82 85"
              stroke="#5C3220"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M82 93C97 91 106 80 100 70C97 65 91 67 93 73C94 78 90 83 82 85"
              stroke={`url(#${id('mini-ginger')})`}
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            <path
              d="M100 73C99 70 96 67 93 69"
              stroke="#FFF7ED"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>

          {/* Cute plump body */}
          <path
            d="M34 80C32 95 40 104 60 104C80 104 88 95 86 80C84 71 74 68 60 68C46 68 36 71 34 80Z"
            fill={`url(#${id('mini-cream')})`}
            stroke="#5C3220"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Tiny resting paws */}
          <ellipse cx="47" cy="102" rx="9" ry="5.5" fill="#FFFDF9" stroke="#5C3220" strokeWidth="2.4" />
          <ellipse cx="73" cy="102" rx="9" ry="5.5" fill="#FFFDF9" stroke="#5C3220" strokeWidth="2.4" />

          {/* Left ear (twitching normally, drooping when wrong) */}
          <g
            className={isEncourage ? 'cat-ear-droop-l' : 'cat-ear-twitch'}
            style={{ transformOrigin: '36px 40px' }}
          >
            <path
              d="M27 46C22 30 22 17 29 14C34 12 43 22 48 31Z"
              fill={`url(#${id('mini-ginger')})`}
              stroke="#5C3220"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M30 41C27 31 27 22 31 20C34 19 40 26 43 32Z"
              fill={`url(#${id('mini-ear-in')})`}
            />
          </g>

          {/* Right ear (drooping outward when wrong) */}
          <g
            className={isEncourage ? 'cat-ear-droop-r' : undefined}
            style={isEncourage ? { transformOrigin: '84px 40px' } : undefined}
          >
            <path
              d="M93 46C98 30 98 17 91 14C86 12 77 22 72 31Z"
              fill={`url(#${id('mini-ginger')})`}
              stroke="#5C3220"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M90 41C93 31 93 22 89 20C86 19 80 26 77 32Z"
              fill={`url(#${id('mini-ear-in')})`}
            />
          </g>

          {/* Fluffy head base */}
          <path
            d="M22 61C22 39 38 26 60 26C82 26 98 39 98 61C98 79 82 91 60 91C38 91 22 79 22 61Z"
            fill={`url(#${id('mini-cream')})`}
          />

          {/* Calico ginger patches clipped to head */}
          <g clipPath={`url(#${id('mini-head-clip')})`}>
            <path
              d="M16 24C29 22 42 29 44 43C46 53 31 58 18 52Z"
              fill={`url(#${id('mini-ginger')})`}
              fillOpacity="0.92"
            />
            <path
              d="M104 23C91 22 77 30 78 44C79 51 92 52 104 45Z"
              fill={`url(#${id('mini-ginger')})`}
              fillOpacity="0.9"
            />
            {/* Forehead tabby stripes */}
            <path d="M54 27C54 33 55 37 55 40" stroke="#C2410C" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M60 26C60 33 60 38 60 42" stroke="#C2410C" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M66 27C66 33 65 37 65 40" stroke="#C2410C" strokeWidth="3.2" strokeLinecap="round" />
          </g>

          {/* Head outline + cute cheek tufts */}
          <path
            d="M22 61C22 39 38 26 60 26C82 26 98 39 98 61C98 79 82 91 60 91C38 91 22 79 22 61Z"
            stroke="#5C3220"
            strokeWidth="2.8"
          />

          {/* Whiskers */}
          <g stroke="#9A6B52" strokeWidth="1.8" strokeLinecap="round" opacity="0.8">
            <path d="M26 63L15 61" />
            <path d="M26 68L16 70" />
            <path d="M94 63L105 61" />
            <path d="M94 68L104 70" />
          </g>

          {/* Rosy cheeks */}
          <ellipse cx="36" cy="69" rx="7" ry="4.2" fill="#FDA4AF" fillOpacity={isCelebrate ? '0.88' : '0.62'} />
          <ellipse cx="84" cy="69" rx="7" ry="4.2" fill="#FDA4AF" fillOpacity={isCelebrate ? '0.88' : '0.62'} />

          {/* Round bronze scholar glasses */}
          <g stroke="#B45309" strokeWidth="2.4" fill="#FFFFFF" fillOpacity="0.32">
            <circle cx="44" cy="58" r="12" />
            <circle cx="76" cy="58" r="12" />
          </g>
          <path d="M56 58C58 55.5 62 55.5 64 58" stroke="#B45309" strokeWidth="2.4" strokeLinecap="round" />

          {/* Expressive Eyes */}
          {isCelebrate ? (
            <g stroke="#2C1A12" strokeWidth="3.2" strokeLinecap="round">
              <path d="M38 60C41 53 47 53 50 60" />
              <path d="M70 60C73 53 79 53 82 60" />
            </g>
          ) : isEncourage ? (
            <g>
              {/* Soft worried tilted eyebrows */}
              <path d="M35 47.5L46 44" stroke="#7C2D12" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M85 47.5L74 44" stroke="#7C2D12" strokeWidth="2.5" strokeLinecap="round" />
              {/* Glistening empathetic eyes */}
              <g className="cat-eye-wobble" style={{ transformOrigin: '60px 59px' }}>
                <ellipse cx="44" cy="59.5" rx="6.6" ry="6.2" fill={`url(#${id('mini-eye')})`} />
                <ellipse cx="76" cy="59.5" rx="6.6" ry="6.2" fill={`url(#${id('mini-eye')})`} />
                <circle cx="41.8" cy="56.8" r="2.5" fill="#FFFFFF" />
                <circle cx="73.8" cy="56.8" r="2.5" fill="#FFFFFF" />
                <circle cx="46.6" cy="62.2" r="1.5" fill="#BAE6FD" />
                <circle cx="78.6" cy="62.2" r="1.5" fill="#BAE6FD" />
              </g>
              {/* Tiny glistening teardrop on right cheek */}
              <path
                d="M84 61C84 61 88 66.5 88 69C88 71.2 86.2 72.8 84 72.8C81.8 72.8 80 71.2 80 69C80 66.5 84 61 84 61Z"
                fill="#7DD3FC"
                stroke="#0284C7"
                strokeWidth="1.2"
                className="cat-tear-drop"
                style={{ transformOrigin: '84px 66px' }}
              />
            </g>
          ) : (
            <g className="cat-blink" style={{ transformOrigin: '60px 58px' }}>
              <circle cx="44" cy="58" r="6.4" fill={`url(#${id('mini-eye')})`} />
              <circle cx="76" cy="58" r="6.4" fill={`url(#${id('mini-eye')})`} />
              <circle cx="41.8" cy="55.6" r="2.3" fill="#FFFFFF" />
              <circle cx="73.8" cy="55.6" r="2.3" fill="#FFFFFF" />
              <circle cx="46.2" cy="60.4" r="1.1" fill="#FFFFFF" fillOpacity="0.85" />
              <circle cx="78.2" cy="60.4" r="1.1" fill="#FFFFFF" fillOpacity="0.85" />
            </g>
          )}

          {/* Tiny button nose + expressive mouth */}
          <path d="M57.2 66.2C57.2 64.6 62.8 64.6 62.8 66.2C62.8 67.6 60.8 69 60 69C59.2 69 57.2 67.6 57.2 66.2Z" fill="#FB7185" />
          {isCelebrate ? (
            <path d="M53.5 72C55.5 78 64.5 78 66.5 72Z" fill="#FB7185" stroke="#5C3220" strokeWidth="1.9" strokeLinejoin="round" />
          ) : isEncourage ? (
            <path
              d="M54 74.2C56.2 71.2 58.6 71.2 60 72.8C61.4 71.2 63.8 71.2 66 74.2"
              stroke="#5C3220"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M54 71.2C55.5 74.2 58.6 74 60 70.6C61.4 74 64.5 74.2 66 71.2"
              stroke="#5C3220"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Sage scholar ribbon bow + gold bell */}
          <g transform="translate(60, 86)">
            <path d="M0 0L-12 -5C-15 1 -14 7 -10 8L0 3Z" fill={`url(#${id('mini-bow')})`} stroke="#365314" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M0 0L12 -5C15 1 14 7 10 8L0 3Z" fill={`url(#${id('mini-bow')})`} stroke="#365314" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="0" cy="4" r="4.3" fill="#FCD34D" stroke="#92400E" strokeWidth="1.6" />
            <circle cx="0" cy="4.4" r="1.1" fill="#92400E" />
          </g>

          {/* Mood sparkles / soft droplet accent */}
          {isEncourage ? (
            <g className="cat-tear-drop" style={{ transformOrigin: '16px 28px' }}>
              <path
                d="M16 18C16 18 23 26.5 23 30.5C23 34.1 19.9 37 16 37C12.1 37 9 34.1 9 30.5C9 26.5 16 18 16 18Z"
                fill="#BAE6FD"
                stroke="#0284C7"
                strokeWidth="1.6"
              />
            </g>
          ) : (
            <>
              <g className={isCelebrate ? 'cat-sparkle-burst' : 'cat-sparkle-1'} style={{ transformOrigin: '14px 28px' }}>
                <path d="M14 20L16 26L22 28L16 30L14 36L12 30L6 28L12 26Z" fill="#F97316" />
              </g>
              <g className={isCelebrate ? 'cat-sparkle-burst' : 'cat-sparkle-2'} style={{ transformOrigin: '106px 26px' }}>
                <path d="M106 19L107.6 24.4L113 26L107.6 27.6L106 33L104.4 27.6L99 26L104.4 24.4Z" fill="#84CC16" />
              </g>
            </>
          )}
        </svg>
      </div>
    );
  }

  // Full Cozy Scholar Cat Studying at Desk Stage
  const stageWidth = size ?? 268;
  const stageHeight = Math.round(stageWidth * 0.82);

  return (
    <div
      style={{ width: stageWidth, height: stageHeight }}
      className={`mx-auto shrink-0 select-none ${
        isCelebrate ? 'cat-celebrate-hop' : shaking ? 'cat-wrong-react' : ''
      } ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label ?? 'Mèo Mochi trợ giảng đang chăm chỉ học bài'}
    >
      <svg
        viewBox="0 0 320 262"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full overflow-visible"
      >
        <defs>
          {/* Warm ambient backdrop halo */}
          <radialGradient id={id('halo-outer')} cx="50%" cy="46%" r="50%">
            <stop
              offset="0%"
              stopColor={isCelebrate ? '#FEF08A' : isEncourage ? '#FFE4E6' : isThinking ? '#E0F2FE' : '#FFEDD5'}
              stopOpacity="0.95"
            />
            <stop
              offset="56%"
              stopColor={isCelebrate ? '#FFEDD5' : isEncourage ? '#FFF1F2' : '#FFF7ED'}
              stopOpacity="0.72"
            />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={id('halo-inner')} cx="50%" cy="44%" r="50%">
            <stop
              offset="0%"
              stopColor={isCelebrate ? '#DCFCE7' : isEncourage ? '#FECDD3' : '#FFEDD5'}
              stopOpacity={isEncourage ? '0.62' : '0.9'}
            />
            <stop offset="100%" stopColor="#FFF7ED" stopOpacity="0.2" />
          </radialGradient>

          {/* Soft fur gradients */}
          <linearGradient id={id('fur-cream')} x1="160" y1="48" x2="160" y2="195" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFDF9" />
            <stop offset="55%" stopColor="#FFF4E5" />
            <stop offset="100%" stopColor="#FCDCC0" />
          </linearGradient>
          <linearGradient id={id('fur-ginger')} x1="90" y1="30" x2="225" y2="165" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDBA74" />
            <stop offset="50%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
          <linearGradient id={id('fur-ginger-soft')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FED7AA" />
            <stop offset="100%" stopColor="#FB923C" />
          </linearGradient>
          <linearGradient id={id('ear-pink')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="100%" stopColor="#FFEDD5" />
          </linearGradient>

          {/* Eyes */}
          <radialGradient id={id('eye-iris')} cx="50%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#23120B" />
            <stop offset="60%" stopColor="#431F0E" />
            <stop offset="100%" stopColor="#D97706" />
          </radialGradient>

          {/* Sage collar bow */}
          <linearGradient id={id('bow-grad')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#A3E635" />
            <stop offset="100%" stopColor="#4D7C0F" />
          </linearGradient>

          {/* Desk wood */}
          <linearGradient id={id('desk-top')} x1="36" y1="194" x2="284" y2="214" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE6C4" />
            <stop offset="50%" stopColor="#F8D29D" />
            <stop offset="100%" stopColor="#E6B27A" />
          </linearGradient>

          {/* Open book cover */}
          <linearGradient id={id('book-cover')} x1="100" y1="175" x2="220" y2="205" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>

          {/* Glass reflection sweep */}
          <clipPath id={id('lens-l')}>
            <circle cx="133" cy="107" r="19.5" />
          </clipPath>
          <clipPath id={id('lens-r')}>
            <circle cx="187" cy="107" r="19.5" />
          </clipPath>

          {/* Head clip for calico patches */}
          <clipPath id={id('head-clip')}>
            <path d="M98 109C98 72 124 53 160 53C196 53 222 72 222 109C222 138 197 156 160 156C123 156 98 138 98 109Z" />
          </clipPath>

          {/* Body clip for cardigan / fur patches */}
          <clipPath id={id('body-clip')}>
            <path d="M108 178C108 148 128 135 160 135C192 135 212 148 212 178V199H108V178Z" />
          </clipPath>
        </defs>

        {/* Soft Breathing Backdrop Halo */}
        <g className="cat-halo-pulse" style={{ transformOrigin: '160px 124px' }}>
          <circle cx="160" cy="122" r="110" fill={`url(#${id('halo-outer')})`} />
          <circle cx="160" cy="122" r="76" fill={`url(#${id('halo-inner')})`} />
        </g>

        {/* Soft Desk Ground Shadow */}
        <ellipse cx="160" cy="222" rx="116" ry="11" fill="#F1E5D8" fillOpacity="0.9" />

          {/* Floating sparkles (hide top-right star while bubble/heart occupies that space) */}
          {!isEncourage && (
            <g className={isCelebrate ? 'cat-sparkle-burst' : 'cat-sparkle-1'} style={{ transformOrigin: '60px 68px' }}>
              <path d="M60 55L63.5 64.5L73 68L63.5 71.5L60 81L56.5 71.5L47 68L56.5 64.5Z" fill="#F97316" />
            </g>
          )}
          {!isThinking && !isEncourage && (
            <g className={isCelebrate ? 'cat-sparkle-burst' : 'cat-sparkle-2'} style={{ transformOrigin: '256px 60px' }}>
              <path d="M256 49L258.8 57.2L267 60L258.8 62.8L256 71L253.2 62.8L245 60L253.2 57.2Z" fill="#84CC16" />
            </g>
          )}
          {isEncourage && (
            /* Sympathetic pale-blue droplet accent on the upper left */
            <g className="cat-tear-drop" style={{ transformOrigin: '72px 72px' }}>
              <path
                d="M72 56C72 56 82 68 82 74C82 79.5 77.5 84 72 84C66.5 84 62 79.5 62 74C62 68 72 56 72 56Z"
                fill="#BAE6FD"
                stroke="#0284C7"
                strokeWidth="2.2"
              />
              <path d="M68 71C67.5 73.5 68.2 76.2 70 78" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          )}
        <circle cx="88" cy="40" r="3.8" fill="#FDBA74" className="cat-sparkle-2" style={{ transformOrigin: '88px 40px' }} />
        <circle cx="232" cy="36" r="3.2" fill="#38BDF8" className="cat-sparkle-1" style={{ transformOrigin: '232px 36px' }} />
        <circle cx="278" cy="108" r="2.8" fill="#FB923C" className="cat-sparkle-3" style={{ transformOrigin: '278px 108px' }} />

        {/* Thinking floating lightbulb / question bubble */}
        {isThinking && (
          <g className="cat-bubble-float" style={{ transformOrigin: '252px 76px' }}>
            <circle cx="252" cy="76" r="19" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2.5" />
            <circle cx="233" cy="96" r="4.5" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="2" />
            <circle cx="225" cy="105" r="2.8" fill="#FFFFFF" stroke="#F59E0B" strokeWidth="1.6" />
            <path
              d="M252 65C247.5 65 244 68.5 244 72.8C244 75.8 245.8 78.2 248.2 79.4V82H255.8V79.4C258.2 78.2 260 75.8 260 72.8C260 68.5 256.5 65 252 65Z"
              fill="#FDE047"
              stroke="#B45309"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <line x1="249" y1="85.2" x2="255" y2="85.2" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {/* Encouraging soft comfort heart + little sweat sparkle */}
        {isEncourage && (
          <g className="cat-float-heart" style={{ transformOrigin: '246px 74px' }}>
            <path
              d="M246 84C246 84 232 75 232 65.5C232 61 235.6 58 239.6 58C242.4 58 244.8 59.5 246 61.8C247.2 59.5 249.6 58 252.4 58C256.4 58 260 61 260 65.5C260 75 246 84 246 84Z"
              fill="#FB7185"
              stroke="#9F1239"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M238.5 64.5C239.2 62.7 240.8 62 242 62.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {/* Plush Swishing Striped Tail (droops softly when wrong) */}
        <g
          className={isEncourage ? 'cat-tail-droop' : 'cat-tail-swish'}
          style={{ transformOrigin: '204px 176px' }}
        >
          <path
            d="M201 180C234 180 257 165 259 140C260 123 250 112 243 116C237 119 239 128 244 133"
            stroke="#5C3220"
            strokeWidth="17"
            strokeLinecap="round"
          />
          <path
            d="M201 180C234 180 257 165 259 140C260 123 250 112 243 116C237 119 239 128 244 133"
            stroke={`url(#${id('fur-ginger')})`}
            strokeWidth="12"
            strokeLinecap="round"
          />
          {/* Tail tabby stripes & soft cream tip */}
          <path d="M238 168C243 171 247 173 249 175" stroke="#9A3412" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M250 153C255 153 259 155 261 157" stroke="#9A3412" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M251 119C247 114 239 116 240 125" stroke="#FFF7ED" strokeWidth="8.5" strokeLinecap="round" />
        </g>

        {/* Cat Body & Head (gentle breathing bob) */}
        <g className="cat-breathe-bob" style={{ transformOrigin: '160px 175px' }}>
          {/* Cozy Plump Torso */}
          <path
            d="M108 178C108 148 128 135 160 135C192 135 212 148 212 178V199H108V178Z"
            fill={`url(#${id('fur-cream')})`}
          />
          <g clipPath={`url(#${id('body-clip')})`}>
            {/* Ginger cozy shoulder patches */}
            <ellipse cx="110" cy="158" rx="22" ry="26" fill={`url(#${id('fur-ginger-soft')})`} />
            <ellipse cx="212" cy="160" rx="24" ry="28" fill={`url(#${id('fur-ginger-soft')})`} />
            {/* Cream tummy belly patch */}
            <ellipse cx="160" cy="182" rx="34" ry="30" fill="#FFFFFF" fillOpacity="0.92" />
          </g>
          <path
            d="M108 178C108 148 128 135 160 135C192 135 212 148 212 178V199H108V178Z"
            stroke="#5C3220"
            strokeWidth="3.2"
          />

          {/* Head Group (subtle reading nod, gentle droop tilt when wrong) */}
          <g
            className={isEncourage ? 'cat-head-sad-sway' : 'cat-head-nod'}
            style={{ transformOrigin: '160px 132px' }}
          >
            {/* Left Fluffy Ear (droops outward when wrong) */}
            <g
              className={isEncourage ? 'cat-ear-droop-l' : 'cat-ear-twitch'}
              style={{ transformOrigin: '116px 76px' }}
            >
              <path
                d="M104 83C97 56 97 34 107 30C115 27 129 44 136 58Z"
                fill={`url(#${id('fur-ginger')})`}
                stroke="#5C3220"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path
                d="M109 75C105 58 105 43 111 40C116 38 124 49 129 59Z"
                fill={`url(#${id('ear-pink')})`}
              />
              {/* Tiny cream ear fluff tuft */}
              <path d="M111 66C115 62 119 63 122 67" stroke="#FFFDF9" strokeWidth="3.5" strokeLinecap="round" />
            </g>

            {/* Right Fluffy Ear (droops outward when wrong) */}
            <g
              className={isEncourage ? 'cat-ear-droop-r' : undefined}
              style={isEncourage ? { transformOrigin: '204px 76px' } : undefined}
            >
              <path
                d="M216 83C223 56 223 34 213 30C205 27 191 44 184 58Z"
                fill={`url(#${id('fur-ginger')})`}
                stroke="#5C3220"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path
                d="M211 75C215 58 215 43 209 40C204 38 196 49 191 59Z"
                fill={`url(#${id('ear-pink')})`}
              />
              <path d="M209 66C205 62 201 63 198 67" stroke="#FFFDF9" strokeWidth="3.5" strokeLinecap="round" />
            </g>

            {/* Fluffy Head Base */}
            <path
              d="M98 109C98 72 124 53 160 53C196 53 222 72 222 109C222 138 197 156 160 156C123 156 98 138 98 109Z"
              fill={`url(#${id('fur-cream')})`}
            />

            {/* Calico Patches + Forehead Stripes */}
            <g clipPath={`url(#${id('head-clip')})`}>
              <path
                d="M86 50C109 46 130 57 132 78C134 94 111 102 88 92Z"
                fill={`url(#${id('fur-ginger')})`}
                fillOpacity="0.92"
              />
              <path
                d="M232 48C210 47 188 58 190 80C192 92 212 95 234 84Z"
                fill={`url(#${id('fur-ginger')})`}
                fillOpacity="0.9"
              />
              {/* Soft forehead tabby M-stripes */}
              <path d="M150 54C150 63 152 69 152 73" stroke="#C2410C" strokeWidth="4.6" strokeLinecap="round" />
              <path d="M160 52C160 64 160 72 160 76" stroke="#C2410C" strokeWidth="5.2" strokeLinecap="round" />
              <path d="M170 54C170 63 168 69 168 73" stroke="#C2410C" strokeWidth="4.6" strokeLinecap="round" />
              {/* Subtle top head highlight */}
              <ellipse cx="160" cy="60" rx="44" ry="12" fill="#FFFFFF" fillOpacity="0.22" />
            </g>

            {/* Head Contour Outline */}
            <path
              d="M98 109C98 72 124 53 160 53C196 53 222 72 222 109C222 138 197 156 160 156C123 156 98 138 98 109Z"
              stroke="#5C3220"
              strokeWidth="3.2"
            />

            {/* Cute Head Fur Tuft */}
            <path
              d="M154 53C156 46 161 45 162 52C165 47 169 48 167 54"
              fill="#FFFDF9"
              stroke="#5C3220"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Delicate Whiskers */}
            <g stroke="#9A6B52" strokeWidth="2.1" strokeLinecap="round" opacity="0.82">
              <path d="M106 112L86 108" />
              <path d="M105 120L87 122" />
              <path d="M108 127L93 133" />
              <path d="M214 112L234 108" />
              <path d="M215 120L233 122" />
              <path d="M212 127L227 133" />
            </g>

            {/* Warm Rosy Blush Cheeks */}
            <ellipse cx="120" cy="123" rx="11.5" ry="6.2" fill="#FDA4AF" fillOpacity={isCelebrate ? '0.88' : '0.62'} />
            <ellipse cx="200" cy="123" rx="11.5" ry="6.2" fill="#FDA4AF" fillOpacity={isCelebrate ? '0.88' : '0.62'} />

            {/* Expressive Eyes (blink + reading scan, joyful arcs, or worried glistening eyes) */}
            {isCelebrate ? (
              <g stroke="#2C1A12" strokeWidth="4.2" strokeLinecap="round">
                <path d="M123 111C128 99 138 99 143 111" />
                <path d="M177 111C182 99 192 99 197 111" />
              </g>
            ) : isEncourage ? (
              <g>
                {/* Expressive worried tilted eyebrows above glasses */}
                <path d="M117 85L136 78.5" stroke="#7C2D12" strokeWidth="3.6" strokeLinecap="round" />
                <path d="M203 85L184 78.5" stroke="#7C2D12" strokeWidth="3.6" strokeLinecap="round" />
                {/* Big slightly dewy sympathetic eyes */}
                <g className="cat-eye-wobble" style={{ transformOrigin: '160px 109px' }}>
                  <ellipse cx="133" cy="109" rx="10.2" ry="10.4" fill={`url(#${id('eye-iris')})`} />
                  <ellipse cx="187" cy="109" rx="10.2" ry="10.4" fill={`url(#${id('eye-iris')})`} />
                  <circle cx="129.5" cy="104.8" r="4" fill="#FFFFFF" />
                  <circle cx="183.5" cy="104.8" r="4" fill="#FFFFFF" />
                  <circle cx="137" cy="113.8" r="2.2" fill="#BAE6FD" />
                  <circle cx="191" cy="113.8" r="2.2" fill="#BAE6FD" />
                </g>
                {/* Tiny shimmering tear drop peeking below right eye */}
                <path
                  d="M201 114C201 114 206.5 121.5 206.5 125C206.5 128 204 130.2 201 130.2C198 130.2 195.5 128 195.5 125C195.5 121.5 201 114 201 114Z"
                  fill="#7DD3FC"
                  stroke="#0284C7"
                  strokeWidth="1.6"
                  className="cat-tear-drop"
                  style={{ transformOrigin: '201px 122px' }}
                />
              </g>
            ) : (
              <g className="cat-blink" style={{ transformOrigin: '160px 107px' }}>
                <g className={isThinking ? 'cat-eye-think' : 'cat-eye-read'}>
                  <ellipse cx="133" cy="107" rx="9.5" ry="10.8" fill={`url(#${id('eye-iris')})`} />
                  <ellipse cx="187" cy="107" rx="9.5" ry="10.8" fill={`url(#${id('eye-iris')})`} />
                  {/* Big glossy catchlights */}
                  <circle cx="129.6" cy="103" r="3.6" fill="#FFFFFF" />
                  <circle cx="183.6" cy="103" r="3.6" fill="#FFFFFF" />
                  {/* Secondary sparkle dots */}
                  <circle cx="136.5" cy="111.5" r="1.6" fill="#FFFFFF" fillOpacity="0.88" />
                  <circle cx="190.5" cy="111.5" r="1.6" fill="#FFFFFF" fillOpacity="0.88" />
                </g>
              </g>
            )}

            {/* Vintage Round Bronze Scholar Glasses + Animated Lens Glint */}
            <g>
              <circle cx="133" cy="107" r="20" fill="#FFFFFF" fillOpacity="0.16" stroke="#B45309" strokeWidth="3.2" />
              <circle cx="187" cy="107" r="20" fill="#FFFFFF" fillOpacity="0.16" stroke="#B45309" strokeWidth="3.2" />
              <g clipPath={`url(#${id('lens-l')})`}>
                <g className="cat-glasses-glint" style={{ transformOrigin: '133px 107px' }}>
                  <rect x="128" y="80" width="9" height="54" transform="rotate(24 133 107)" fill="#FFFFFF" fillOpacity="0.44" />
                </g>
              </g>
              <g clipPath={`url(#${id('lens-r')})`}>
                <g className="cat-glasses-glint" style={{ transformOrigin: '187px 107px' }}>
                  <rect x="182" y="80" width="9" height="54" transform="rotate(24 187 107)" fill="#FFFFFF" fillOpacity="0.44" />
                </g>
              </g>
              {/* Bridge & arms */}
              <path d="M153 107C156 102.5 164 102.5 167 107" stroke="#B45309" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M113 105L99 102" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M207 105L221 102" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
            </g>

            {/* Cute Heart Nose & Smile */}
            <path
              d="M155.5 119.5C155.5 116.8 164.5 116.8 164.5 119.5C164.5 121.8 161.4 124 160 124C158.6 124 155.5 121.8 155.5 119.5Z"
              fill="#FB7185"
            />
            {isCelebrate ? (
              <g>
                <path
                  d="M148 128.5C151.5 139 168.5 139 172 128.5C166 130.2 154 130.2 148 128.5Z"
                  fill="#9F1239"
                  stroke="#5C3220"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <ellipse cx="160" cy="133.2" rx="6" ry="3.2" fill="#FDA4AF" />
              </g>
            ) : isThinking ? (
              <path
                d="M155 129.5C158 131.8 162.5 131.2 165.5 128.5"
                stroke="#5C3220"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            ) : isEncourage ? (
              <path
                d="M151 132.5C154 127.8 157.8 128 160 130.2C162.2 128 166 127.8 169 132.5"
                stroke="#5C3220"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M150.5 127.5C153 132.2 158 132.2 160 126.5C162 132.2 167 132.2 169.5 127.5"
                stroke="#5C3220"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>

          {/* Sage-Green Scholar Ribbon Bow & Golden Bell */}
          <g transform="translate(160, 152)">
            <path
              d="M0 1L-20 -7C-25 1 -23 11 -16 12L0 5Z"
              fill={`url(#${id('bow-grad')})`}
              stroke="#365314"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M0 1L20 -7C25 1 23 11 16 12L0 5Z"
              fill={`url(#${id('bow-grad')})`}
              stroke="#365314"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M-4 6L-11 17L-3 15Z" fill="#65A30D" stroke="#365314" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M4 6L11 17L3 15Z" fill="#65A30D" stroke="#365314" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="0" cy="6" r="6.8" fill="#FCD34D" stroke="#92400E" strokeWidth="2.1" />
            <circle cx="0" cy="6.6" r="1.7" fill="#92400E" />
            <path d="M-2.2 3.2C-0.8 2.2 0.8 2.2 2.2 3.2" stroke="#FEF9C3" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        </g>

        {/* Cozy Wooden Study Desk */}
        <rect
          x="32"
          y="196"
          width="256"
          height="18"
          rx="9"
          fill={`url(#${id('desk-top')})`}
          stroke="#5C3220"
          strokeWidth="3.2"
        />
        <line x1="48" y1="201" x2="272" y2="201" stroke="#FFFBEB" strokeWidth="2" strokeLinecap="round" opacity="0.65" />

        {/* Left Desk: Cute Cream-and-Mint Ceramic Tea Mug + Rising Steam */}
        <g transform="translate(46, 166)">
          {/* Handle */}
          <path d="M26 11C33 11 33 24 26 24" stroke="#5C3220" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M26 11C32.5 11 32.5 24 26 24" stroke="#DCFCE7" strokeWidth="2.6" strokeLinecap="round" />
          {/* Cup body */}
          <rect x="2" y="6" width="24" height="25" rx="6" fill="#FFFFFF" stroke="#5C3220" strokeWidth="2.6" />
          <rect x="4" y="21" width="20" height="8" rx="3" fill="#BBF7D0" />
          {/* Cute tiny orange heart decal */}
          <path d="M14 19.5C14 19.5 10.5 17 10.5 14.8C10.5 13.7 11.4 13 12.4 13C13.2 13 13.7 13.5 14 14C14.3 13.5 14.8 13 15.6 13C16.6 13 17.5 13.7 17.5 14.8C17.5 17 14 19.5 14 19.5Z" fill="#FB923C" />
          {/* Curling animated steam */}
          <path d="M10 1C8 -4 13 -6 11 -12" stroke="#FB923C" strokeWidth="2.2" strokeLinecap="round" className="cat-steam-1" />
          <path d="M18 1C20 -4 15 -7 18 -13" stroke="#FDBA74" strokeWidth="2.2" strokeLinecap="round" className="cat-steam-2" />
        </g>

        {/* Right Desk: Mini Stack of Colorful Vocabulary Books */}
        <g transform="translate(236, 174)">
          <rect x="2" y="13" width="38" height="10" rx="3.5" fill="#7DD3FC" stroke="#5C3220" strokeWidth="2.3" />
          <line x1="7" y1="18" x2="35" y2="18" stroke="#E0F2FE" strokeWidth="2" strokeLinecap="round" />
          <rect x="6" y="4" width="32" height="10" rx="3.5" fill="#BEF264" stroke="#5C3220" strokeWidth="2.3" />
          <line x1="11" y1="9" x2="33" y2="9" stroke="#F7FEE7" strokeWidth="2" strokeLinecap="round" />
          {/* Little sprouting leaf bookmark */}
          <path d="M22 4C22 -2 26 -6 31 -6C31 -1 27 3 22 4Z" fill="#65A30D" stroke="#365314" strokeWidth="1.6" />
        </g>

        {/* Open Hardcover Study Book (with animated flipping page!) */}
        <g>
          {/* Hardcover base */}
          <path
            d="M92 200L104 174C122 169 144 171 160 179C176 171 198 169 216 174L228 200H92Z"
            fill={`url(#${id('book-cover')})`}
            stroke="#5C3220"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Left cream page */}
          <path
            d="M99 196L108 171C124 166 144 168 160 176V196H99Z"
            fill="#FFFDF7"
            stroke="#5C3220"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Right cream page */}
          <path
            d="M221 196L212 171C196 166 176 168 160 176V196H221Z"
            fill="#FFFDF7"
            stroke="#5C3220"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Delicate printed lines */}
          <g stroke="#FDBA74" strokeWidth="2.3" strokeLinecap="round">
            <line x1="115" y1="177" x2="148" y2="177" />
            <line x1="113" y1="183" x2="146" y2="183" />
            <line x1="112" y1="189" x2="138" y2="189" />
            <line x1="172" y1="177" x2="205" y2="177" />
            <line x1="174" y1="183" x2="206" y2="183" />
            <line x1="176" y1="189" x2="198" y2="189" />
          </g>
          {/* Animated flipping page */}
          <path
            d="M160 176C174 165 190 164 202 169L202 193H160Z"
            fill="#FFF7ED"
            stroke="#D97706"
            strokeWidth="1.6"
            strokeLinejoin="round"
            className="cat-page-flip"
            style={{ transformOrigin: '160px 186px' }}
          />
          {/* Center spine & red ribbon bookmark */}
          <line x1="160" y1="176" x2="160" y2="200" stroke="#5C3220" strokeWidth="2.4" />
          <path d="M160 196L156 213L160 209L164 213Z" fill="#F97316" stroke="#9A3412" strokeWidth="1.5" strokeLinejoin="round" />
        </g>

        {/* Left Paw Resting on Desk */}
        <g>
          <ellipse cx="116" cy="196" rx="13" ry="8" fill="#FFFDF9" stroke="#5C3220" strokeWidth="2.6" />
          <path d="M111 196V201M121 196V201" stroke="#E5C0A6" strokeWidth="1.8" strokeLinecap="round" />
        </g>

        {/* Right Paw + Animated Writing Pencil (pauses softly when wrong) */}
        <g
          className={isThinking ? 'cat-pencil-think' : isEncourage ? 'cat-pencil-rest' : 'cat-pencil-write'}
          style={{ transformOrigin: '204px 194px' }}
        >
          {/* Wooden pencil */}
          <g transform="rotate(24 198 184)">
            <rect x="193" y="156" width="9" height="32" rx="2" fill="#F97316" stroke="#5C3220" strokeWidth="2.1" />
            <rect x="193" y="153" width="9" height="7" rx="2" fill="#FDA4AF" stroke="#5C3220" strokeWidth="2.1" />
            <rect x="193" y="159" width="9" height="3" fill="#E5E7EB" stroke="#5C3220" strokeWidth="1.4" />
            <polygon points="193,188 202,188 197.5,198" fill="#FDE6C4" stroke="#5C3220" strokeWidth="2" strokeLinejoin="round" />
            <polygon points="196,195 199,195 197.5,198.5" fill="#2C1A12" />
          </g>
          {/* Cute paw holding pencil */}
          <ellipse cx="204" cy="196" rx="13" ry="8" fill="#FFFDF9" stroke="#5C3220" strokeWidth="2.6" />
          <path d="M199 196V201M209 196V201" stroke="#E5C0A6" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </svg>
    </div>
  );
}
