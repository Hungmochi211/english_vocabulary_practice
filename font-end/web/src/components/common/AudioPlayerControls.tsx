import { useEffect, useState } from 'react';
import { DuoSpeakerIcon } from '@/components/common/DuoIcons';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';

const ACCENT_STORAGE_KEY = 'lexitag:v1:accent';
const ACCENT_EVENT = 'lexitag:accent-changed';

function readStoredAccent(): AccentCode {
  try {
    const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    if (saved === 'en-US' || saved === 'en-GB') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en-US';
}

function writeStoredAccent(accent: AccentCode): void {
  try {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACCENT_EVENT, { detail: accent }));
  }
}

export interface AudioPlayerControlsProps {
  word: string;
  audioUrl?: string | null;
  align?: 'left' | 'center';
  prominent?: boolean;
  className?: string;
}

export function AudioPlayerControls({
  word,
  audioUrl,
  align = 'left',
  prominent = false,
  className = '',
}: AudioPlayerControlsProps) {
  const { play, isPlaying } = useVocabularyAudio();
  const [accent, setAccent] = useState<AccentCode>(() => readStoredAccent());
  const [activeRate, setActiveRate] = useState<1 | 0.7 | null>(null);

  useEffect(() => {
    const sync = () => setAccent(readStoredAccent());
    window.addEventListener(ACCENT_EVENT, sync);
    return () => window.removeEventListener(ACCENT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!isPlaying) {
      setActiveRate(null);
    }
  }, [isPlaying]);

  function selectAccent(next: AccentCode) {
    setAccent(next);
    writeStoredAccent(next);
  }

  function handlePlay(rate: 1 | 0.7) {
    setActiveRate(rate);
    void play({ word, audioUrl, rate, accent });
  }

  const alignClass = align === 'center' ? 'justify-center' : 'justify-start';
  const primaryBtnClass = prominent
    ? 'duo-btn-blue text-white'
    : 'border-2 border-sky-200 border-b-4 bg-sky-50 text-[#0284C7] hover:bg-sky-100 active:translate-y-0.5 active:border-b-2';

  return (
    <div className={`flex flex-wrap items-center gap-2.5 ${alignClass} ${className}`.trim()}>
      {/* Sliding Pill Toggle Switch for US / UK */}
      <div
        role="group"
        aria-label="Chọn giọng đọc"
        className="relative inline-grid grid-cols-2 rounded-xl border-2 border-slate-200 bg-slate-100 p-0.5"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-lg bg-slate-900 shadow-xs transition-transform duration-200 ease-out ${
            accent === 'en-GB' ? 'translate-x-full' : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          onClick={() => selectAccent('en-US')}
          aria-pressed={accent === 'en-US'}
          title="Giọng Mỹ (US)"
          className={`relative z-10 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors duration-200 ${
            accent === 'en-US' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          US
        </button>
        <button
          type="button"
          onClick={() => selectAccent('en-GB')}
          aria-pressed={accent === 'en-GB'}
          title="Giọng Anh (UK)"
          className={`relative z-10 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors duration-200 ${
            accent === 'en-GB' ? 'text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          UK
        </button>
      </div>

      <button
        type="button"
        onClick={() => handlePlay(1)}
        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold transition ${primaryBtnClass}`}
      >
        <DuoSpeakerIcon
          size={18}
          className={isPlaying && activeRate === 1 ? 'animate-pulse scale-110' : ''}
        />
        <span>Nghe chuẩn 1.0×</span>
      </button>

      <button
        type="button"
        onClick={() => handlePlay(0.7)}
        className="duo-btn-ghost inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold"
      >
        <DuoSpeakerIcon
          size={17}
          className={`text-slate-500 ${isPlaying && activeRate === 0.7 ? 'animate-pulse scale-110 text-[#1CB0F6]' : ''}`}
        />
        <span>Nghe chậm 0.7×</span>
      </button>
    </div>
  );
}
