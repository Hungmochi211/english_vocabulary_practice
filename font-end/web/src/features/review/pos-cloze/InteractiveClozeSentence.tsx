import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import type {
  CheckedPosAnswerResult,
  PublicPosOption,
  PublicPosQuestion,
} from '@/services/api/posPractice.api';
import { DolphinCoachMascot } from './DolphinCoachMascot';
import { POS_THEME } from './posTheme';

interface SentenceToken {
  kind: 'word' | 'blank' | 'punct';
  text: string;
  lookupWord?: string;
}

interface WordLookupInfo {
  loading: boolean;
  meaning: string | null;
  ipa: string | null;
  pos: string | null;
  audioUrl: string | null;
}

const lookupMemoryCache = new Map<string, Omit<WordLookupInfo, 'loading'>>();

function tokenizeClozeSentence(template: string): SentenceToken[] {
  const parts = template.split(/(_____)/g);
  const tokens: SentenceToken[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part === '_____') {
      tokens.push({ kind: 'blank', text: '_____' });
      continue;
    }

    const rawWords = part.trim().split(/\s+/).filter(Boolean);
    for (const raw of rawWords) {
      // Separate leading/trailing punctuation while keeping apostrophes/hyphens inside word
      const match = raw.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'-]*)([^A-Za-z]*)$/);
      if (!match) {
        tokens.push({ kind: 'punct', text: raw });
        continue;
      }
      const [, lead, core, trail] = match;
      if (lead) tokens.push({ kind: 'punct', text: lead });
      tokens.push({
        kind: 'word',
        text: core + (trail || ''),
        lookupWord: core.toLowerCase(),
      });
    }
  }

  return tokens;
}

interface InteractiveClozeSentenceProps {
  question: PublicPosQuestion;
  selectedOption: PublicPosOption | null;
  checkedResult: CheckedPosAnswerResult | null;
  shakeWrong: boolean;
  celebrateJump: boolean;
  onClearSelection: () => void;
}

