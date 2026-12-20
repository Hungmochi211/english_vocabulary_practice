import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Sparkles, Volume2, X } from 'lucide-react';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';
import { pronunciationApi } from '@/services/api/pronunciation.api';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import type { TopicReflexQuestion } from '@/features/courses/topicReflexData';

const MAX_SPEAK_ATTEMPTS = 3;
const PASS_WORD_RATIO = 0.7;

interface WordMatchResult {
  rawWord: string;
  normalized: string;
  status: 'exact' | 'close' | 'miss';
}

interface ReplyEvaluation {
  optionId: 'A' | 'B';
  ratio: number;
  matchedCount: number;
  totalCount: number;
  words: WordMatchResult[];
  bestTranscript: string;
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function normalizeWord(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9']/g, '');
}

function tokenizeWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => normalizeWord(w).length > 0);
}

function matchSingleWord(targetNorm: string, spokenTokens: string[]): 'exact' | 'close' | 'miss' {
  if (!targetNorm) return 'exact';
  for (const sp of spokenTokens) {
    if (sp === targetNorm) return 'exact';
  }
  for (const sp of spokenTokens) {
    if (!sp) continue;
    const dist = levenshtein(sp, targetNorm);
    const maxLen = Math.max(sp.length, targetNorm.length, 1);
    const sim = 1 - dist / maxLen;
    const maxDist = targetNorm.length <= 4 ? 1 : 2;
    if (dist <= maxDist || sim >= 0.7) {
      return 'close';
    }
  }
  return 'miss';
}

function evaluateTranscriptAgainstOption(
  transcript: string,
  candidateText: string,
  optionId: 'A' | 'B',
): ReplyEvaluation {
  const spokenTokens = tokenizeWords(transcript).map(normalizeWord).filter(Boolean);
  const rawTargetWords = tokenizeWords(candidateText);

  const words: WordMatchResult[] = rawTargetWords.map((rawWord) => {
    const normalized = normalizeWord(rawWord);
    const status = matchSingleWord(normalized, spokenTokens);
    return { rawWord, normalized, status };
  });

  const matchedCount = words.filter((w) => w.status === 'exact' || w.status === 'close').length;
  const totalCount = Math.max(1, words.length);
  return {
    optionId,
    ratio: matchedCount / totalCount,
    matchedCount,
    totalCount,
    words,
    bestTranscript: transcript,
  };
}

