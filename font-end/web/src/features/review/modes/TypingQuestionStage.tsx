import { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import type { QuizQuestion } from '@/types/models';

export interface TypingQuestionStageProps {
  question: QuizQuestion;
  value: string;
  onChange: (value: string) => void;
  onEnterNext?: () => void;
}

export function TypingQuestionStage({
  question,
  value,
  onChange,
  onEnterNext,
}: TypingQuestionStageProps) {
  const [showPhoneticHint, setShowPhoneticHint] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-500">
        <span className="rounded-xl bg-[#F2FFE5] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#46A302]">
          Gõ từ tiếng Anh
        </span>
        {question.prompt.partOfSpeech && (
          <span className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-1 text-xs font-extrabold text-slate-600">
            Loại từ: {question.prompt.partOfSpeech}
          </span>
        )}
      </div>

      <div className="rounded-3xl border-2 border-amber-200/80 bg-amber-50/50 p-6">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
          Nghĩa tiếng Việt
        </p>
        <p className="mt-1.5 font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
          {question.prompt.vietnameseMeaning || 'Điền từ còn thiếu vào chỗ trống'}
        </p>

        {question.prompt.clozeExampleEn && (
          <p className="mt-4 rounded-2xl border-2 border-[#E5E5E5] bg-white p-4 text-base font-semibold text-slate-800 sm:text-lg">
            {question.prompt.clozeExampleEn}
          </p>
        )}

        {question.prompt.phonetic && (
          <div className="mt-4">
            {showPhoneticHint ? (
              <p className="duo-scene-pop inline-block rounded-xl bg-white px-3.5 py-1.5 font-mono text-sm font-bold text-[#1899D6]">
                Gợi ý phiên âm: {question.prompt.phonetic}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setShowPhoneticHint(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-amber-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#D97706] transition hover:bg-amber-50"
              >
                <Lightbulb className="h-4 w-4 text-[#FF9600]" />
                <span>Xem gợi ý phiên âm</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <label
          htmlFor="review-typing-input"
          className="mb-2 block text-sm font-extrabold text-slate-700"
        >
          Nhập từ tiếng Anh
        </label>
        <input
          id="review-typing-input"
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
          placeholder="Nhập chính xác từ tiếng Anh..."
          className="w-full rounded-2xl border-2 border-slate-300 bg-slate-50/50 px-5 py-4 text-lg font-bold text-slate-900 outline-none transition focus:border-[#1CB0F6] focus:bg-white focus:ring-4 focus:ring-sky-100 sm:text-xl"
        />
      </div>
    </div>
  );
}
