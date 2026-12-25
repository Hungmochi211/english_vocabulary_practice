const SFX_STORAGE_KEY = 'lexitag_sfx_enabled_v1';
const SFX_VOLUME_KEY = 'lexitag_sfx_volume_v1';

export type SoundEffectKind =
  | 'click'
  | 'flip'
  | 'xp'
  | 'mimi'
  | 'reply'
  | 'level'
  | 'correct'
  | 'near'
  | 'wrong'
  | 'retry'
  | 'combo'
  | 'complete'
  | 'finish'
  | 'notify';

interface SoundSpec {
  src: string;
  /** Calibrated Web Audio GainNode multiplier (source files peak at -8dB..-16dB). */
  gain: number;
}

const SOUND_MAP: Record<SoundEffectKind, SoundSpec> = {
  click: { src: '/sounds/click.mp3', gain: 1.6 },
  flip: { src: '/sounds/flip.mp3', gain: 1.85 },
  xp: { src: '/sounds/xp.mp3', gain: 2.4 },
  mimi: { src: '/sounds/mimi.mp3', gain: 2.5 },
  reply: { src: '/sounds/reply.mp3', gain: 3.2 },
  notify: { src: '/sounds/reply.mp3', gain: 2.9 },
  level: { src: '/sounds/level.mp3', gain: 2.2 },
  correct: { src: '/sounds/correct.mp3', gain: 1.85 },
  near: { src: '/sounds/correct.mp3', gain: 1.35 },
  wrong: { src: '/sounds/retry.mp3', gain: 2.4 },
  retry: { src: '/sounds/retry.mp3', gain: 2.4 },
  combo: { src: '/sounds/combo.mp3', gain: 1.85 },
  complete: { src: '/sounds/finish.mp3', gain: 1.9 },
  finish: { src: '/sounds/finish.mp3', gain: 1.9 },
};

let sharedCtx: AudioContext | null = null;
const rawBytesCache = new Map<string, ArrayBuffer>();
const decodedBuffers = new Map<string, AudioBuffer>();
const inflightDecodes = new Map<string, Promise<AudioBuffer | null>>();
const htmlAudioPool = new Map<string, HTMLAudioElement>();
let listenersBound = false;
let prefetched = false;
let lastClickMs = 0;

function isTestEnv(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.toLowerCase().includes('jsdom')
  );
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || isTestEnv()) return null;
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

function getHtmlAudio(src: string): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || isTestEnv()) return null;
  let el = htmlAudioPool.get(src);
  if (!el) {
    el = new Audio(src);
    el.preload = 'auto';
    htmlAudioPool.set(src, el);
  }
  return el;
}

async function fetchRawBytes(src: string): Promise<ArrayBuffer | null> {
  const existing = rawBytesCache.get(src);
  if (existing) return existing;
  if (typeof fetch !== 'function' || isTestEnv()) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    rawBytesCache.set(src, buf);
    return buf;
  } catch {
    return null;
  }
}

async function decodeBuffer(src: string): Promise<AudioBuffer | null> {
  const cached = decodedBuffers.get(src);
  if (cached) return cached;

  const pending = inflightDecodes.get(src);
  if (pending) return pending;

  const ctx = getAudioContext();
  if (!ctx) return null;

  const promise = (async () => {
    try {
      const raw = await fetchRawBytes(src);
      if (!raw) return null;
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      decodedBuffers.set(src, decoded);
      return decoded;
    } catch (err) {
      console.warn('[LexiTag SFX] decodeAudioData failed for', src, err);
      return null;
    } finally {
      inflightDecodes.delete(src);
    }
  })();

  inflightDecodes.set(src, promise);
  return promise;
}

function prefetchAllSounds(): void {
  if (prefetched || typeof window === 'undefined' || isTestEnv()) return;
  prefetched = true;
  const uniqueSrcs = new Set(Object.values(SOUND_MAP).map((s) => s.src));
  for (const src of uniqueSrcs) {
    getHtmlAudio(src);
    void fetchRawBytes(src).then(() => {
      if (sharedCtx) {
        void decodeBuffer(src);
      }
    });
  }
}

function decodeAllOnUnlock(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const uniqueSrcs = new Set(Object.values(SOUND_MAP).map((s) => s.src));
  for (const src of uniqueSrcs) {
    if (!decodedBuffers.has(src)) {
      void decodeBuffer(src);
    }
  }
}

function playBuffer(ctx: AudioContext, buffer: AudioBuffer, gainValue: number): void {
  const srcNode = ctx.createBufferSource();
  srcNode.buffer = buffer;

  const gainNode = ctx.createGain();
  gainNode.gain.setValueAtTime(gainValue, ctx.currentTime);

  srcNode.connect(gainNode);
  gainNode.connect(ctx.destination);
  srcNode.start(0);
}