interface SentenceWordToken {
  kind: 'word' | 'punct';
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

const wordLookupCache = new Map<string, Omit<WordLookupInfo, 'loading'>>();

function tokenizeQuestion(sentence: string): SentenceWordToken[] {
  const rawWords = sentence.trim().split(/\s+/).filter(Boolean);
  const tokens: SentenceWordToken[] = [];
  for (const raw of rawWords) {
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
  return tokens;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function TopicReflexStage({
  question,
  answered,
  isCorrect,
  forceManualMode = false,
  selectedOptionId,
  onSelectOption,
  onAnswered,
}: {
  question: TopicReflexQuestion;
  answered: boolean;
  isCorrect: boolean | null;
  forceManualMode?: boolean;
  selectedOptionId?: 'A' | 'B' | null;
  onSelectOption?: (optionId: 'A' | 'B') => void;
  onAnswered: (questionId: string, correct: boolean) => void;
}) {
  const { play } = useVocabularyAudio();
  const [accent, setAccent] = useState<AccentCode>('en-US');
  const [manualMode, setManualMode] = useState(forceManualMode);
  const [internalSelectedId, setInternalSelectedId] = useState<'A' | 'B' | null>(null);
  const selectedId = selectedOptionId !== undefined ? selectedOptionId : internalSelectedId;
  const setSelectedId = (id: 'A' | 'B' | null) => {
    setInternalSelectedId(id);
    if (id && onSelectOption) onSelectOption(id);
  };
  const [spokenText, setSpokenText] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakAttempts, setSpeakAttempts] = useState(0);
  const [speakFeedback, setSpeakFeedback] = useState<string | null>(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintSource, setHintSource] = useState<'ai' | 'local' | null>(null);
  const [speechEval, setSpeechEval] = useState<ReplyEvaluation | null>(null);
  const [activeTokenIdx, setActiveTokenIdx] = useState<number | null>(null);
  const [lookupMap, setLookupMap] = useState<Record<string, WordLookupInfo>>({});
  const questionBoxRef = useRef<HTMLDivElement | null>(null);
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  const questionTokens = useMemo(
    () => tokenizeQuestion(question.questionText),
    [question.questionText],
  );

  const speak = useCallback(
    (text: string, rate: 1 | 0.7 = 1) => {
      void play({ word: text, rate, accent });
    },
    [accent, play],
  );

  useEffect(() => {
    setManualMode(forceManualMode);
    setSelectedId(null);
    setSpokenText(null);
    setListening(false);
    setSpeakAttempts(0);
    setSpeakFeedback(null);
    setHintText(null);
    setHintSource(null);
    setSpeechEval(null);
    setActiveTokenIdx(null);
    const timer = window.setTimeout(() => speak(question.questionText, 1), 180);
    return () => {
      window.clearTimeout(timer);
      recRef.current?.stop();
    };
  }, [question.id, question.questionText, speak]);

  useEffect(() => {
    if (forceManualMode) {
      setManualMode(true);
    }
  }, [forceManualMode]);

  useEffect(() => {
    if (activeTokenIdx === null) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (questionBoxRef.current && !questionBoxRef.current.contains(e.target as Node)) {
        setActiveTokenIdx(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeTokenIdx]);

  async function lookupQuestionWord(idx: number, lookupWord: string) {
    setActiveTokenIdx(idx);
    const cached = wordLookupCache.get(lookupWord);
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
            meaning: 'Từ ngữ cảnh trong câu (chưa có trong từ điển Oxford 3000)',
            ipa: null,
            pos: null,
            audioUrl: null,
          };
      wordLookupCache.set(lookupWord, info);
      setLookupMap((prev) => ({
        ...prev,
        [lookupWord]: { loading: false, ...info },
      }));
    } catch {
      setLookupMap((prev) => ({
        ...prev,
        [lookupWord]: {
          loading: false,
          meaning: 'Chưa tải được nghĩa. Bạn bấm loa để nghe từ này nhé.',
          ipa: null,
          pos: null,
          audioUrl: null,
        },
      }));
    }
  }

  function handleStartMic() {
    if (answered || listening) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setManualMode(true);
      setSpeakFeedback('Trình duyệt chưa hỗ trợ Micro — bạn bấm chọn đáp án bằng tay nhé!');
      return;
    }

    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = accent;
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      setListening(true);
      setSpeakFeedback(null);

      rec.onresult = (event) => {
        const resultList = event.results?.[0];
        const transcripts: string[] = [];
        if (resultList) {
          for (let i = 0; i < resultList.length; i += 1) {
            const t = resultList[i]?.transcript;
            if (t) transcripts.push(t);
          }
        }
        const bestText = transcripts[0] ?? '';
        setSpokenText(bestText);

        let bestEval: ReplyEvaluation | null = null;
        for (const t of transcripts) {
          for (const opt of question.options) {
            const ev = evaluateTranscriptAgainstOption(t, opt.text, opt.id);
            if (!bestEval || ev.ratio > bestEval.ratio) {
              bestEval = ev;
            }
          }
        }

        if (bestEval && bestEval.ratio >= 0.35) {
          setSpeechEval(bestEval);
          setSelectedId(bestEval.optionId);
          const isRightChoice = bestEval.optionId === question.correctOptionId;
          const passedSpeech = bestEval.ratio >= PASS_WORD_RATIO;

          if (isRightChoice && passedSpeech) {
            setSpeakFeedback('Chính xác! Phản xạ và phát âm rất tốt.');
            onAnswered(question.id, true);
          } else if (!isRightChoice && passedSpeech) {
            setSpeakFeedback('Bạn đọc rất rõ nhưng câu đó chưa hợp ngữ cảnh câu hỏi.');
            onAnswered(question.id, false);
          } else {
            const nextAttempts = speakAttempts + 1;
            setSpeakAttempts(nextAttempts);
            if (nextAttempts >= MAX_SPEAK_ATTEMPTS) {
              setSpeakFeedback('Đã hết 3 lần thử. Bạn nghe lại và xem từ tô đỏ nhé!');
              onAnswered(question.id, false);
            } else {
              setSpeakFeedback(
                `Chưa rõ lắm (lần ${nextAttempts}/${MAX_SPEAK_ATTEMPTS}) — bạn thử đọc lại các từ tô đỏ nhé!`,
              );
            }
          }
        } else {
          const nextAttempts = speakAttempts + 1;
          setSpeakAttempts(nextAttempts);
          if (bestEval) setSpeechEval(bestEval);
          if (nextAttempts >= MAX_SPEAK_ATTEMPTS) {
            setSpeakFeedback('Đã hết 3 lần thử Micro — bạn có thể xem đáp án hoặc qua câu tiếp.');
            onAnswered(question.id, false);
          } else {
            setSpeakFeedback(
              `Nghe chưa rõ câu nào (lần ${nextAttempts}/${MAX_SPEAK_ATTEMPTS}). Bạn bấm Micro thử lại hoặc chọn bằng tay nhé!`,
            );
          }
        }
      };

      rec.onerror = () => {
        setListening(false);
        setSpeakFeedback('Không nghe rõ âm thanh. Bạn thử lại hoặc bấm "Chọn bằng tay" nhé.');
      };
      rec.onend = () => {
        setListening(false);
      };
      rec.start();
    } catch {
      setListening(false);
      setManualMode(true);
      setSpeakFeedback('Không thể mở Micro — bạn bấm chọn đáp án bằng tay nhé!');
    }
  }

