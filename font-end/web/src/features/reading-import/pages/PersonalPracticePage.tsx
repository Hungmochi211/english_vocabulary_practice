import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  RotateCw,
  Volume2,
  Lock,
  ArrowRight,
  RefreshCcw,
  AlertTriangle,
} from 'lucide-react';
import { readingImportApi } from '../api/readingImportApi';
import type {
  PracticeSessionPayload,
  SubmitPracticeAnswerResponse,
} from '../types/readingImport.types';

interface RecordedAnswer {
  vocabId: number;
  skipped: boolean;
  countsAsCorrect: boolean;
}

export function computePracticeOutcome(
  recorded: RecordedAnswer[],
  thresholdPercent = 80,
): {
  effectiveTotal: number;
  passedCount: number;
  skippedCount: number;
  scorePercent: number | null;
  status: 'passed' | 'failed' | 'no_valid_items';
} {
  const skippedCount = recorded.filter((r) => r.skipped).length;
  const effective = recorded.filter((r) => !r.skipped);
  if (effective.length === 0) {
    return {
      effectiveTotal: 0,
      passedCount: 0,
      skippedCount,
      scorePercent: null,
      status: 'no_valid_items',
    };
  }
  const passedCount = effective.filter((r) => r.countsAsCorrect).length;
  const scorePercent = Number(((passedCount / effective.length) * 100).toFixed(2));
  return {
    effectiveTotal: effective.length,
    passedCount,
    skippedCount,
    scorePercent,
    status: scorePercent >= thresholdPercent ? 'passed' : 'failed',
  };
}

