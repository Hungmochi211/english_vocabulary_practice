const SFX_STORAGE_KEY = 'lexitag_sfx_enabled_v1';

export type SoundEffectKind = 'correct' | 'near' | 'wrong' | 'complete' | 'notify';

let sharedCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctor();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function bindGestureUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

bindGestureUnlock();

export function isSfxEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(SFX_STORAGE_KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export function setSfxEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Plays a warm, marimba/bell-like note (fundamental + soft harmonic through a low-pass filter)
 * so sounds feel polished and pleasant rather than harsh retro beeps.
 */
function playMarimbaNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  volume: number,
  filterCutoff = 2200,
  harmonicRatio = 2,
  harmonicLevel = 0.22,
): void {
  const now = ctx.currentTime + startOffset;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterCutoff, now);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  filter.connect(env);
  env.connect(ctx.destination);

  // Fundamental warm sine
  const osc1 = ctx.createOscillator();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, now);
  osc1.connect(filter);
  osc1.start(now);
  osc1.stop(now + duration + 0.03);

  // Soft harmonic overtone for bright marimba sparkle (decays faster)
  if (harmonicLevel > 0) {
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(harmonicLevel, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * harmonicRatio, now);
    osc2.connect(overtoneGain);
    overtoneGain.connect(filter);
    osc2.start(now);
    osc2.stop(now + duration * 0.6 + 0.02);
  }
}

function scheduleSfx(ctx: AudioContext, kind: SoundEffectKind): void {
  switch (kind) {
    case 'correct':
      // Duolingo-inspired warm rising marimba duo (C5+E5 -> G5+C6)
      playMarimbaNote(ctx, 523.25, 0, 0.19, 0.19, 2600, 2, 0.25);
      playMarimbaNote(ctx, 659.25, 0.02, 0.19, 0.12, 2600, 2, 0.16);
      playMarimbaNote(ctx, 783.99, 0.09, 0.3, 0.2, 3000, 2, 0.22);
      playMarimbaNote(ctx, 1046.5, 0.11, 0.34, 0.13, 3200, 2, 0.12);
      break;
    case 'near':
      // Gentle encouraging chime (E5 -> G5)
      playMarimbaNote(ctx, 659.25, 0, 0.18, 0.15, 2100, 2, 0.18);
      playMarimbaNote(ctx, 783.99, 0.08, 0.22, 0.12, 2100, 2, 0.12);
      break;
    case 'wrong':
      // Warm muted woodblock double-tap (Eb4 -> B3), never harsh
      playMarimbaNote(ctx, 311.13, 0, 0.16, 0.2, 680, 1.5, 0.18);
      playMarimbaNote(ctx, 246.94, 0.1, 0.24, 0.22, 620, 1.5, 0.15);
      break;
    case 'complete':
      // Joyful warm celebration arpeggio (C5 -> E5 -> G5 -> C6)
      playMarimbaNote(ctx, 523.25, 0, 0.22, 0.17, 2600, 2, 0.22);
      playMarimbaNote(ctx, 659.25, 0.09, 0.22, 0.17, 2800, 2, 0.2);
      playMarimbaNote(ctx, 783.99, 0.18, 0.25, 0.19, 3000, 2, 0.22);
      playMarimbaNote(ctx, 1046.5, 0.27, 0.44, 0.22, 3400, 2, 0.24);
      playMarimbaNote(ctx, 1318.5, 0.29, 0.42, 0.1, 3400, 2, 0.1);
      break;
    case 'notify':
      // Soft glassy bubble pop (F5 -> C6)
      playMarimbaNote(ctx, 698.46, 0, 0.1, 0.11, 2400, 2, 0.14);
      playMarimbaNote(ctx, 1046.5, 0.055, 0.18, 0.13, 2800, 2, 0.12);
      break;
  }
}

/**
 * Plays a warm, Duolingo-inspired Web Audio API sound effect (0 KB external files).
 * Silently no-ops in test/SSR environments or when muted by the user.
 */
export function playSfx(kind: SoundEffectKind): void {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          scheduleSfx(ctx, kind);
        })
        .catch(() => {});
      return;
    }
    scheduleSfx(ctx, kind);
  } catch {
    // Ignore autoplay or Web Audio errors
  }
}
