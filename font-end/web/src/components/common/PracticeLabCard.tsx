import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Headphones,
  Lightbulb,
  ListChecks,
  Pencil,
  Shuffle,
  Turtle,
  Volume2,
  Zap,
} from 'lucide-react';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';
import { playSfx } from '@/services/audio/soundEffects';
import { PartOfSpeechBadge } from '@/components/common/VocabBadges';
import './PracticeLabStyles.css';

export type PracticeLabModeOption = 'mixed' | 'multiple_choice' | 'typing' | 'dictation';
export type PracticeLabExerciseKind = 'multiple_choice' | 'typing' | 'dictation';
export type PracticeLabCheckOutcome = 'exact' | 'near_match' | 'phonetic_match' | 'wrong';

export function launchPracticeSparkles(
  fromEl: HTMLElement | null,
  toEl: HTMLElement | null,
) {
  if (!fromEl || !toEl || typeof window === 'undefined' || typeof document === 'undefined') return;

  const from = fromEl.getBoundingClientRect();
  const to = toEl.getBoundingClientRect();

  for (let k = 0; k < 4; k += 1) {
    const star = document.createElement('span');
    star.className = 'plab-fly';
    star.textContent = '✦';
    star.style.left = `${from.left + from.width / 2}px`;
    star.style.top = `${from.top + 30}px`;
    document.body.append(star);

    const anim = star.animate?.(
      [
        { transform: 'scale(.2)' },
        { transform: 'translate(40px,-40px) scale(1.4)', offset: 0.28 },
        {
          transform: `translate(${to.left - from.left - from.width / 2 + 18}px,${to.top - from.top - 30}px) scale(.5)`,
          opacity: 0,
        },
      ],
      {
        duration: 660,
        delay: k * 70,
        easing: 'ease-in-out',
        fill: 'both',
      },
    );
    if (anim) {
      anim.onfinish = () => star.remove();
    } else {
      window.setTimeout(() => star.remove(), 750);
    }
  }
}

export function getPracticeLabMascotSrc(
  mood: 'think' | 'type' | 'listen' | 'correct' | 'retry' | 'streak' | 'trophy',
): string {
  return `/mascot/practice-lab/${mood}.svg?v=3`;
}

const MODE_NAV_ITEMS: Array<{
  id: PracticeLabModeOption;
  label: string;
  Icon: typeof Shuffle;
}> = [
  { id: 'mixed', label: 'Tổng hợp', Icon: Shuffle },
  { id: 'multiple_choice', label: 'Trắc nghiệm', Icon: ListChecks },
  { id: 'typing', label: 'Điền từ', Icon: Pencil },
  { id: 'dictation', label: 'Nghe và viết', Icon: Headphones },
];