function playViaHtmlAudio(src: string, master: number): void {
  const tpl = getHtmlAudio(src);
  if (!tpl) return;
  try {
    const node = tpl.paused ? tpl : (tpl.cloneNode(true) as HTMLAudioElement);
    node.currentTime = 0;
    node.volume = Math.min(1, Math.max(0, master));
    const p = node.play();
    if (p && typeof p.catch === 'function') {
      void p.catch((err) => {
        console.warn('[LexiTag SFX] HTMLAudio play blocked:', src, err);
      });
    }
  } catch {
    // Ignore restricted/test errors
  }
}

function shouldPlayGlobalClick(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const btn = target.closest('button, [role="tab"], a[href]');
  if (!btn) return false;
  if (btn.hasAttribute('disabled') || btn.getAttribute('aria-disabled') === 'true') return false;
  if (btn.closest('[data-no-click-sfx]')) return false;

  const label = (
    btn.getAttribute('aria-label') ||
    btn.getAttribute('title') ||
    btn.textContent ||
    ''
  ).toLowerCase();
  if (
    label.includes('nghe phát âm') ||
    label.includes('nghe 1×') ||
    label.includes('chậm 0,7×') ||
    label.includes('phát âm')
  ) {
    return false;
  }

  return true;
}

function bindListeners(): void {
  if (listenersBound || typeof window === 'undefined' || isTestEnv()) return;
  listenersBound = true;

  // Start downloading raw MP3 bytes immediately (no user gesture needed for fetch)
  if (isSfxEnabled()) {
    prefetchAllSounds();
  }

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (isSfxEnabled()) {
      prefetchAllSounds();
      decodeAllOnUnlock();
    }
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });

  window.addEventListener(
    'click',
    (ev) => {
      if (!isSfxEnabled()) return;
      if (!shouldPlayGlobalClick(ev.target)) return;
      const now = Date.now();
      if (now - lastClickMs < 90) return;
      lastClickMs = now;
      playSfx('click');
    },
    { capture: true, passive: true },
  );
}

bindListeners();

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
  if (enabled) {
    prefetchAllSounds();
    decodeAllOnUnlock();
  }
}

export function getSfxVolume(): number {
  if (typeof window === 'undefined') return 1;
  try {
    const rawStr = window.localStorage.getItem(SFX_VOLUME_KEY);
    if (rawStr === null || rawStr.trim() === '') return 1;
    const raw = Number(rawStr);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) {
      return raw;
    }
    return 1;
  } catch {
    return 1;
  }
}

export function setSfxVolume(volume: number): void {
  if (typeof window === 'undefined') return;
  const clamped = Math.min(1, Math.max(0, volume));
  try {
    window.localStorage.setItem(SFX_VOLUME_KEY, String(clamped));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Plays a LexiTag MP3 sound effect.
 * - If the AudioBuffer is already decoded in RAM: plays synchronously via Web Audio GainNode (boosted).
 * - Otherwise: plays synchronously via preloaded HTMLAudioElement right inside the gesture,
 *   while decoding into AudioBuffer in the background for subsequent zero-latency plays.
 */
export function playSfx(kind: SoundEffectKind): void {
  if (!isSfxEnabled()) return;
  if (typeof window === 'undefined' || isTestEnv()) return;

  const spec = SOUND_MAP[kind];
  if (!spec) return;

  const master = getSfxVolume();
  if (master <= 0) return;

  const ctx = getAudioContext();
  const cached = decodedBuffers.get(spec.src);

  if (ctx && cached) {
    const targetGain = spec.gain * master;
    try {
      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => playBuffer(ctx, cached, targetGain))
          .catch(() => playViaHtmlAudio(spec.src, master));
        return;
      }
      playBuffer(ctx, cached, targetGain);
      return;
    } catch {
      playViaHtmlAudio(spec.src, master);
      return;
    }
  }

  // First-hit fallback: play synchronously via HTMLAudio so user gesture is never lost,
  // and kick off Web Audio decode in parallel for boosted playback on next hits.
  playViaHtmlAudio(spec.src, master);
  if (ctx) {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    void decodeBuffer(spec.src);
  }
}

/**
 * Schedules a short sequence of sound effects (e.g. finish -> xp).
 */
export function playSfxSequence(
  steps: Array<{ kind: SoundEffectKind; delayMs?: number }>,
): void {
  if (!isSfxEnabled() || typeof window === 'undefined' || isTestEnv()) return;
  for (const step of steps) {
    const delay = step.delayMs ?? 0;
    if (delay <= 0) {
      playSfx(step.kind);
    } else {
      window.setTimeout(() => playSfx(step.kind), delay);
    }
  }
}