  function handleConfirmManual() {
    if (answered || !selectedId) return;
    onAnswered(question.id, selectedId === question.correctOptionId);
  }

  async function handleAskAiHint() {
    if (hintLoading || hintText) return;
    setHintLoading(true);
    try {
      const res = await pronunciationApi.getAiHint({
        drillType: 'Phản xạ hỏi–đáp theo chủ đề',
        focusSound: question.topicLabel,
        promptSummary: `Câu hỏi: "${question.questionText}". Gợi ý ngắn gọn ý câu hỏi và cấu trúc câu trả lời phù hợp, KHÔNG lộ thẳng đáp án.`,
        localHint: question.structureHintVi,
      });
      setHintText(res.hint);
      setHintSource(res.source);
    } catch {
      setHintText(question.structureHintVi);
      setHintSource('local');
    } finally {
      setHintLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Audio Question Stage with Hover/Tap Word-by-Word Tooltip (like InteractiveClozeSentence) */}
      <div
        ref={questionBoxRef}
        className="rounded-2xl border-2 border-indigo-100 bg-indigo-50/50 p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-700">
              Chủ đề: {question.topicLabel}
            </span>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
            {(['en-US', 'en-GB'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setAccent(code)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                  accent === code ? 'bg-[#1CB0F6] text-white' : 'text-slate-500'
                }`}
              >
                {code === 'en-US' ? 'US' : 'UK'}
              </button>
            ))}
          </div>
        </div>

        <p
          className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2 font-heading text-xl font-extrabold text-slate-900 sm:text-2xl"
          onMouseLeave={() => setActiveTokenIdx(null)}
        >
          <span>“</span>
          {questionTokens.map((tok, idx) => {
            if (tok.kind === 'punct' || !tok.lookupWord) {
              return <span key={`${tok.text}-${idx}`}>{tok.text}</span>;
            }
            const info = lookupMap[tok.lookupWord];
            const isOpen = activeTokenIdx === idx;
            return (
              <span key={`${tok.text}-${idx}`} className="relative inline-block">
                <button
                  type="button"
                  onMouseEnter={() => void lookupQuestionWord(idx, tok.lookupWord!)}
                  onClick={() => {
                    if (activeTokenIdx === idx) setActiveTokenIdx(null);
                    else void lookupQuestionWord(idx, tok.lookupWord!);
                  }}
                  className={`cursor-pointer rounded-md border-b-2 border-dotted border-indigo-400/80 px-0.5 transition hover:bg-indigo-100/80 hover:text-indigo-800 ${
                    isOpen ? 'bg-indigo-100 text-indigo-800' : ''
                  }`}
                >
                  {tok.text}
                </button>

                {isOpen && (
                  <div
                    role="tooltip"
                    className="duo-scene-pop absolute bottom-full left-1/2 z-30 mb-2 w-56 -translate-x-1/2 rounded-2xl border-2 border-[#84D8FF] bg-white p-3 text-left text-xs shadow-xl"
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="font-heading text-sm font-extrabold text-slate-900">
                          {tok.lookupWord}
                        </strong>
                        {info?.pos && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                            {info.pos}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label="Đóng chú thích từ"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveTokenIdx(null);
                        }}
                        className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {info?.ipa && (
                      <p className="mb-1 font-mono text-[11px] font-semibold text-slate-500">
                        {info.ipa}
                      </p>
                    )}
                    <p className="font-semibold text-slate-700">
                      {info?.loading ? 'Đang tra nghĩa...' : info?.meaning}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void play({
                          word: tok.lookupWord!,
                          audioUrl: info?.audioUrl,
                          rate: 1,
                          accent,
                        });
                      }}
                      className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-extrabold text-[#0284C7] hover:bg-sky-100"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Nghe từ</span>
                    </button>
                  </div>
                )}
              </span>
            );
          })}
          <span>”</span>
        </p>

        {answered && (
          <p className="mt-2 rounded-xl border border-indigo-200/70 bg-white/80 px-3.5 py-2 text-xs font-semibold text-indigo-900">
            <span className="mr-1.5 font-extrabold text-indigo-600">Nghĩa câu hỏi:</span>
            {question.questionVi}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => speak(question.questionText, 1)}
            className="duo-btn-blue inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            <Volume2 className="h-4 w-4" />
            <span>Nghe câu hỏi (1.0×)</span>
          </button>
          <button
            type="button"
            onClick={() => speak(question.questionText, 0.7)}
            className="duo-btn-ghost inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
          >
            <Volume2 className="h-4 w-4" />
            <span>Nghe chậm (0.7×)</span>
          </button>
        </div>
      </div>

      {/* 2 Reply Options */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {question.options.map((opt) => {
          const isRight = opt.id === question.correctOptionId;
          const isPicked = selectedId === opt.id;
          const inlineEval = speechEval?.optionId === opt.id ? speechEval : null;
          let style = 'border-[#E5E5E5] bg-white hover:border-[#1CB0F6]';
          if (answered) {
            if (isRight) style = 'border-[#58CC02] bg-[#F2FFE5] text-[#2B6C00]';
            else if (isPicked) style = 'border-[#FF4B4B] bg-rose-50 text-rose-700';
            else style = 'border-slate-200 bg-slate-50 opacity-65';
          } else if (isPicked) {
            style = 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25';
          }

          return (
            <div
              key={opt.id}
              onClick={() => {
                if (!answered && manualMode) setSelectedId(opt.id);
              }}
              role={manualMode && !answered ? 'button' : undefined}
              tabIndex={manualMode && !answered ? 0 : undefined}
              onKeyDown={(e) => {
                if (manualMode && !answered && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setSelectedId(opt.id);
                }
              }}
              className={`flex flex-col justify-between gap-2 rounded-2xl border-2 border-b-4 p-4 transition ${
                manualMode && !answered ? 'cursor-pointer' : ''
              } ${style}`}
            >
              <div className="flex items-start justify-between gap-2">
                {inlineEval ? (
                  <strong className="flex flex-wrap gap-x-1.5 font-heading text-base font-extrabold">
                    {inlineEval.words.map((w, idx) => (
                      <span
                        key={`${w.rawWord}-${idx}`}
                        className={w.status === 'miss' ? 'text-[#DC2626]' : 'text-[#15803D]'}
                      >
                        {w.rawWord}
                      </span>
                    ))}
                  </strong>
                ) : (
                  <strong className="font-heading text-base font-extrabold">{opt.text}</strong>
                )}
                <button
                  type="button"
                  aria-label={`Nghe mẫu ${opt.text}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    speak(opt.text, 1);
                  }}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-[#1899D6] hover:bg-sky-50"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                </button>
              </div>
              {answered && <span className="text-xs font-medium text-slate-600">{opt.vi}</span>}
            </div>
          );
        })}
      </div>

      {/* Controls: Mic / Manual Switch / AI Hint */}
      {!answered && !(manualMode && onSelectOption) && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-slate-100 bg-slate-50/70 p-4">
          {!manualMode ? (
            <>
              <button
                type="button"
                onClick={handleStartMic}
                disabled={listening}
                className={`flex h-18 w-18 cursor-pointer items-center justify-center rounded-full border-4 transition ${
                  listening
                    ? 'animate-pulse border-[#FF4B4B] bg-rose-500 text-white shadow-md'
                    : 'border-[#1CB0F6] bg-[#DDF4FF] text-[#0284C7] hover:scale-105'
                }`}
              >
                <Mic className="h-8 w-8" />
              </button>
              <p className="text-center text-xs font-bold text-slate-600">
                {listening
                  ? 'Đang nghe... hãy đọc to câu đáp bạn chọn!'
                  : spokenText
                    ? `Máy nghe được: "${spokenText}"`
                    : `Bấm Micro và đọc to câu trả lời đúng (tối đa ${MAX_SPEAK_ATTEMPTS} lần thử)`}
              </p>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-600">
                Bấm chọn 1 trong 2 câu trả lời ở trên rồi xác nhận.
              </span>
              <button
                type="button"
                disabled={!selectedId}
                onClick={handleConfirmManual}
                className="duo-btn-green cursor-pointer rounded-xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-45"
              >
                Xác nhận đáp án
              </button>
            </div>
          )}
        </div>
      )}

      {speakFeedback && !answered && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800">
          {speakFeedback}
        </p>
      )}

      {/* Feedback Banner */}
      {answered && (
        <div
          className={`rounded-2xl border p-4 text-sm font-semibold ${
            isCorrect
              ? 'border-[#58CC02]/50 bg-[#F2FFE5] text-[#2B6C00]'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <strong className="block font-extrabold">
            {isCorrect
              ? speakFeedback || 'Chính xác! Phản xạ rất tốt!'
              : speakFeedback || 'Chưa đúng rồi — bạn xem cấu trúc gợi ý bên dưới nhé!'}
          </strong>
          <p className="mt-1 text-xs font-medium">{question.structureHintVi}</p>
        </div>
      )}

      {/* AI Structure Hint */}
      <div className="flex flex-wrap items-center gap-3">
        {!hintText && !answered && (
          <button
            type="button"
            disabled={hintLoading}
            onClick={() => void handleAskAiHint()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-extrabold text-purple-700 transition hover:bg-purple-100 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{hintLoading ? 'Mimi đang nghĩ...' : 'Gợi ý cấu trúc từ Mimi AI'}</span>
          </button>
        )}
        {hintText && (
          <div className="w-full rounded-2xl border border-purple-200 bg-purple-50/70 px-4 py-3 text-xs font-semibold text-purple-900">
            <strong className="mr-1.5 font-extrabold">
              {hintSource === 'ai' ? '✨ Mimi AI gợi ý:' : '💡 Cấu trúc gợi ý:'}
            </strong>
            <span>{hintText}</span>
          </div>
        )}
      </div>
    </div>
  );
}
