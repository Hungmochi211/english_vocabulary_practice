import { type RefObject } from 'react';
import { Volume2, X } from 'lucide-react';
import { InteractiveSentenceLookup } from '@/components/common/InteractiveSentenceLookup';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import type {
  CheckedPosAnswerResult,
  PublicPosOption,
  PublicPosQuestion,
} from '@/services/api/posPractice.api';
import { CatCoachMascot, type CatCoachMood } from './CatCoachMascot';

interface InteractiveClozeSentenceProps {
  question: PublicPosQuestion;
  selectedOption: PublicPosOption | null;
  checkedResult: CheckedPosAnswerResult | null;
  shakeWrong: boolean;
  celebrateJump: boolean;
  isHintLoading?: boolean;
  isFlyingToBlank?: boolean;
  justLanded?: boolean;
  blankSlotRef?: RefObject<HTMLSpanElement | null>;
  onClearSelection: () => void;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
}

export function InteractiveClozeSentence({
  question,
  selectedOption,
  checkedResult,
  shakeWrong,
  celebrateJump,
  isHintLoading = false,
  isFlyingToBlank = false,
  justLanded = false,
  blankSlotRef,
  onClearSelection,
  onQuotaUpdate,
}: InteractiveClozeSentenceProps) {
  const { play } = useVocabularyAudio();

  function handleSpeakSentence() {
    if (checkedResult?.completedSentence) {
      void play({ word: checkedResult.completedSentence, rate: 1, accent: 'en-US' });
      return;
    }
    const filledWord = selectedOption ? selectedOption.word : 'blank';
    const spoken = question.sentenceTemplate.replace('_____', filledWord);
    void play({ word: spoken, rate: 1, accent: 'en-US' });
  }

  const miniMood: CatCoachMood = checkedResult
    ? checkedResult.isCorrect
      ? 'celebrate'
      : 'encourage'
    : isHintLoading
      ? 'thinking'
      : 'study';

  const blankChipClasses = checkedResult
    ? checkedResult.isCorrect
      ? 'border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] text-[var(--lc-ok-fg)]'
      : 'border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] text-[var(--lc-err-fg)] line-through'
    : 'border-[var(--lc-accent)] bg-[var(--lc-accent-soft)] text-[var(--lc-accent-strong)]';

  const expectedOptionAfterCheck = checkedResult
    ? checkedResult.options.find((o) => o.formId === checkedResult.expectedFormId)
    : null;

  return (
    <div className="flex items-start gap-3 sm:gap-4">
      <CatCoachMascot
        variant="mini"
        mood={miniMood}
        jumping={celebrateJump}
        shaking={shakeWrong}
        size={70}
        className="mt-2 hidden sm:block"
        label="Mèo đồng hành"
      />

      {/* LingoCat Stitch Elevated Question Card */}
      <article className="flex flex-1 flex-col gap-4 rounded-[24px] border border-[var(--lc-border)] bg-[var(--lc-surface)] p-5 shadow-xs sm:p-6">
        {/* Top Metadata + Audio Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              role="status"
              className="inline-flex items-center rounded-full border border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] px-2.5 py-0.5 text-xs font-bold text-[var(--lc-ok-fg)]"
            >
              {question.cefrLevel}
            </span>
            <span className="text-[13px] font-semibold text-[var(--lc-text-muted)]">
              {question.topicNameVi || question.topicName}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSpeakSentence}
            aria-label="Nghe phát âm câu tiếng Anh"
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-[var(--lc-pos-n-border)] bg-[var(--lc-pos-n-bg)] px-3.5 py-1.5 text-[13px] font-semibold text-[var(--lc-pos-n-fg)] transition-colors duration-150 hover:bg-[var(--lc-pos-n-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lc-pos-n-bar)]"
          >
            <Volume2 className="h-4 w-4 text-[var(--lc-pos-n-bar)]" />
            <span>Nghe câu</span>
          </button>
        </header>

        {/* Interactive Sentence with Dotted Lookup Words & Blank Slot */}
        <div className="py-1">
          <InteractiveSentenceLookup
            text={question.sentenceTemplate}
            sourceContextType="pos_cloze"
            hintTopicId={question.topicId}
            hasBlank={!checkedResult}
            onQuotaUpdate={onQuotaUpdate}
            wordClassName="border-[var(--lc-border-strong)] hover:border-[var(--lc-accent)] hover:text-[var(--lc-accent-strong)]"
            className={`font-heading text-[20px] leading-[1.62] font-bold tracking-[-0.2px] text-[var(--lc-text)] sm:text-[22px] ${
              shakeWrong ? 'pos-gentle-shake' : ''
            }`}
            renderBlank={() => (
              <span
                ref={blankSlotRef}
                className="inline-flex flex-wrap items-center gap-1.5 align-middle"
              >
                {selectedOption ? (
                  <button
                    type="button"
                    disabled={Boolean(checkedResult)}
                    onClick={() => {
                      if (!checkedResult) onClearSelection();
                    }}
                    aria-label={
                      checkedResult
                        ? `Từ đã chọn: ${selectedOption.displayText}`
                        : `Bỏ chọn từ ${selectedOption.displayText}`
                    }
                    className={`inline-flex items-center gap-1.5 rounded-[14px] border-2 px-4 py-1 text-[17px] font-bold transition-all duration-150 sm:text-[18px] ${blankChipClasses} ${
                      isFlyingToBlank
                        ? 'opacity-0'
                        : justLanded
                          ? 'pos-slot-settle'
                          : 'pos-spring-pop'
                    } ${checkedResult ? 'cursor-default' : 'cursor-pointer hover:brightness-95'}`}
                  >
                    <span>{selectedOption.displayText}</span>
                    {!checkedResult && <X className="h-3.5 w-3.5 opacity-70" />}
                  </button>
                ) : (
                  <span className="inline-flex min-h-[40px] min-w-[112px] items-center justify-center rounded-[14px] border-2 border-dashed border-[var(--lc-border-strong)] bg-[var(--lc-surface-subtle)] px-4 py-1 text-base font-semibold tracking-widest text-[var(--lc-text-muted)]">
                    ______
                  </span>
                )}

                {/* Inline green correction pill when learner missed */}
                {checkedResult && !checkedResult.isCorrect && expectedOptionAfterCheck && (
                  <span className="pos-spring-pop inline-flex items-center rounded-[14px] border-2 border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] px-3.5 py-1 text-[17px] font-bold text-[var(--lc-ok-fg)] sm:text-[18px]">
                    {expectedOptionAfterCheck.displayText}
                  </span>
                )}
              </span>
            )}
          />
        </div>

        {/* Helper caption */}
        <p className="text-[13px] leading-[19px] text-[var(--lc-text-muted)]">
          Chạm vào bất kỳ từ có gạch chấm nào trong câu để tra nhanh nghĩa — từ chưa có trong
          Oxford 3000 sẽ được AI dịch, phân loại &amp; lưu vào từ điển hệ thống.
        </p>
      </article>
    </div>
  );
}
