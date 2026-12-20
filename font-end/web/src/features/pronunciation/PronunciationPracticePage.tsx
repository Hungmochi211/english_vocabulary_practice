import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { PracticeActionDock } from '@/components/common/PracticeActionDock';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';
import { MimiMascot } from '@/components/common/MimiMascot';
import { pronunciationProgressAdapter } from '@/features/pronunciation/ipaData';
import {
  buildMixedPronunciationSession,
  masteredQuestionsAdapter,
  type MixedPronunciationQuestion,
} from '@/features/pronunciation/pronunciationDrills';
import {
  pronunciationApi,
  type SoundOutcomePayload,
} from '@/services/api/pronunciation.api';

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

const MAX_SPEAK_ATTEMPTS = 3;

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

function evaluateSpeechMatch(
  alternatives: string[],
  targetWord: string,
): { matched: boolean; quality: 'exact' | 'close' | 'miss'; bestTranscript: string } {
  const target = targetWord.toLowerCase().trim();
  const cleaned = alternatives.map((t) => t.toLowerCase().trim().replace(/[.,!?]/g, '')).filter(Boolean);
  const bestTranscript = alternatives[0] ?? '';

  for (const cand of cleaned) {
    if (cand === target || cand.split(/\s+/).includes(target)) {
      return { matched: true, quality: 'exact', bestTranscript: cand };
    }
  }

  for (const cand of cleaned) {
    const tokens = cand.split(/\s+/);
    for (const token of [...tokens, cand]) {
      if (!token) continue;
      const dist = levenshtein(token, target);
      const maxLen = Math.max(token.length, target.length, 1);
      const similarity = 1 - dist / maxLen;
      const maxDist = target.length <= 4 ? 1 : 2;
      if (dist <= maxDist || similarity >= 0.72) {
        return { matched: true, quality: 'close', bestTranscript: cand };
      }
    }
  }

  return { matched: false, quality: 'miss', bestTranscript };
}