export function PersonalPracticePage() {
  const [searchParams] = useSearchParams();
  const setIdParam = Number(searchParams.get('setId') || 0);
  const chunkParam = Number(searchParams.get('chunk') || 1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PracticeSessionPayload | null>(null);

  // Stage 1: Acquisition (Flashcards)
  const [stage, setStage] = useState<'flashcard' | 'practice' | 'summary'>('flashcard');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [viewedCardIds, setViewedCardIds] = useState<number[]>([]);

  // Stage 2: Application (Exercises)
  const [qIdx, setQIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<SubmitPracticeAnswerResponse | null>(null);
  const [recorded, setRecorded] = useState<RecordedAnswer[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!setIdParam) {
          setError('Thiếu mã bộ tài liệu nhập để bắt đầu luyện tập.');
          return;
        }
        const data = await readingImportApi.createPracticeSession({
          importSetId: setIdParam,
          chunkIndex: chunkParam,
        });
        if (!active) return;
        setSession(data);
        setStage('flashcard');
        setCardIdx(0);
        setFlipped(false);
        setViewedCardIds([]);
        setQIdx(0);
        setRecorded([]);
        setLastFeedback(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không thể tải phiên học.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [setIdParam, chunkParam]);

  const flashcards = session?.flashcards ?? [];
  const questions = session?.questions ?? [];
  const currentCard = flashcards[cardIdx];
  const currentQuestion = questions[qIdx];

  const allFlashcardsViewed = useMemo(
    () => flashcards.length > 0 && viewedCardIds.length >= flashcards.length,
    [flashcards.length, viewedCardIds.length],
  );

  function markCardViewed(vocabId: number) {
    setViewedCardIds((prev) => (prev.includes(vocabId) ? prev : [...prev, vocabId]));
  }

  function handleFlipCard() {
    if (!currentCard) return;
    setFlipped((prev) => !prev);
    markCardViewed(currentCard.userReadingVocabId);
  }

  function handleNextCard() {
    if (!currentCard) return;
    markCardViewed(currentCard.userReadingVocabId);
    if (cardIdx + 1 < flashcards.length) {
      setCardIdx((i) => i + 1);
      setFlipped(false);
    }
  }

  function playFlashcardAudio(word: string, audioUrl: string | null) {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => {});
      return;
    }
    // Flashcard-only reference TTS when Oxford audioUrl is unavailable (A01)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(word);
      utter.lang = 'en-US';
      window.speechSynthesis.speak(utter);
    }
  }

  function playDictationAudio(audioUrl: string | null) {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    audio.play().catch(() => {});
  }

  function handleStartApplication() {
    if (!allFlashcardsViewed) return;
    setStage('practice');
    setQIdx(0);
    setInputValue('');
    setLastFeedback(null);
    setRecorded([]);
  }

  async function submitAnswer(answerText: string) {
    if (!currentQuestion || submitting || lastFeedback) return;
    setSubmitting(true);
    try {
      const res = await readingImportApi.submitPracticeAnswer({
        userReadingVocabId: currentQuestion.userReadingVocabId,
        exerciseType: currentQuestion.exerciseType,
        answer: answerText,
      });
      setLastFeedback(res);
      setRecorded((prev) => [
        ...prev,
        {
          vocabId: currentQuestion.userReadingVocabId,
          skipped: res.skipped,
          countsAsCorrect: res.countsAsCorrect,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi nộp đáp án.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleTextSubmit(e: FormEvent) {
    e.preventDefault();
    submitAnswer(inputValue);
  }

  function handleNextQuestion() {
    if (qIdx + 1 < questions.length) {
      setQIdx((i) => i + 1);
      setInputValue('');
      setLastFeedback(null);
    } else {
      setStage('summary');
    }
  }

  const outcome = useMemo(
    () => computePracticeOutcome(recorded, session?.passingThresholdPercent ?? 80),
    [recorded, session?.passingThresholdPercent],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl py-10 text-center text-sm font-bold text-slate-500">
        Đang chuẩn bị bài học từ vựng cá nhân...
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border-2 border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700">
        {error}
      </div>
    );
  }

  if (!session || flashcards.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border-2 border-slate-200 bg-white p-8 text-center">
        <p className="text-base font-extrabold text-slate-800">
          Bộ tài liệu này hiện không có từ vựng nào để học.
        </p>
        <Link
          to="/ai-chat?tab=library"
          className="mt-4 inline-block rounded-2xl bg-[#1CB0F6] px-5 py-2.5 text-sm font-extrabold text-white"
        >
          Quay về Thư viện Cá nhân
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-slate-900">
            Luyện tập từ vựng cá nhân
          </h1>
          <p className="text-xs font-bold text-slate-500">
            Bước 1: Nạp kiến thức (Flashcard) → Bước 2: Bài tập áp dụng (Đạt ≥ {session.passingThresholdPercent}%)
          </p>
        </div>

        <button
          type="button"
          onClick={handleStartApplication}
          disabled={!allFlashcardsViewed || stage !== 'flashcard'}
          data-testid="start-practice-btn"
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-5 py-2.5 text-sm font-extrabold text-white transition disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {!allFlashcardsViewed ? <Lock className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
          <span>
            {allFlashcardsViewed
              ? 'Bắt đầu bài tập áp dụng'
              : `Xem đủ thẻ (${viewedCardIds.length}/${flashcards.length})`}
          </span>
        </button>
      </header>

      {stage === 'flashcard' && currentCard && (
        <div className="space-y-4">
          <div
            role="button"
            tabIndex={0}
            aria-label="Lật thẻ Flashcard"
            onClick={handleFlipCard}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                handleFlipCard();
              }
            }}
            data-testid="flashcard-card"
            className="flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-[#84D8FF] bg-white p-8 text-center shadow-sm transition hover:border-[#1CB0F6]"
          >
            {!flipped ? (
              <div className="space-y-3">
                <span className="rounded-xl bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-600">
                  {currentCard.partOfSpeech}
                </span>
                <p className="font-heading text-4xl font-extrabold text-slate-900">
                  {currentCard.word}
                </p>
                {currentCard.phonetic && (
                  <p className="text-base font-bold text-slate-500">{currentCard.phonetic}</p>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playFlashcardAudio(currentCard.word, currentCard.audioUrl);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#DDF4FF] px-3 py-1.5 text-xs font-extrabold text-[#1899D6]"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Nghe phát âm</span>
                </button>
                <p className="pt-2 text-xs font-semibold text-slate-400">
                  Bấm vào thẻ hoặc nhấn Space để xem nghĩa & ghi chú
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-2xl font-extrabold text-[#1899D6]">
                  {currentCard.vietnameseMeaning}
                </p>
                {currentCard.userNote && (
                  <p className="rounded-2xl bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900">
                    Ghi chú của bạn: {currentCard.userNote}
                  </p>
                )}
                {currentCard.contextSentence && (
                  <p className="text-sm font-medium italic text-slate-600">
                    &ldquo;{currentCard.contextSentence}&rdquo;
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-slate-600">
              Thẻ {cardIdx + 1} / {flashcards.length}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleFlipCard}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
              >
                <RotateCw className="h-4 w-4" />
                <span>Lật thẻ</span>
              </button>
              {cardIdx + 1 < flashcards.length && (
                <button
                  type="button"
                  onClick={handleNextCard}
                  className="cursor-pointer rounded-2xl bg-[#1CB0F6] px-5 py-2 text-sm font-extrabold text-white"
                >
                  Thẻ tiếp theo
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {stage === 'practice' && currentQuestion && (
        <div className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-slate-500">
            <span>
              Câu {qIdx + 1} / {questions.length} ·{' '}
              {currentQuestion.exerciseType === 'multiple_choice'
                ? 'Trắc nghiệm'
                : currentQuestion.exerciseType === 'dictation'
                  ? 'Nghe chép chính tả'
                  : 'Gõ từ vựng'}
            </span>
            <span>{currentQuestion.partOfSpeech}</span>
          </div>

          <p className="font-heading text-2xl font-extrabold text-slate-900">
            {currentQuestion.prompt}
          </p>

          {currentQuestion.exerciseType === 'dictation' && currentQuestion.audioUrl && (
            <button
              type="button"
              onClick={() => playDictationAudio(currentQuestion.audioUrl)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-[#DDF4FF] px-4 py-2 text-sm font-extrabold text-[#1899D6]"
            >
              <Volume2 className="h-4 w-4" />
              <span>Phát âm thanh</span>
            </button>
          )}

          {currentQuestion.exerciseType === 'multiple_choice' && currentQuestion.options ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {currentQuestion.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(lastFeedback) || submitting}
                  onClick={() => submitAnswer(opt)}
                  className="cursor-pointer rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-left text-sm font-extrabold text-slate-800 transition hover:border-[#1CB0F6] hover:bg-[#DDF4FF]/30 disabled:opacity-60"
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <form onSubmit={handleTextSubmit} className="space-y-3">
              <input
                type="text"
                aria-label="Nhập câu trả lời"
                value={inputValue}
                disabled={Boolean(lastFeedback) || submitting}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Nhập từ tiếng Anh..."
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-base font-bold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
              />
              {!lastFeedback && (
                <button
                  type="submit"
                  disabled={!inputValue.trim() || submitting}
                  className="cursor-pointer rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-6 py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
                >
                  Kiểm tra
                </button>
              )}
            </form>
          )}

          {lastFeedback && (
            <div
              role="status"
              className={`rounded-2xl border-2 p-4 text-sm font-bold ${
                lastFeedback.skipped
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : lastFeedback.countsAsCorrect
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <p>{lastFeedback.feedbackMessage}</p>
              <button
                type="button"
                onClick={handleNextQuestion}
                className="mt-3 cursor-pointer rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white"
              >
                {qIdx + 1 < questions.length ? 'Câu tiếp theo' : 'Xem kết quả bài học'}
              </button>
            </div>
          )}
        </div>
      )}

      {stage === 'summary' && (
        <div
          data-testid="practice-summary"
          className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-8 text-center shadow-sm"
        >
          {outcome.status === 'no_valid_items' ? (
            <>
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="font-heading text-xl font-extrabold text-slate-900">
                Không còn từ hợp lệ trong bài học này
              </h2>
              <p className="text-sm font-semibold text-slate-600">
                Toàn bộ {outcome.skippedCount} câu hỏi trong phiên đã bị bỏ qua do từ bị xóa khỏi thư viện.
              </p>
            </>
          ) : outcome.status === 'passed' ? (
            <>
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
              <h2 className="font-heading text-2xl font-extrabold text-emerald-700">
                Đạt bài học ({outcome.scorePercent}%)
              </h2>
              <p className="text-sm font-bold text-slate-600">
                Đúng/Gần đúng {outcome.passedCount}/{outcome.effectiveTotal} câu hợp lệ (ngưỡng đạt ≥ {session.passingThresholdPercent}%). Lịch ôn SM-2 đã được cập nhật.
              </p>
            </>
          ) : (
            <>
              <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
              <h2 className="font-heading text-2xl font-extrabold text-amber-700">
                Chưa đạt ({outcome.scorePercent}%)
              </h2>
              <p className="text-sm font-bold text-slate-600">
                Đúng/Gần đúng {outcome.passedCount}/{outcome.effectiveTotal} câu hợp lệ. Cần đạt tối thiểu {session.passingThresholdPercent}% để qua bài.
              </p>
              <button
                type="button"
                onClick={handleStartApplication}
                className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-6 py-2.5 text-sm font-extrabold text-white"
              >
                <RefreshCcw className="h-4 w-4" />
                <span>Luyện lại bài tập áp dụng</span>
              </button>
            </>
          )}

          <div className="pt-2">
            <Link
              to="/ai-chat?tab=library"
              className="inline-block rounded-2xl border-2 border-slate-200 px-5 py-2.5 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
            >
              Về Thư viện Cá nhân
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
