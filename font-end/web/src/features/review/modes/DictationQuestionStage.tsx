import { useState } from 'react';
import { Eye } from 'lucide-react';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import type { QuizQuestion } from '@/types/models';

export interface DictationQuestionStageProps {
  question: QuizQuestion;
  spokenFallbackText: string;
  value: string;
  onChange: (value: string) => void;
  onEnterNext?: () => void;
}

export function DictationQuestionStage({
  question,
  spokenFallbackText,
  value,
  onChange,
  onEnterNext,
}: DictationQuestionStageProps) {
  const [revealMeaning, setRevealMeaning] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-500">
        <span className="rounded-xl bg-purple-100 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#9333EA]">
          Nghe chép chính tả
        </span>
        {question.prompt.phonetic && (
          <span className="font-mono text-sm font-bold text-slate-500">
            {question.prompt.phonetic}
          </span>
        )}
      </div>

      <div className="rounded-3xl border-2 border-[#84D8FF] bg-[#DDF4FF]/45 p-6 text-center sm:p-8">
        <p className="text-base font-extrabold text-slate-800">
          Nhấn nghe phát âm và gõ lại chính xác từ bạn nghe được
        </p>

        <AudioPlayerControls
          word={spokenFallbackText}
          audioUrl={question.prompt.audioUrl}
          align="center"
          prominent
          className="mt-5"
        />

        {question.prompt.vietnameseMeaning && (
          <div className="mt-5">
            {revealMeaning ? (
              <p className="duo-scene-pop inline-block rounded-xl border-2 border-amber-200 bg-white px-4 py-2 text-base font-extrabold text-slate-900">
                Nghĩa gợi ý: {question.prompt.vietnameseMeaning}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setRevealMeaning(true)}
                className="duo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
              >
                <Eye className="h-4 w-4 text-[#1CB0F6]" />
                <span>Hiện gợi ý nghĩa tiếng Việt</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <label
          htmlFor="review-dictation-input"
          className="mb-2 block text-sm font-extrabold text-slate-700"
        >
          Nhập từ tiếng Anh
        </label>
        <input
          id="review-dictation-input"
          type="text"
          autoComplete="off"
          maxLength={100}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onEnterNext) {
              e.preventDefault();
              onEnterNext();
            }
          }}
          placeholder="Gõ từ bạn vừa nghe..."
          className="w-full rounded-2xl border-2 border-slate-300 bg-slate-50/50 px-5 py-4 text-lg font-bold text-slate-900 outline-none transition focus:border-[#1CB0F6] focus:bg-white focus:ring-4 focus:ring-sky-100 sm:text-xl"
        />
      </div>
    </div>
  );
}