export function PronunciationPracticePage() {
  const [searchParams] = useSearchParams();
  const initialPairId = searchParams.get('pair');
  const queryClient = useQueryClient();
  const { play } = useVocabularyAudio();

  const [accent, setAccent] = useState<AccentCode>('en-US');
  const [questions, setQuestions] = useState<MixedPronunciationQuestion[]>(() =>
    buildMixedPronunciationSession(initialPairId),
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [isCurrentCorrect, setIsCurrentCorrect] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [outcomes, setOutcomes] = useState<SoundOutcomePayload[]>([]);

  // Speaking state
  const [listening, setListening] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState<string | null>(null);
  const [speakAttempts, setSpeakAttempts] = useState(0);
  const [speakQuality, setSpeakQuality] = useState<'exact' | 'close' | 'miss' | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // AI Hint state
  const [hintLoading, setHintLoading] = useState(false);
  const [hintText, setHintText] = useState<string | null>(null);
  const [hintSource, setHintSource] = useState<'ai' | 'local' | null>(null);

  // Summary persistence state
  const [savedXp, setSavedXp] = useState<number | null>(null);
  const submittedRef = useRef(false);

  const currentQuestion = questions[roundIdx];
  const isFinished = roundIdx >= questions.length;

  const speak = useCallback(
    (text: string, rate: 1 | 0.7 = 1) => {
      void play({ word: text, rate, accent });
    },
    [accent, play],
  );

  // Auto-play audio on new listening round
  useEffect(() => {
    setHintText(null);
    setHintSource(null);
    setSpokenTranscript(null);
    setSpeakAttempts(0);
    setSpeakQuality(null);
    setListening(false);
    if (!currentQuestion) return;
    if (currentQuestion.kind === 'odd_one_out') return;
    const timer = window.setTimeout(() => speak(currentQuestion.audioText, 1), 200);
    return () => window.clearTimeout(timer);
  }, [currentQuestion, speak]);

  // Persist completed session to PostgreSQL once
  useEffect(() => {
    if (!isFinished || submittedRef.current) return;
    submittedRef.current = true;
    void pronunciationApi
      .submitAttempt({
        mode: 'mixed_5_modes',
        correctCount,
        totalQuestions: questions.length,
        outcomes,
      })
      .then((res) => {
        setSavedXp(res.attempt.xpEarned);
        void queryClient.invalidateQueries({ queryKey: ['pronunciation', 'progress'] });
        void queryClient.invalidateQueries({ queryKey: ['stats', 'overview'] });
        void queryClient.invalidateQueries({ queryKey: ['stats', 'leaderboard'] });
        void queryClient.invalidateQueries({ queryKey: ['leaderboard', 'weekly'] });
      })
      .catch(() => {
        setSavedXp(correctCount * 10);
      });
  }, [correctCount, isFinished, outcomes, queryClient, questions.length]);

  function recordOutcome(question: MixedPronunciationQuestion, correct: boolean) {
    const entries: SoundOutcomePayload[] = question.soundIds.map((soundId) => ({
      soundId,
      correct,
    }));
    setOutcomes((prev) => [...prev, ...entries]);
    const delta = correct ? 5 : -10;
    for (const soundId of question.soundIds) {
      pronunciationProgressAdapter.addProgress(soundId, delta);
    }
    if (correct) {
      setCorrectCount((c) => c + 1);
      masteredQuestionsAdapter.markCorrect(question.id);
    }
  }

  function handlePickOption(optionId: string) {
    if (pickedId !== null || !currentQuestion) return;
    setSelectedId(optionId);
  }

  function handleConfirmAnswer() {
    if (pickedId !== null || !selectedId || !currentQuestion) return;
    const correct = selectedId === currentQuestion.correctOptionId;
    setPickedId(selectedId);
    setIsCurrentCorrect(correct);
    recordOutcome(currentQuestion, correct);
  }

  function handleStartMic() {
    if (!currentQuestion?.targetSpeechWord) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpokenTranscript('Trình duyệt này chưa hỗ trợ nhận diện giọng nói.');
      return;
    }

    try {
      const rec = new Ctor();
      recognitionRef.current = rec;
      rec.lang = accent;
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      setListening(true);
      setSpokenTranscript(null);

      rec.onresult = (event) => {
        const resultList = event.results?.[0];
        const alternatives: string[] = [];
        if (resultList) {
          for (let i = 0; i < resultList.length; i += 1) {
            const alt = resultList[i]?.transcript;
            if (alt) alternatives.push(alt);
          }
        }
        const evalRes = evaluateSpeechMatch(alternatives, currentQuestion.targetSpeechWord!);
        setSpokenTranscript(evalRes.bestTranscript);
        setSpeakQuality(evalRes.quality);

        if (evalRes.matched) {
          setPickedId('spoken');
          setIsCurrentCorrect(true);
          recordOutcome(currentQuestion, true);
        } else {
          const nextAttempts = speakAttempts + 1;
          setSpeakAttempts(nextAttempts);
          if (nextAttempts >= MAX_SPEAK_ATTEMPTS) {
            setPickedId('spoken');
            setIsCurrentCorrect(false);
            recordOutcome(currentQuestion, false);
          }
        }
      };
      rec.onerror = () => {
        setListening(false);
        setSpokenTranscript('Không nghe rõ âm thanh. Bạn thử đọc lại hoặc bỏ qua nhé.');
      };
      rec.onend = () => {
        setListening(false);
      };
      rec.start();
    } catch {
      setListening(false);
      setSpokenTranscript('Không thể mở micro trên thiết bị này.');
    }
  }

  function handleSkipSpeaking() {
    if (!currentQuestion) return;
    recognitionRef.current?.stop();
    setListening(false);
    setPickedId('skipped');
    setIsCurrentCorrect(true);
    setOutcomes((prev) => [...prev]);
    handleNext();
  }

  async function handleAskAiHint() {
    if (!currentQuestion || hintLoading || hintText) return;
    setHintLoading(true);
    try {
      const res = await pronunciationApi.getAiHint({
        drillType: currentQuestion.badgeLabel,
        promptSummary: currentQuestion.aiPromptSummary,
        focusSound: currentQuestion.focusSound,
        localHint: currentQuestion.hintVi,
      });
      setHintText(res.hint);
      setHintSource(res.source);
    } catch {
      setHintText(currentQuestion.hintVi);
      setHintSource('local');
    } finally {
      setHintLoading(false);
    }
  }

  function handleNext() {
    setRoundIdx((i) => i + 1);
    setSelectedId(null);
    setPickedId(null);
    setIsCurrentCorrect(null);
  }

  function handleRestart() {
    const recentIds = questions.map((q) => q.id);
    submittedRef.current = false;
    setSavedXp(null);
    setQuestions(buildMixedPronunciationSession(null, recentIds));
    setRoundIdx(0);
    setSelectedId(null);
    setPickedId(null);
    setIsCurrentCorrect(null);
    setCorrectCount(0);
    setOutcomes([]);
  }

  const progressPct =
    questions.length > 0
      ? Math.round((Math.min(roundIdx + 1, questions.length) / questions.length) * 100)
      : 0;

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-white pb-12">
      <div className="mx-auto max-w-4xl space-y-6 px-4 pb-36 pt-6 sm:px-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/pronunciation"
            className="duo-btn-ghost inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Phát âm</span>
          </Link>

          <div className="inline-flex rounded-xl border-2 border-slate-200 bg-slate-50 p-1">
            {(['en-US', 'en-GB'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setAccent(code)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                  accent === code
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {code === 'en-US' ? 'Giọng US' : 'Giọng UK'}
              </button>
            ))}
          </div>
        </div>

        {/* Progress Bar */}
        {!isFinished && (
          <div className="flex items-center gap-4">
            <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#1CB0F6] transition-all duration-300"
                style={{ width: `${Math.max(progressPct, 6)}%` }}
              />
            </div>
            <span className="shrink-0 text-sm font-extrabold text-slate-600">
              Câu {roundIdx + 1} / {questions.length}
            </span>
          </div>
        )}

        {/* Finished Screen */}
        {isFinished ? (
          <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-8 text-center sm:p-10">
            <div className="duo-hero-float mx-auto w-fit">
              <MimiMascot
                mood={correctCount >= 4 ? 'trophy' : 'cheer'}
                size={112}
                alt="Mèo Mimi chúc mừng hoàn thành luyện phát âm"
              />
            </div>
            <h1 className="mt-4 font-heading text-3xl font-extrabold text-slate-900 sm:text-4xl">
              Hoàn thành phiên luyện tổng hợp!
            </h1>
            <p className="mt-2 font-heading text-5xl font-extrabold text-[#1CB0F6]">
              {correctCount}/{questions.length}
            </p>
            {savedXp !== null && (
              <p className="mt-3 inline-flex rounded-full border border-amber-200 bg-amber-50 px-4 py-1 text-sm font-extrabold text-[#B45309]">
                +{savedXp} XP • Đã lưu tiến độ vào hệ thống
              </p>
            )}
            <p className="mx-auto mt-3 max-w-md text-sm font-medium text-slate-600 sm:text-base">
              Bảng IPA đã được cập nhật (đúng +5%, sai -10% cho từng âm liên quan).
            </p>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="duo-btn-orange inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold"
              >
                <RotateCcw className="h-4.5 w-4.5" />
                <span>Luyện tiếp vòng mới</span>
              </button>
              <Link
                to="/pronunciation"
                className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold"
              >
                <span>Về trang Phát âm</span>
              </Link>
            </div>
          </section>
        ) : currentQuestion ? (
          <section
            key={`${currentQuestion.id}-${roundIdx}`}
            className="duo-scene-pop rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:p-8"
          >
            {/* Question Header */}
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-100 pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-700">
                    {currentQuestion.badgeLabel}
                  </span>
                  <span className="inline-flex rounded-full bg-sky-100 px-3 py-1 font-mono text-xs font-extrabold text-[#0284C7]">
                    {currentQuestion.focusSound}
                  </span>
                </div>
                <h1 className="mt-2.5 font-heading text-2xl font-extrabold text-slate-900">
                  {currentQuestion.title}
                </h1>
              </div>

              <MimiMascot
                mood={
                  isCurrentCorrect === null
                    ? 'listen'
                    : isCurrentCorrect
                      ? 'cheer'
                      : 'think'
                }
                size={66}
                alt="Mèo Mimi đồng hành luyện nghe"
                className="shrink-0"
              />
            </div>

            {/* Mode-Specific Prompt Stage */}
            {currentQuestion.kind === 'context_pair' && currentQuestion.contextSentence && (
              <p className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3.5 text-center font-heading text-lg font-extrabold text-slate-800">
                “{currentQuestion.contextSentence}”
              </p>
            )}

            {currentQuestion.kind === 'missing_ipa' && currentQuestion.displayMask && (
              <div className="mb-4 flex justify-center">
                <span className="rounded-2xl border-2 border-dashed border-[#1CB0F6] bg-sky-50 px-8 py-4 font-mono text-3xl font-extrabold tracking-widest text-[#0284C7]">
                  {currentQuestion.displayMask}
                </span>
              </div>
            )}

            {/* Audio Controls */}
            {currentQuestion.kind !== 'odd_one_out' && (
              <div className="mb-6 flex flex-wrap items-center justify-center gap-3 rounded-2xl border-2 border-sky-100 bg-sky-50/60 px-6 py-6">
                <button
                  type="button"
                  onClick={() => speak(currentQuestion.audioText, 1)}
                  className="duo-btn-blue inline-flex cursor-pointer items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
                >
                  <Volume2 className="h-5 w-5" />
                  <span>Nghe chuẩn (1.0×)</span>
                </button>
                <button
                  type="button"
                  onClick={() => speak(currentQuestion.audioText, 0.7)}
                  className="duo-btn-ghost inline-flex cursor-pointer items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
                >
                  <Volume2 className="h-4.5 w-4.5" />
                  <span>Nghe chậm (0.7×)</span>
                </button>
              </div>
            )}

            {/* Speaking Challenge UI */}
            {currentQuestion.kind === 'speaking_check' ? (
              <div className="flex flex-col items-center gap-4 py-4">
                <button
                  type="button"
                  onClick={handleStartMic}
                  disabled={listening || pickedId !== null}
                  className={`flex h-24 w-24 cursor-pointer items-center justify-center rounded-full border-4 transition ${
                    listening
                      ? 'animate-pulse border-[#FF4B4B] bg-rose-500 text-white shadow-lg'
                      : 'border-[#1CB0F6] bg-[#DDF4FF] text-[#0284C7] hover:scale-105'
                  } disabled:opacity-70`}
                >
                  {listening ? <Mic className="h-10 w-10" /> : <Mic className="h-10 w-10" />}
                </button>
                <p className="text-center text-sm font-bold text-slate-600">
                  {listening
                    ? 'Đang lắng nghe... hãy đọc rõ từ trên!'
                    : spokenTranscript
                      ? `Máy nghe được: "${spokenTranscript}"`
                      : `Nhấn vào Micro và đọc từ mẫu (tối đa ${MAX_SPEAK_ATTEMPTS} lần thử)`}
                </p>

                {!listening && pickedId === null && speakQuality === 'miss' && speakAttempts > 0 && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">
                    Chưa khớp lắm (lần {speakAttempts}/{MAX_SPEAK_ATTEMPTS}) — bạn bấm Micro thử đọc lại nhé!
                  </p>
                )}

                {!listening && pickedId === 'spoken' && speakQuality === 'close' && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800">
                    Phát âm gần đúng — chấp nhận đạt yêu cầu!
                  </p>
                )}

                {pickedId === null && (
                  <button
                    type="button"
                    onClick={handleSkipSpeaking}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Không dùng được micro → Bỏ qua</span>
                  </button>
                )}
              </div>
            ) : (
              /* Answer Options Grid */
              <div
                className={`grid gap-3.5 ${
                  currentQuestion.options.length === 4
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2'
                }`}
              >
                {currentQuestion.options.map((opt) => {
                  const isCorrect = opt.id === currentQuestion.correctOptionId;
                  const isPicked = pickedId === opt.id;
                  const isSelected = pickedId === null && selectedId === opt.id;
                  let cardStyle =
                    'border-[#E5E5E5] bg-white hover:border-[#1CB0F6] hover:bg-sky-50/40';
                  if (pickedId !== null) {
                    if (isCorrect) {
                      cardStyle = 'border-[#58CC02] bg-[#F2FFE5] text-[#2B6C00]';
                    } else if (isPicked) {
                      cardStyle = 'border-[#FF4B4B] bg-rose-50 text-rose-700';
                    } else {
                      cardStyle = 'border-slate-200 bg-slate-50 opacity-60';
                    }
                  } else if (isSelected) {
                    cardStyle = 'border-[#1CB0F6] bg-[#DDF4FF]/60 ring-2 ring-[#1CB0F6]/25';
                  }

                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border-2 border-b-4 px-5 py-4 transition ${cardStyle}`}
                    >
                      <button
                        type="button"
                        disabled={pickedId !== null}
                        onClick={() => handlePickOption(opt.id)}
                        className="flex min-w-0 flex-1 cursor-pointer flex-col items-start text-left"
                      >
                        <strong
                          className={`font-heading font-extrabold ${
                            currentQuestion.kind === 'missing_ipa'
                              ? 'font-mono text-2xl'
                              : 'text-xl'
                          }`}
                        >
                          {opt.label}
                        </strong>
                        {(pickedId !== null || currentQuestion.kind !== 'odd_one_out') &&
                          opt.sublabel && (
                            <span className="mt-0.5 font-mono text-xs font-bold text-slate-500">
                              {opt.sublabel}
                            </span>
                          )}
                        {opt.meaning && (
                          <span className="mt-0.5 text-xs font-medium text-slate-500">
                            {opt.meaning}
                          </span>
                        )}
                      </button>

                      {opt.speakText && (
                        <button
                          type="button"
                          aria-label={`Nghe ${opt.label}`}
                          onClick={() => speak(opt.speakText!, 1)}
                          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1899D6] hover:bg-sky-50"
                        >
                          <Volume2 className="h-4.5 w-4.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* AI Hint Box (above Check Answer button) */}
            {hintText && (
              <div className="mt-5 w-full rounded-2xl border border-purple-200 bg-purple-50/70 px-4 py-3 text-xs font-semibold text-purple-900">
                <strong className="mr-1.5 font-extrabold">
                  {hintSource === 'ai' ? '✨ Mimi AI gợi ý:' : '💡 Mẹo nhỏ:'}
                </strong>
                <span>{hintText}</span>
              </div>
            )}

            {/* Small AI Hint Row */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                {!hintText && pickedId === null && (
                  <button
                    type="button"
                    disabled={hintLoading}
                    onClick={() => void handleAskAiHint()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-extrabold text-purple-700 transition hover:bg-purple-100 disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{hintLoading ? 'Mimi đang nghĩ...' : 'Gợi ý nhỏ từ Mimi AI'}</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : null}
      {/* Shared LexiTag bottom feedback & action dock (locked + centered in main column) */}
      {!isFinished && currentQuestion && (
        <PracticeActionDock
          insideAppShell
          state={pickedId === null ? 'idle' : isCurrentCorrect ? 'correct' : 'wrong'}
          title={
            pickedId !== null
              ? isCurrentCorrect
                ? 'Chính xác!'
                : (() => {
                    const rightOpt = currentQuestion.options.find(
                      (o) => o.id === currentQuestion.correctOptionId,
                    );
                    return rightOpt
                      ? `Đáp án đúng: ${rightOpt.label}`
                      : currentQuestion.targetSpeechWord
                        ? `Từ cần đọc: ${currentQuestion.targetSpeechWord}`
                        : 'Chưa đúng rồi!';
                  })()
              : currentQuestion.kind === 'speaking_check'
                ? 'Bấm Micro để đọc to từ trên nhé.'
                : 'Chọn đáp án rồi bấm Kiểm tra đáp án.'
          }
          subtitle={pickedId !== null ? currentQuestion.hintVi : undefined}
          isChecked={pickedId !== null}
          onSkip={() => {
            setPickedId('__skipped__');
            setIsCurrentCorrect(false);
            recordOutcome(currentQuestion, false);
          }}
          showCheckButton={currentQuestion.kind !== 'speaking_check'}
          canCheck={Boolean(selectedId)}
          onCheck={handleConfirmAnswer}
          isLastStep={false}
          onNext={handleNext}
          nextLabel={roundIdx < questions.length - 1 ? 'Tiếp tục' : 'Xem kết quả'}
        />
      )}
      </div>
    </div>
  );
}