export function InteractiveClozeSentence({
  question,
  selectedOption,
  checkedResult,
  shakeWrong,
  celebrateJump,
  onClearSelection,
}: InteractiveClozeSentenceProps) {
  const { play } = useVocabularyAudio();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeTokenIdx, setActiveTokenIdx] = useState<number | null>(null);
  const [lookupMap, setLookupMap] = useState<Record<string, WordLookupInfo>>({});

  const tokens = useMemo(
    () => tokenizeClozeSentence(question.sentenceTemplate),
    [question.sentenceTemplate],
  );

  useEffect(() => {
    setActiveTokenIdx(null);
  }, [question.questionId]);

  useEffect(() => {
    if (activeTokenIdx === null) return undefined;
    const handleDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveTokenIdx(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, [activeTokenIdx]);

  async function handleToggleWordTooltip(idx: number, lookupWord: string) {
    if (activeTokenIdx === idx) {
      setActiveTokenIdx(null);
      return;
    }
    setActiveTokenIdx(idx);

    const cached = lookupMemoryCache.get(lookupWord);
    if (cached) {
      setLookupMap((prev) => ({
        ...prev,
        [lookupWord]: { loading: false, ...cached },
      }));
      return;
    }

    setLookupMap((prev) => ({
      ...prev,
      [lookupWord]: { loading: true, meaning: null, ipa: null, pos: null, audioUrl: null },
    }));

    try {
      const res = await vocabularyApi.searchVocabularies({ q: lookupWord, limit: 5 });
      const exact =
        res.items.find((it) => it.word.toLowerCase() === lookupWord) ??
        res.items.find((it) => lookupWord.startsWith(it.word.toLowerCase())) ??
        res.items[0];

      const info = exact
        ? {
            meaning: exact.vietnameseMeaning,
            ipa: exact.phonetic || null,
            pos: exact.partOfSpeech || null,
            audioUrl: exact.audioUrl ?? null,
          }
        : {
            meaning: 'Từ ngữ cảnh trong câu (chưa có thẻ từ điển Oxford 3000)',
            ipa: null,
            pos: null,
            audioUrl: null,
          };

      lookupMemoryCache.set(lookupWord, info);
      setLookupMap((prev) => ({
        ...prev,
        [lookupWord]: { loading: false, ...info },
      }));
    } catch {
      setLookupMap((prev) => ({
        ...prev,
        [lookupWord]: {
          loading: false,
          meaning: 'Chạm nút loa để nghe phát âm từ này.',
          ipa: null,
          pos: null,
          audioUrl: null,
        },
      }));
    }
  }

  function handleSpeakSentence() {
    if (checkedResult?.completedSentence) {
      void play({ word: checkedResult.completedSentence, rate: 1, accent: 'en-US' });
      return;
    }
    const filledWord = selectedOption ? selectedOption.word : 'blank';
    const spoken = question.sentenceTemplate.replace('_____', filledWord);
    void play({ word: spoken, rate: 1, accent: 'en-US' });
  }

  const blankPosMeta = checkedResult
    ? POS_THEME[checkedResult.expectedPos]
    : selectedOption?.partOfSpeech
      ? POS_THEME[selectedOption.partOfSpeech]
      : null;

  const blankChipClasses = checkedResult
    ? checkedResult.isCorrect
      ? 'bg-[#E5F9D6] text-[#2B6C00] border-[#89E219] border-b-4'
      : 'bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A] border-b-4 line-through'
    : blankPosMeta
      ? blankPosMeta.blankFilled
      : 'bg-[#E0F4FF] text-[#0B6E99] border-[#84D8FF] border-b-4';

  const expectedOptionAfterCheck = checkedResult
    ? checkedResult.options.find((o) => o.formId === checkedResult.expectedFormId)
    : null;

  return (
    <div className="flex items-start gap-3 sm:gap-4" ref={containerRef}>
      <DolphinCoachMascot jumping={celebrateJump} size={68} className="mt-1 hidden sm:block" />

      {/* Speech Bubble Card (LingoQuest Surface Container Low) */}
      <div className="relative flex-1 rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9F4] p-4 sm:p-6">
        {/* Top Metadata + Audio Bar */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-[#DAE7CC] bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#2B6C00]">
              {question.cefrLevel}
            </span>
            <span className="text-xs font-bold text-[#3F4A36]">
              {question.topicNameVi || question.topicName}
            </span>
            {question.requiresPosLabel && (
              <span className="inline-flex items-center rounded-full border border-[#FFC800] bg-[#FFF2DC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A5200]">
                Từ đồng mặt chữ — chú ý nhãn từ loại
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSpeakSentence}
            aria-label="Nghe phát âm câu tiếng Anh"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#84D8FF] border-b-[3px] bg-[#E0F4FF] px-3 py-1.5 text-xs font-extrabold text-[#0B6E99] transition-transform duration-100 hover:brightness-95 active:translate-y-0.5 active:border-b"
          >
            <Volume2 className="h-4 w-4" />
            <span>Nghe câu</span>
          </button>
        </div>

        {/* Interactive Sentence with Dotted-Underline Context Words & Spring-Pop Blank Slot */}
        <div
          className={`flex flex-wrap items-baseline gap-x-2 gap-y-3 py-2 text-lg leading-loose font-bold text-[#171E12] sm:text-xl ${
            shakeWrong ? 'pos-gentle-shake' : ''
          }`}
        >
          {tokens.map((tok, idx) => {
            if (tok.kind === 'blank') {
              return (
                <span
                  key={`blank-${idx}`}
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
                      className={`pos-spring-pop inline-flex items-center gap-1.5 rounded-xl border-2 px-3.5 py-1 text-base font-extrabold transition-transform duration-100 sm:text-lg ${blankChipClasses} ${
                        checkedResult ? 'cursor-default' : 'cursor-pointer active:translate-y-0.5'
                      }`}
                    >
                      <span>{selectedOption.displayText}</span>
                      {!checkedResult && <X className="h-3.5 w-3.5 opacity-70" />}
                    </button>
                  ) : (
                    <span className="inline-flex h-10 min-w-[108px] items-center justify-center rounded-xl border-2 border-dashed border-[#6F7B64] bg-white px-4 text-sm font-extrabold tracking-widest text-[#6F7B64]">
                      ______
                    </span>
                  )}

                  {/* Show green correction chip inline when learner missed */}
                  {checkedResult && !checkedResult.isCorrect && expectedOptionAfterCheck && (
                    <span className="pos-spring-pop inline-flex items-center rounded-xl border-2 border-[#89E219] border-b-4 bg-[#E5F9D6] px-3 py-1 text-base font-extrabold text-[#2B6C00] sm:text-lg">
                      {expectedOptionAfterCheck.displayText}
                    </span>
                  )}
                </span>
              );
            }

            if (tok.kind === 'punct' || !tok.lookupWord) {
              return (
                <span key={`p-${idx}`} className="text-[#171E12]">
                  {tok.text}
                </span>
              );
            }

            const isOpen = activeTokenIdx === idx;
            const info = lookupMap[tok.lookupWord];

            return (
              <span key={`w-${idx}`} className="relative inline-flex flex-col items-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleToggleWordTooltip(idx, tok.lookupWord!);
                  }}
                  className={`pos-dotted-word cursor-pointer rounded-sm pb-0.5 transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58CC02] ${
                    isOpen
                      ? 'border-[#2B6C00] font-extrabold text-[#2B6C00]'
                      : 'border-[#6F7B64]/70 text-[#171E12] hover:border-[#2B6C00] hover:text-[#2B6C00]'
                  }`}
                >
                  {tok.text}
                </button>

                {isOpen && (
                  <div
                    role="tooltip"
                    onClick={(e) => e.stopPropagation()}
                    className="pos-tooltip-pop absolute bottom-full left-1/2 z-30 mb-2.5 min-w-[190px] max-w-[270px] rounded-2xl bg-[#2B3326] px-3.5 py-2.5 text-left text-[#ECF4E0] shadow-xl"
                  >
                    {info?.loading ? (
                      <p className="text-xs font-semibold text-[#ECF4E0]/85">Đang tra nghĩa...</p>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold leading-snug text-[#6BE026]">
                            {info?.meaning || 'Chạm loa để nghe'}
                          </p>
                          {(info?.ipa || info?.pos) && (
                            <p className="mt-0.5 font-mono text-[11px] text-[#ECF4E0]/80">
                              {[info.ipa, info.pos].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`Nghe phát âm ${tok.lookupWord}`}
                          onClick={() =>
                            void play({
                              word: tok.lookupWord!,
                              audioUrl: info?.audioUrl,
                              rate: 1,
                              accent: 'en-US',
                            })
                          }
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-[#ECF4E0] hover:bg-white/20"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </span>
            );
          })}
        </div>

        {/* Helper caption */}
        <p className="mt-2 text-xs font-semibold text-[#3F4A36]/80">
          Chạm vào bất kỳ từ có gạch chấm nào trong câu để tra nhanh nghĩa &amp; nghe phát âm.
        </p>
      </div>
    </div>
  );
}
