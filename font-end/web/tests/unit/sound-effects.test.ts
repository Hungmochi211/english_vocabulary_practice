import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isSfxEnabled, playSfx, setSfxEnabled } from '@/services/audio/soundEffects';

describe('soundEffects (Web Audio API marimba)', () => {
  const startedFreqs: number[] = [];
  let state: AudioContextState = 'running';

  beforeEach(() => {
    startedFreqs.length = 0;
    state = 'running';
    window.localStorage.clear();

    class FakeAudioContext {
      get state() {
        return state;
      }
      currentTime = 0;
      destination = {};
      resume = () => {
        state = 'running';
        return Promise.resolve();
      };
      createBiquadFilter() {
        return {
          type: 'lowpass',
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: {
            setValueAtTime: (freq: number) => {
              startedFreqs.push(freq);
            },
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('plays layered warm chimes for correct and muted woodblock for wrong', () => {
    playSfx('correct');
    expect(startedFreqs).toContain(523.25);
    expect(startedFreqs).toContain(1046.5);

    startedFreqs.length = 0;
    playSfx('wrong');
    expect(startedFreqs).toContain(311.13);
    expect(startedFreqs).toContain(246.94);
  });

  it('respects mute toggle persisted in localStorage', () => {
    expect(isSfxEnabled()).toBe(true);
    setSfxEnabled(false);
    expect(isSfxEnabled()).toBe(false);

    playSfx('correct');
    expect(startedFreqs).toEqual([]);

    setSfxEnabled(true);
    playSfx('notify');
    expect(startedFreqs).toContain(698.46);
    expect(startedFreqs).toContain(1046.5);
  });
});
