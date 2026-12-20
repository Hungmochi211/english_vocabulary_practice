import { useEffect, useRef } from 'react';
import { ArrowRight, Bookmark, BookmarkCheck, Check, MicOff, X } from 'lucide-react';
import { playSfx } from '@/services/audio/soundEffects';

export type PracticeDockState = 'idle' | 'correct' | 'near' | 'wrong';

export interface PracticeActionDockProps {
  /** Visual state of the dock card and feedback icon. */
  state: PracticeDockState;
  /** Offset left on desktop (`lg:left-64`) when rendered inside AppShell with sidebar. */
  insideAppShell?: boolean;
  /** Main feedback title (shown in checked states, or optional idle hint). */
  title?: string;
  /** Secondary subtitle/explanation text. */
  subtitle?: string;
  /** Whether the current question has been checked/graded. */
  isChecked: boolean;
  /** Optional skip button handler (shown while unchecked). */
  onSkip?: () => void;
  skipDisabled?: boolean;
  /** Optional "Tạm thời không nói được" button for speaking reflex questions. */
  showCantSpeakButton?: boolean;
  onCantSpeak?: () => void;
  /** Optional Save/Saved word toggle (shown on wrong/near states). */
  showSaveWord?: boolean;
  isWordSaved?: boolean;
  onToggleSaveWord?: () => void;
  /** Check answer button (shown while unchecked). */
  showCheckButton?: boolean;
  canCheck?: boolean;
  checking?: boolean;
  onCheck?: () => void;
  /** Next / Final submit button (shown once checked). */
  isLastStep?: boolean;
  onNext?: () => void;
  nextLabel?: string;
  onSubmit?: () => void;
  submitLabel?: string;
  submitDisabled?: boolean;
}

function getCardClasses(state: PracticeDockState): string {
  switch (state) {
    case 'correct':
      return 'border-emerald-300 bg-gradient-to-r from-emerald-50/95 via-white/95 to-emerald-50/90 text-emerald-900 shadow-emerald-200/50';
    case 'near':
      return 'border-amber-300 bg-gradient-to-r from-amber-50/95 via-white/95 to-amber-50/90 text-amber-900 shadow-amber-200/50';
    case 'wrong':
      return 'border-rose-300 bg-gradient-to-r from-rose-50/95 via-white/95 to-rose-50/90 text-rose-900 shadow-rose-200/50';
    default:
      return 'border-slate-200 bg-white/95 text-slate-800 shadow-slate-200/60';
  }
}

function getIconWrapClasses(state: PracticeDockState): string {
  switch (state) {
    case 'correct':
      return 'border-emerald-200 bg-emerald-100 text-emerald-600';
    case 'near':
      return 'border-amber-200 bg-amber-100 text-amber-600';
    case 'wrong':
      return 'border-rose-200 bg-rose-100 text-rose-600';
    default:
      return '';
  }
}

export function PracticeActionDock({
  state,
  insideAppShell = false,
  title,
  subtitle,
  isChecked,
  onSkip,
  skipDisabled = false,
  showCantSpeakButton = false,
  onCantSpeak,
  showSaveWord = false,
  isWordSaved = false,
  onToggleSaveWord,
  showCheckButton = true,
  canCheck = false,
  checking = false,
  onCheck,
  isLastStep = false,
  onNext,
  nextLabel = 'Tiếp tục',
  onSubmit,
  submitLabel = 'Nộp bài',
  submitDisabled = false,
}: PracticeActionDockProps) {
  const prevStateRef = useRef<PracticeDockState>(state);

  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;
    if (prev === 'idle' && (state === 'correct' || state === 'near' || state === 'wrong')) {
      playSfx(state);
    }
  }, [state]);

  const cardClasses = getCardClasses(state);
  const iconWrapClasses = getIconWrapClasses(state);
  const actionBtnClass = state === 'correct' ? 'duo-btn-green' : 'duo-btn-orange';

  return (
    <footer
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-5 ${
        insideAppShell ? 'lg:left-64' : ''
      }`}
    >
      <div
        className={`pointer-events-auto mx-auto flex max-w-3xl flex-row flex-wrap items-center justify-between gap-2.5 rounded-3xl border-2 border-b-4 px-3.5 py-3 shadow-xl backdrop-blur-md transition-all sm:flex-nowrap sm:gap-3 sm:px-6 sm:py-4 ${cardClasses}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3.5">
          {!isChecked && onSkip && (
            <button
              type="button"
              disabled={skipDisabled}
              onClick={onSkip}
              className="duo-btn-ghost inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-50 sm:px-5"
            >
              Bỏ qua
            </button>
          )}

          {showCantSpeakButton && state === 'idle' && onCantSpeak && (
            <button
              type="button"
              onClick={onCantSpeak}
              className="duo-btn-ghost inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-3 py-2.5 text-xs font-extrabold text-slate-600 sm:px-4 sm:text-sm"
            >
              <MicOff className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Tạm thời không nói được</span>
              <span className="sm:hidden">Không nói được</span>
            </button>
          )}

          {state !== 'idle' && (
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border-2 sm:h-11 sm:w-11 ${iconWrapClasses}`}
            >
              {state === 'wrong' ? (
                <X className="h-5 w-5 stroke-[2.75] sm:h-6 sm:w-6" />
              ) : (
                <Check className="h-5 w-5 stroke-[2.75] sm:h-6 sm:w-6" />
              )}
            </div>
          )}

          {(title || subtitle) && (
            <div className="min-w-0">
              {title && (
                <p
                  className={
                    state === 'idle'
                      ? 'text-xs font-bold text-slate-500 sm:text-sm'
                      : 'font-heading text-sm font-extrabold leading-snug sm:text-lg'
                  }
                >
                  {title}
                </p>
              )}
              {subtitle && (
                <p className="mt-0.5 text-xs font-bold opacity-85 sm:text-sm">{subtitle}</p>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-2.5">
          {showSaveWord && isChecked && (state === 'wrong' || state === 'near') && onToggleSaveWord && (
            <button
              type="button"
              onClick={onToggleSaveWord}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl border-2 border-b-4 px-3 py-2.5 text-xs font-extrabold transition active:translate-y-0.5 active:border-b-2 sm:px-4 sm:py-3 sm:text-sm ${
                isWordSaved
                  ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/70 hover:text-amber-800'
              }`}
            >
              {isWordSaved ? (
                <BookmarkCheck className="h-4 w-4 text-amber-600" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
              <span>{isWordSaved ? 'Đã lưu' : 'Lưu từ'}</span>
            </button>
          )}

          {!isChecked && showCheckButton && onCheck ? (
            <button
              type="button"
              disabled={!canCheck}
              onClick={onCheck}
              className="duo-btn-green inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-45 sm:min-w-[156px] sm:px-6 sm:py-3"
            >
              {checking ? 'Đang kiểm tra...' : 'Kiểm tra đáp án'}
            </button>
          ) : isChecked && !isLastStep && onNext ? (
            <button
              type="button"
              onClick={onNext}
              className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-extrabold sm:min-w-[148px] sm:gap-2 sm:px-6 sm:py-3 ${actionBtnClass}`}
            >
              <span>{nextLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : isChecked && isLastStep && onSubmit ? (
            <button
              type="button"
              disabled={submitDisabled}
              onClick={onSubmit}
              className={`inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-extrabold disabled:opacity-60 sm:min-w-[148px] sm:px-6 sm:py-3 ${actionBtnClass}`}
            >
              <span>{submitLabel}</span>
            </button>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
