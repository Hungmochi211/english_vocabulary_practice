import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import type { QuizQuestion } from '@/types/models';

export interface QuizQuestionStageProps {
  question: QuizQuestion;
  selectedAnswer: string;
  onSelect: (answer: string) => void;
  onEnterNext?: () => void;
}

export function QuizQuestionStage({
  question,
  selectedAnswer,
  onSelect,
  onEnterNext,
}: QuizQuestionStageProps) {
  const options = question.prompt.options ?? [];

  useKeyboardShortcuts({
    onDigit: (digit) => {
      const idx = digit - 1;
      if (options[idx]) {
        onSelect(options[idx]);
      }
    },
    onEnter: () => {
      if (selectedAnswer && onEnterNext) {
        onEnterNext();
      }
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-slate-500">
        <span className="rounded-xl bg-[#DDF4FF] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#1899D6]">
          Trắc nghiệm 4 đáp án
        </span>
        <span>Phím 1–4 để chọn nhanh • Enter để tiếp tục</span>
      </div>

      <div className="rounded-3xl border-2 border-[#E5E5E5] bg-slate-50/70 p-6 text-center sm:p-8">
        {question.prompt.word ? (
          <>
            <h3 className="font-heading text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              {question.prompt.word}
            </h3>
            {question.prompt.phonetic && (
              <p className="mt-2 font-mono text-base font-medium text-slate-500 sm:text-lg">
                {question.prompt.phonetic}
              </p>
            )}
            <AudioPlayerControls
              word={question.prompt.word ?? ''}
              audioUrl={question.prompt.audioUrl}
              align="center"
              className="mt-5"
            />
          </>
        ) : (
          <p className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {question.prompt.vietnameseMeaning}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const active = selectedAnswer === opt;
          return (
            <button
              key={opt}
              type="button"
              data-allow-enter-shortcut="true"
              onClick={() => onSelect(opt)}
              aria-pressed={active}
              className={`group flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-b-4 px-5 py-4 text-left text-base font-extrabold transition-all duration-150 active:translate-y-0.5 active:border-b-2 sm:text-lg ${
                active
                  ? 'border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]'
                  : 'border-[#E5E5E5] bg-white text-slate-800 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 font-mono text-sm font-extrabold ${
                  active
                    ? 'border-[#1CB0F6] bg-[#1CB0F6] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1">{opt}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
