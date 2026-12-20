import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';

describe('useVocabularyAudio (UK remote voice overlap fix)', () => {
  const spoken: Array<{ lang: string; voiceName: string; rate: number; instance: FakeUtterance }> = [];
  const cancelMock = vi.fn();

  class FakeUtterance {
    text: string;
    lang = '';
    voice: SpeechSynthesisVoice | null = null;
    rate = 1;
    onstart: (() => void) | null = null;
    onend: (() => void) | null = null;
    onerror: ((ev: { error?: string }) => void) | null = null;
    constructor(text: string) {
      this.text = text;
    }
  }

  const ukRemote = {
    lang: 'en-GB',
    name: 'Google UK English Female',
    localService: false,
  } as SpeechSynthesisVoice;

  const usLocal = {
    lang: 'en-US',
    name: 'Microsoft David Desktop',
    localService: true,
  } as SpeechSynthesisVoice;

  beforeEach(() => {
    vi.useFakeTimers();
    spoken.length = 0;
    cancelMock.mockClear();

    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [ukRemote, usLocal],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      cancel: cancelMock,
      resume: vi.fn(),
      speak: (u: FakeUtterance) => {
        spoken.push({ lang: u.lang, voiceName: u.voice?.name ?? '', rate: u.rate, instance: u });
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('waits past 700ms for remote UK voice without firing overlapping US fallback', () => {
    const { result } = renderHook(() => useVocabularyAudio());

    act(() => {
      void result.current.play({ word: 'hello', accent: 'en-GB', rate: 0.7 });
    });

    expect(spoken).toHaveLength(1);
    expect(spoken[0].lang).toBe('en-GB');
    expect(spoken[0].rate).toBe(0.5);

    // At 1200ms (previously triggered fallback at 700ms!), still only 1 utterance
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(spoken).toHaveLength(1);

    // Remote UK voice starts cleanly
    act(() => {
      spoken[0].instance.onstart?.();
      vi.advanceTimersByTime(2500);
    });
    expect(spoken).toHaveLength(1);
  });

  it('does NOT trigger fallback voice on canceled/interrupted error', () => {
    const { result } = renderHook(() => useVocabularyAudio());

    act(() => {
      void result.current.play({ word: 'morning', accent: 'en-GB', rate: 1 });
    });
    expect(spoken).toHaveLength(1);

    act(() => {
      spoken[0].instance.onerror?.({ error: 'canceled' });
    });
    expect(spoken).toHaveLength(1);
  });
});
