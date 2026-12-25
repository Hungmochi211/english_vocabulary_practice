import { beforeEach, describe, expect, it } from 'vitest';
import {
  getSfxVolume,
  isSfxEnabled,
  setSfxEnabled,
  setSfxVolume,
} from '../../src/services/audio/soundEffects';

describe('soundEffects defaults', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to enabled and full volume (1) when localStorage is empty', () => {
    expect(isSfxEnabled()).toBe(true);
    expect(getSfxVolume()).toBe(1);
  });

  it('persists explicit enable/disable and volume changes', () => {
    setSfxEnabled(false);
    expect(isSfxEnabled()).toBe(false);

    setSfxVolume(0.6);
    expect(getSfxVolume()).toBe(0.6);

    setSfxVolume(0);
    expect(getSfxVolume()).toBe(0);
  });
});