export function PracticeLabModeNav({
  selectedMode,
  disabled,
  onSelect,
}: {
  selectedMode: PracticeLabModeOption;
  disabled?: boolean;
  onSelect: (mode: PracticeLabModeOption) => void;
}) {
  return (
    <nav className="plab-nav" aria-label="Chế độ luyện tập">
      {MODE_NAV_ITEMS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          aria-pressed={selectedMode === id}
          onClick={() => {
            onSelect(id);
          }}
          className="plab-btn"
        >
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function PracticeLabXpBadge({
  xp,
  badgeRef,
}: {
  xp: number;
  badgeRef?: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div ref={badgeRef} className="plab-score">
      <Zap className="h-[17px] w-[17px] fill-[#ffc338] text-[#ffad00]" />
      <span>{xp} XP</span>
    </div>
  );
}

const WAVE_BARS = Array.from({ length: 30 }, (_, k) => ({
  height: Math.round(12 + Math.abs(Math.sin(k * 3.54) * Math.cos(k * 0.18)) * 44),
  delay: -(k * 0.13),
}));

function renderClozeWithLiveBlank(
  sentence: string,
  blankDisplay: string,
): React.ReactNode {
  const parts = sentence.split(/_{3,}/);
  if (parts.length <= 1) return sentence;
  return (
    <>
      {parts.map((part, idx) => (
        <span key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span className="plab-blank">{blankDisplay || '\u00A0'}</span>
          )}
        </span>
      ))}
    </>
  );
}

export interface PracticeLabVocabCardProps {
  questionKey: string;
  exerciseType: PracticeLabExerciseKind;
  wordForAudio: string;
  displayWord?: string;
  phonetic?: string;
  partOfSpeech?: string;
  vietnameseMeaning?: string;
  clozeSentence?: string | null;
  fullExampleSentence?: string | null;
  audioUrl?: string | null;
  options?: string[];
  value: string;
  onChange: (val: string) => void;
  checked: boolean;
  outcome: PracticeLabCheckOutcome | null;
  correctAnswer?: string;
  feedbackTitle?: string;
  feedbackMessage?: string;
  comboCount?: number;
  checking?: boolean;
  isLastStep?: boolean;
  xpBadgeRef?: React.RefObject<HTMLDivElement | null>;
  isSaved?: boolean;
  onToggleSave?: () => void;
  onCheck: () => void;
  onSkip?: () => void;
  onContinue: () => void;
  continueLabel?: string;
}

export function PracticeLabVocabCard({
  questionKey,
  exerciseType,
  wordForAudio,
  displayWord,
  phonetic,
  partOfSpeech,
  vietnameseMeaning,
  clozeSentence,
  fullExampleSentence,
  audioUrl,
  options,
  value,
  onChange,
  checked,
  outcome,
  correctAnswer,
  feedbackTitle,
  feedbackMessage,
  comboCount = 0,
  checking = false,
  isLastStep = false,
  xpBadgeRef,
  isSaved,
  onToggleSave,
  onCheck,
  onSkip,
  onContinue,
  continueLabel,
}: PracticeLabVocabCardProps) {
  const { play, isPlaying, error: audioError } = useVocabularyAudio();
  const [accent, setAccent] = useState<AccentCode>('en-US');
  const [showHint, setShowHint] = useState(false);
  const [tapPulse, setTapPulse] = useState(false);
  const catRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const firedSparkleRef = useRef<string>('');

  useEffect(() => {
    if (!tapPulse) return undefined;
    const t = window.setTimeout(() => setTapPulse(false), 240);
    return () => window.clearTimeout(t);
  }, [tapPulse]);

  const prevCheckedRef = useRef(checked);

  useEffect(() => {
    setShowHint(false);
    setTapPulse(false);
    prevCheckedRef.current = false;
  }, [questionKey]);

  useEffect(() => {
    const wasChecked = prevCheckedRef.current;
    prevCheckedRef.current = checked;
    if (!wasChecked && checked) {
      if (outcome === 'exact') {
        playSfx(comboCount >= 3 ? 'combo' : 'correct');
      } else if (outcome === 'near_match') {
        playSfx('near');
      } else {
        playSfx('retry');
      }
    }
  }, [checked, outcome, comboCount]);

  useEffect(() => {
    if (
      checked &&
      (outcome === 'exact' || outcome === 'near_match') &&
      firedSparkleRef.current !== questionKey
    ) {
      firedSparkleRef.current = questionKey;
      launchPracticeSparkles(catRef.current, xpBadgeRef?.current ?? null);
    }
  }, [checked, outcome, questionKey, xpBadgeRef]);

  // Keyboard shortcuts: 1-4 for MCQ, Enter for check/continue
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (exerciseType === 'multiple_choice' && !checked && /^[1-4]$/.test(e.key) && !isTextInput) {
        const idx = Number(e.key) - 1;
        if (options && options[idx] !== undefined) {
          e.preventDefault();
          onChange(options[idx]);
        }
        return;
      }

      if (e.key === 'Enter') {
        if (target?.tagName === 'BUTTON' && !target.closest('.plab-choices')) return;
        e.preventDefault();
        if (!checked) {
          if (value.trim() && !checking) onCheck();
        } else {
          onContinue();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exerciseType, checked, options, onChange, value, checking, onCheck, onContinue]);

  const headline =
    exerciseType === 'multiple_choice'
      ? 'Chọn nghĩa đúng của từ'
      : exerciseType === 'typing'
        ? 'Điền từ còn thiếu'
        : 'Nghe và viết lại từ tiếng Anh';

  const catMood = useMemo(() => {
    if (checked) {
      if (outcome === 'exact' || outcome === 'near_match') {
        return comboCount >= 3 ? 'streak' : 'correct';
      }
      return 'retry';
    }
    if (exerciseType === 'multiple_choice') return 'think';
    if (exerciseType === 'dictation') return 'listen';
    return 'type';
  }, [checked, outcome, comboCount, exerciseType]);

  const isGoodOutcome = outcome === 'exact' || outcome === 'near_match';
  const blankText = checked && correctAnswer ? correctAnswer : value.trim();

  const mimiAnimClass = useMemo(() => {
    if (isPlaying) return 'plab-mimi-listen';
    if (checked) {
      if (outcome === 'exact') {
        return comboCount >= 3 ? 'plab-mimi-streak' : 'plab-mimi-celebrate';
      }
      if (outcome === 'near_match') return 'plab-mimi-near';
      return 'plab-mimi-oops';
    }
    if (tapPulse) return 'plab-mimi-tap';
    return 'plab-mimi-idle';
  }, [isPlaying, checked, outcome, comboCount, tapPulse]);

  const catHaloClass = useMemo(() => {
    if (!checked) return '';
    if (outcome === 'exact') return comboCount >= 3 ? 'plab-halo-streak' : 'plab-halo-good';
    if (outcome === 'near_match') return 'plab-halo-near';
    return 'plab-halo-wrong';
  }, [checked, outcome, comboCount]);

  function handlePlay(rate: 1 | 0.7, accentOverride?: AccentCode) {
    const activeAccent = accentOverride ?? accent;
    void play({
      word: wordForAudio,
      audioUrl: activeAccent === 'en-US' ? audioUrl : null,
      rate,
      accent: activeAccent,
    });
  }

  function handleTypingChange(next: string) {
    onChange(next);
    if (exerciseType === 'typing' || exerciseType === 'dictation') {
      setTapPulse(false);
      window.requestAnimationFrame(() => setTapPulse(true));
    }
  }

  const audioBar = (
    <div className="plab-audio" data-no-click-sfx>
      <button
        type="button"
        onClick={() => handlePlay(1)}
        className="plab-btn plab-btn-play"
      >
        <Volume2 className="h-[18px] w-[18px]" />
        <span>Nghe 1×</span>
      </button>
      <button
        type="button"
        onClick={() => handlePlay(0.7)}
        className="plab-btn plab-btn-slow"
      >
        <Turtle className="h-[18px] w-[18px]" />
        <span>Chậm 0,7×</span>
      </button>
      <div className="plab-accent" role="group" aria-label="Giọng đọc">
        <button
          type="button"
          aria-pressed={accent === 'en-US'}
          onClick={() => {
            setAccent('en-US');
            handlePlay(1, 'en-US');
          }}
          className="plab-btn"
        >
          US
        </button>
        <button
          type="button"
          aria-pressed={accent === 'en-GB'}
          onClick={() => {
            setAccent('en-GB');
            handlePlay(1, 'en-GB');
          }}
          className="plab-btn"
        >
          UK
        </button>
      </div>
    </div>
  );

  const hintButton = vietnameseMeaning ? (
    <button
      type="button"
      onClick={() => {
        setShowHint(true);
      }}
      className={`plab-btn plab-hint ${showHint ? 'plab-pop' : ''}`}
    >
      <Lightbulb className="h-[17px] w-[17px] shrink-0" />
      <span>{showHint ? `Gợi ý • ${vietnameseMeaning}` : 'Gợi ý nghĩa'}</span>
    </button>
  ) : null;

  return (
    <article key={questionKey} className="plab-card plab-enter">
      <h2 className="plab-headline">{headline}</h2>

      <div className={`plab-scene ${isPlaying ? 'plab-playing' : ''}`}>
        <div ref={catRef} className={`plab-cat ${catHaloClass}`}>
          <img
            key={`${catMood}-${checked ? outcome : 'idle'}`}
            src={getPracticeLabMascotSrc(catMood)}
            alt="Mèo Mimi đồng hành"
            className={mimiAnimClass}
            draggable={false}
          />
        </div>

        <div className="plab-side">
          {partOfSpeech && (
            <div className="mb-1">
              <PartOfSpeechBadge pos={partOfSpeech} variant="icon" size="sm" />
            </div>
          )}

          {exerciseType === 'multiple_choice' && (
            <>
              <div className="plab-word">{displayWord || wordForAudio}</div>
              {phonetic && <div className="plab-ipa">{phonetic}</div>}
            </>
          )}

          {exerciseType === 'typing' && (
            <>
              {clozeSentence ? (
                <>
                  <div className="plab-sentence">
                    {renderClozeWithLiveBlank(clozeSentence, blankText)}
                  </div>
                  {hintButton}
                </>
              ) : (
                <div className="plab-sentence">
                  {vietnameseMeaning || 'Gõ từ tiếng Anh tương ứng'}
                </div>
              )}
            </>
          )}

          {exerciseType === 'dictation' && (
            <>
              <div className="plab-wave" aria-hidden="true">
                {WAVE_BARS.map((bar, idx) => (
                  <i
                    key={idx}
                    style={{
                      height: `${bar.height}px`,
                      animationDelay: `${bar.delay}s`,
                    }}
                  />
                ))}
              </div>
              {clozeSentence && (
                <div className="plab-sentence-sub">
                  {renderClozeWithLiveBlank(clozeSentence, blankText)}
                </div>
              )}
              {audioBar}
              {hintButton}
            </>
          )}
        </div>
      </div>

      {audioError && (
        <p className="mt-2 text-sm font-semibold text-[#9f3254]" role="status">
          {audioError}
        </p>
      )}

      {exerciseType === 'multiple_choice' && options ? (
        <div className="plab-choices">
          {options.map((opt, idx) => {
            const selected = value === opt;
            const isRightOpt =
              checked &&
              correctAnswer &&
              opt.trim().toLowerCase() === correctAnswer.trim().toLowerCase();
            const isWrongSelected = checked && selected && !isRightOpt;

            const stateClass = !checked
              ? selected
                ? 'plab-pick plab-pop'
                : ''
              : isRightOpt
                ? 'plab-right'
                : isWrongSelected
                  ? 'plab-wrong plab-shake'
                  : '';

            return (
              <button
                key={opt}
                type="button"
                disabled={checked}
                aria-pressed={!checked ? selected : undefined}
                onClick={() => {
                  onChange(opt);
                }}
                className={`plab-btn plab-choice-btn ${stateClass}`}
              >
                <span className="plab-choice-num">{idx + 1}</span>
                <span className="min-w-0 flex-1">{opt}</span>
                {isRightOpt && <Check className="ml-auto h-5 w-5 shrink-0" />}
              </button>
            );
          })}
        </div>
      ) : (
        <label className="plab-field">
          <span>Từ tiếng Anh</span>
          <input
            ref={inputRef}
            type="text"
            aria-label="Nhập câu trả lời"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            maxLength={100}
            disabled={checked}
            value={value}
            onChange={(e) => handleTypingChange(e.target.value)}
            placeholder="Gõ câu trả lời…"
            className={`plab-input ${
              checked
                ? outcome === 'exact'
                  ? 'plab-right'
                  : outcome === 'near_match'
                    ? 'plab-near'
                    : 'plab-wrong plab-shake'
                : ''
            }`}
          />
        </label>
      )}

      {checked && outcome && (
        <div
          role="status"
          className={`plab-feedback ${
            outcome === 'exact'
              ? 'plab-right'
              : outcome === 'near_match'
                ? 'plab-near'
                : 'plab-wrong'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <strong>
                {feedbackTitle ||
                  (outcome === 'exact'
                    ? comboCount >= 3
                      ? `${comboCount} câu đúng liên tiếp! +10 XP`
                      : 'Chính xác! +10 XP'
                    : outcome === 'near_match'
                      ? feedbackMessage || 'Gần đúng rồi!'
                      : 'Cùng xem lại nhé')}
              </strong>
              {!(outcome === 'near_match' && feedbackMessage && !feedbackTitle) && (
                <p>
                  {feedbackMessage && <span>{feedbackMessage}</span>}
                  {!feedbackMessage && correctAnswer && (
                    <span>
                      Đáp án chuẩn: <strong>{correctAnswer}</strong>
                    </span>
                  )}
                </p>
              )}
              {(wordForAudio || vietnameseMeaning || fullExampleSentence) && (
                <p className="opacity-90">
                  <strong>
                    {wordForAudio}
                    {vietnameseMeaning ? ` · ${vietnameseMeaning}` : ''}
                  </strong>
                  {fullExampleSentence ? ` — ${fullExampleSentence}` : ''}
                </p>
              )}
            </div>

            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                className="plab-btn !px-3 !py-1.5 !text-xs"
              >
                <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Đã lưu' : 'Lưu từ'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <footer className={`plab-footer ${checked && isGoodOutcome ? 'plab-footer-good' : ''}`}>
        <div>
          {!checked && onSkip && (
            <button type="button" onClick={onSkip} disabled={checking} className="plab-btn">
              Bỏ qua
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={!checked && (!value.trim() || checking)}
          onClick={checked ? onContinue : onCheck}
          className="plab-btn plab-primary"
        >
          <span>
            {!checked
              ? checking
                ? 'Đang kiểm tra...'
                : 'Kiểm tra'
              : continueLabel || (isLastStep ? 'Xem kết quả' : 'Tiếp tục')}
          </span>
          <ArrowRight className="h-[18px] w-[18px]" />
        </button>
      </footer>
    </article>
  );
}
