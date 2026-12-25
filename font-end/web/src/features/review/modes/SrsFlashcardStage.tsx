import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { CefrLevelBadge, PartOfSpeechBadge } from '@/components/common/VocabBadges';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { playSfx } from '@/services/audio/soundEffects';
import type { DueReviewItem } from '@/types/models';

export interface SrsFlashcardStageProps {
  item: DueReviewItem;
  onRate: (rating: 1 | 2 | 3 | 4) => void;
}

const RATINGS: Array<{ key: 1 | 2 | 3 | 4; label: string; hint: string; style: string }> = [
  {
    key: 1,
    label: '1. Quên',
    hint: 'Về Hộp 1',
    style:
      'border-[#FF4B4B]/60 border-b-[#DC2626] bg-rose-50 text-[#DC2626] hover:bg-rose-100',
  },
  {
    key: 2,
    label: '2. Khó',
    hint: 'Giữ hộp',
    style:
      'border-[#FF9600]/70 border-b-[#E07A00] bg-amber-50 text-[#C2410C] hover:bg-amber-100',
  },
  {
    key: 3,
    label: '3. Nhớ tốt',
    hint: 'Lên hộp',
    style:
      'border-[#1CB0F6]/70 border-b-[#1899D6] bg-[#DDF4FF]/70 text-[#1899D6] hover:bg-[#DDF4FF]',
  },
  {
    key: 4,
    label: '4. Rất dễ',
    hint: 'Lên nhanh',
    style:
      'border-[#58CC02]/70 border-b-[#46A302] bg-[#F2FFE5] text-[#46A302] hover:bg-emerald-100',
  },
];

export function SrsFlashcardStage({ item, onRate }: SrsFlashcardStageProps) {
  const [flipped, setFlipped] = useState(false);

  function toggleFlip() {
    playSfx('flip');
    setFlipped((prev) => !prev);
  }

  function handleRate(rating: 1 | 2 | 3 | 4) {
    playSfx(rating >= 3 ? 'correct' : rating === 1 ? 'retry' : 'click');
    onRate(rating);
    setFlipped(false);
  }

  useKeyboardShortcuts({
    onSpace: toggleFlip,
    onDigit: (digit) => {
      if (flipped) {
        handleRate(digit);
      }
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-500">
        <span className="rounded-xl bg-[#FFF4E0] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#D97706]">
          Thẻ ghi nhớ • Hộp {item.leitnerBox}
        </span>
        <span>Phím Space để lật thẻ • Phím 1–4 để đánh giá</span>
      </div>

      <div className="rounded-3xl border-2 border-[#E5E5E5] bg-slate-50/60 p-6 text-center sm:p-8">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <CefrLevelBadge level={item.cefrLevel} variant="icon" size="md" />
          <PartOfSpeechBadge pos={item.partOfSpeech} variant="icon" size="md" />
        </div>
        <h3 className="mt-4 font-heading text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          {item.word}
        </h3>
        <p className="mt-2 font-mono text-base font-medium text-slate-500 sm:text-lg">
          {item.phonetic}
        </p>

        <AudioPlayerControls
          word={item.word}
          audioUrl={item.audioUrl}
          align="center"
          className="mt-5"
        />

        {flipped ? (
          <div className="duo-scene-pop mt-7 rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-6 text-left">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
              Nghĩa tiếng Việt
            </p>
            <p className="mt-1 font-heading text-2xl font-extrabold text-slate-900">
              {item.vietnameseMeaning}
            </p>
            <p className="mt-3 text-base font-semibold text-slate-800">{item.exampleEn}</p>
            <p className="mt-1 text-sm font-medium text-slate-600">{item.exampleVi}</p>
          </div>
        ) : (
          <div className="mt-7">
            <button
              type="button"
              data-no-click-sfx
              onClick={toggleFlip}
              className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold"
            >
              <RotateCcw className="h-5 w-5" />
              <span>Lật thẻ xem nghĩa</span>
            </button>
          </div>
        )}
      </div>

      {flipped && (
        <div className="duo-scene-pop grid grid-cols-2 gap-3 sm:grid-cols-4">
          {RATINGS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => handleRate(r.key)}
              className={`cursor-pointer rounded-2xl border-2 border-b-4 px-4 py-3.5 text-center transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2 ${r.style}`}
            >
              <strong className="block text-base font-extrabold">{r.label}</strong>
              <span className="mt-0.5 block text-xs font-bold opacity-85">{r.hint}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
