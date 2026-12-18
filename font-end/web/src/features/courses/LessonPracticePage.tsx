import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react';
import { learningApi } from '@/services/api/learning.api';
import { ApiError } from '@/services/api/httpClient';
import { invalidateLearningCaches } from '@/app/queryClient';
import { clampResponseTimeMs } from '@/utils/formatters';
import { getGradingFeedbackMeta } from '@/utils/gradingFeedback';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { DuoBoltIcon, DuoCheckCircleIcon } from '@/components/common/DuoIcons';
import { MimiMascot, type MimiMood } from '@/components/common/MimiMascot';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { historyAdapter } from '@/services/adapters/history.adapter';
import { notificationsAdapter } from '@/services/adapters/notifications.adapter';
import type {
  PracticeMode,
  QuizAnswerSubmission,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@/types/models';

function getPracticeModeMeta(mode: PracticeMode): {
  badge: string;
  headline: string;
  mood: MimiMood;
} {
  if (mode === 'dictation') {
    return {
      badge: 'Nghe & gõ lại',
      headline: 'Nghe kỹ rồi gõ lại từ tiếng Anh nhé!',
      mood: 'listen',
    };
  }
  if (mode === 'multiple_choice') {
    return {
      badge: 'Chọn đáp án đúng',
      headline: 'Chọn nghĩa tiếng Việt đúng của từ này',
      mood: 'think',
    };
  }
  return {
    badge: 'Gõ từ tiếng Anh',
    headline: 'Nhìn nghĩa rồi gõ từ tiếng Anh tương ứng',
    mood: 'type',
  };
}

export function LessonPracticePage() {
  const { lessonId: rawLessonId } = useParams();
  const lessonId = Number(rawLessonId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [attempt, setAttempt] = useState<QuizAttemptStart | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ code?: string; message: string } | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [responseTimes, setResponseTimes] = useState<Record<number, number>>({});
  const questionStartRef = useRef<number>(Date.now());
  const sessionStartRef = useRef<number>(Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<QuizSubmitResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const startAttempt = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSubmitResult(null);
    setSubmitError(null);
    setAlreadySubmitted(false);
    setCurrentIndex(0);
    setAnswers({});
    setResponseTimes({});
    try {
      const started = await learningApi.startLessonPractice(lessonId);
      setAttempt(started);
      const now = Date.now();
      questionStartRef.current = now;
      sessionStartRef.current = now;
    } catch (err) {
      if (err instanceof ApiError) {
        setLoadError({ code: err.code, message: err.message });
      } else {
        setLoadError({ message: 'Không thể khởi tạo bài thực hành. Vui lòng thử lại.' });
      }
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    if (Number.isFinite(lessonId) && lessonId > 0) {
      void startAttempt();
    } else {
      setLoading(false);
      setLoadError({ code: 'INVALID_LESSON_ID', message: 'Mã bài học không hợp lệ.' });
    }
  }, [lessonId, startAttempt]);

  const questions = attempt?.questions ?? [];
  const currentQuestion = questions[currentIndex];

  function recordCurrentTime(): Record<number, number> {
    if (!currentQuestion) return responseTimes;
    const elapsed = clampResponseTimeMs(Date.now() - questionStartRef.current);
    const updated = {
      ...responseTimes,
      [currentQuestion.vocabularyId]: (responseTimes[currentQuestion.vocabularyId] ?? 0) + elapsed,
    };
    setResponseTimes(updated);
    questionStartRef.current = Date.now();
    return updated;
  }

  function handleNextQuestion() {
    recordCurrentTime();
    setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
  }

  async function handleSubmit() {
    if (!attempt || submitting || alreadySubmitted) return;
    const latestTimes = recordCurrentTime();
    setSubmitting(true);
    setSubmitError(null);

    const payload: QuizAnswerSubmission[] = attempt.questions.map((q) => ({
      vocabularyId: q.vocabularyId,
      userAnswer: answers[q.vocabularyId]?.trim().slice(0, 100) || null,
      responseTimeMs: clampResponseTimeMs(latestTimes[q.vocabularyId] ?? 1000),
    }));

    try {
      const result = await learningApi.submitAttempt(attempt.attemptId, payload);
      setSubmitResult(result);
      await invalidateLearningCaches(queryClient);
      const elapsedSec = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));
      const formattedDuration = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
      historyAdapter.record({
        attemptId: result.attemptId ?? undefined,
        type: 'typing',
        title: `Thực hành — Bài #${lessonId}`,
        correct: result.correctCount,
        total: result.totalQuestions,
        accuracy: result.scorePercent,
        xp: result.xpEarned,
        duration: formattedDuration,
        words: result.results.map((r) => ({
          vocabularyId: r.vocabularyId,
          word: r.word,
          phonetic: r.phonetic,
          meaning: r.vietnameseMeaning,
          ok: r.gradingStatus === 'exact',
        })),
      });
      const syncedNotifs = await notificationsAdapter.syncFromServer();
      if (syncedNotifs.length === 0) {
        notificationsAdapter.push({
          title: result.passed ? 'Hoàn thành xuất sắc!' : 'Hoàn tất bài thực hành',
          body: result.passed
            ? `Bạn đạt ${result.scorePercent}% (+${result.xpEarned} XP) và mở khóa bài kế tiếp.`
            : `Bạn đạt ${result.scorePercent}%. Ôn lại các từ sai để vượt ngưỡng 80% nhé.`,
          icon: 'trophy',
          tone: result.passed ? 'green' : 'amber',
          targetRoute: '/history',
        });
      }
      showToast(
        result.passed
          ? `Xuất sắc! Đạt ${result.scorePercent}% (+${result.xpEarned} XP)`
          : `Đạt ${result.scorePercent}%. Ôn lại các từ sai và thử lại nhé!`,
        result.passed ? 'success' : 'info',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ATTEMPT_ALREADY_SUBMITTED') {
        setAlreadySubmitted(true);
        setSubmitError(err.message);
      } else if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Không thể nộp bài lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <Skeleton className="h-10 w-72 rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-3xl" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        <ErrorRetryBox message={loadError.message} onRetry={() => void startAttempt()} />
        {(loadError.code === 'ACQUISITION_REQUIRED' ||
          loadError.code === 'ACQUISITION_INCOMPLETE' ||
          loadError.code === 'LESSON_LOCKED') && (
          <div className="text-center">
            <Link
              to={`/courses/${lessonId}/study`}
              className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay về Bước 1 để mở đủ thẻ</span>
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (submitResult) {
    const missedResults = submitResult.results.filter((r) => r.gradingStatus !== 'exact');
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <section
          className={`rounded-3xl border-2 border-b-4 p-7 text-center sm:p-10 ${
            submitResult.passed
              ? 'border-emerald-300 bg-gradient-to-b from-emerald-50/90 to-white'
              : 'border-amber-300 bg-gradient-to-b from-amber-50/90 to-white'
          }`}
        >
          <div className="duo-hero-float mx-auto w-fit">
            <MimiMascot
              mood={submitResult.passed ? 'trophy' : 'retry'}
              size={112}
              alt={submitResult.passed ? 'Mèo Mimi chúc mừng hoàn thành' : 'Mèo Mimi động viên thử lại'}
            />
          </div>

          <h1 className="mt-4 font-heading text-3xl font-extrabold text-slate-900 sm:text-4xl">
            {submitResult.passed ? 'Hoàn thành xuất sắc!' : 'Chưa đạt ngưỡng 80%'}
          </h1>

          <p className="mt-2 font-heading text-5xl font-extrabold text-slate-900">
            {submitResult.scorePercent}%
          </p>

          <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 text-base font-bold text-slate-700">
            <span>
              Đúng hoàn toàn {submitResult.correctCount}/{submitResult.totalQuestions} câu
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl border-2 border-yellow-300 bg-yellow-50 px-3 py-1 text-sm font-extrabold text-amber-900">
              <DuoBoltIcon size={16} />
              <span>+{submitResult.xpEarned} XP</span>
            </span>
          </p>

          {submitResult.nextLessonUnlockedId && (
            <div className="mt-4 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border-2 border-emerald-300 bg-white px-4 py-2 text-sm font-extrabold text-emerald-800">
                <DuoCheckCircleIcon size={18} />
                <span>Đã mở khóa bài học kế tiếp trên Lộ trình!</span>
              </div>
            </div>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {!submitResult.passed && (
              <button
                type="button"
                onClick={() => void startAttempt()}
                className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
              >
                <RefreshCw className="h-4.5 w-4.5" />
                <span>Làm lại bài thực hành</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/courses')}
              className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
              <span>Quay lại Lộ trình</span>
            </button>
          </div>
        </section>

        {/* Detailed Graded Word Breakdown */}
        <section className="rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:p-7">
          <h2 className="font-heading text-xl font-extrabold text-slate-900">
            Chi tiết chấm điểm ({missedResults.length > 0 ? `${missedResults.length} từ cần chú ý` : 'Hoàn hảo'})
          </h2>
          <div className="mt-4 divide-y divide-slate-100">
            {submitResult.results.map((item) => {
              const meta = getGradingFeedbackMeta(item.gradingStatus);
              return (
                <div
                  key={item.vocabularyId}
                  className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <strong className="font-heading text-lg font-extrabold text-slate-900">
                        {item.word}
                      </strong>
                      {item.phonetic && (
                        <span className="font-mono text-sm text-slate-500">{item.phonetic}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Câu trả lời của bạn: <strong>{item.userAnswer || '(Bỏ trống)'}</strong> —{' '}
                      {item.feedbackMessage}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border-2 px-3.5 py-1 text-xs font-extrabold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  const progressPct =
    questions.length > 0 ? Math.round(((currentIndex + 1) / questions.length) * 100) : 0;
  const modeMeta = currentQuestion ? getPracticeModeMeta(currentQuestion.practiceMode) : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      {/* Accessible heading contract */}
      <h1 className="sr-only">Thực hành Bước 2</h1>

      {/* Top Duolingo Progress Bar */}
      <div className="flex items-center gap-4">
        <Link
          to={`/courses/${lessonId}/study`}
          className="duo-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Xem lại thẻ</span>
        </Link>

        <div className="flex-1">
          <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
            <div
              className="duo-progress-bar h-full rounded-full bg-[#58CC02] transition-all duration-300"
              style={{ width: `${Math.max(progressPct, 5)}%` }}
            />
          </div>
        </div>

        <span className="shrink-0 rounded-2xl border-2 border-amber-200 bg-amber-50 px-3.5 py-1.5 text-sm font-extrabold text-[#D97706]">
          Câu {currentIndex + 1} / {questions.length}
        </span>
      </div>

      {submitError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-200 bg-rose-50 px-5 py-3.5 text-sm font-bold text-rose-800"
        >
          <span>{submitError}</span>
          {alreadySubmitted && (
            <button
              type="button"
              onClick={() => void startAttempt()}
              className="duo-btn-orange inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Bắt đầu lượt thực hành mới</span>
            </button>
          )}
        </div>
      )}

      {currentQuestion && modeMeta && (
        <section
          key={`${currentIndex}-${currentQuestion.vocabularyId}`}
          className="duo-scene-pop rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:p-9"
        >
          {/* Mimi Companion Prompt Header */}
          <div className="flex items-center justify-between gap-4 border-b-2 border-slate-100 pb-5">
            <div className="flex items-center gap-4">
              <div className="duo-hero-float shrink-0">
                <MimiMascot
                  mood={modeMeta.mood}
                  size={74}
                  alt="Mèo Mimi đồng hành bài thực hành"
                />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-sky-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#0284C7]">
                    {modeMeta.badge}
                  </span>
                  {currentQuestion.prompt.partOfSpeech && (
                    <span className="rounded-xl border-2 border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-extrabold text-slate-600">
                      ({currentQuestion.prompt.partOfSpeech})
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
                  {modeMeta.headline}
                </h2>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-5">
            {currentQuestion.practiceMode === 'multiple_choice' && currentQuestion.prompt.word ? (
              <div className="rounded-3xl border-2 border-slate-200 bg-slate-50/70 p-6 text-center sm:p-8">
                <p className="font-heading text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                  {currentQuestion.prompt.word}
                </p>
                {currentQuestion.prompt.phonetic && (
                  <p className="mt-2 font-mono text-base text-slate-500 sm:text-lg">
                    {currentQuestion.prompt.phonetic}
                  </p>
                )}
                <AudioPlayerControls
                  word={currentQuestion.prompt.word ?? ''}
                  audioUrl={currentQuestion.prompt.audioUrl}
                  align="center"
                  className="mt-5"
                />
              </div>
            ) : (
              <div className="space-y-4">
                {currentQuestion.prompt.vietnameseMeaning && (
                  <div className="rounded-2xl border-2 border-amber-200/80 bg-amber-50/50 p-5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                      Nghĩa tiếng Việt
                    </p>
                    <p className="mt-1 font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
                      {currentQuestion.prompt.vietnameseMeaning}
                    </p>
                  </div>
                )}

                {currentQuestion.prompt.clozeExampleEn && (
                  <p className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 text-base font-semibold leading-relaxed text-slate-800 sm:text-lg">
                    {currentQuestion.prompt.clozeExampleEn}
                  </p>
                )}
              </div>
            )}

            {currentQuestion.practiceMode === 'dictation' && (
              <div className="flex justify-center py-2">
                <AudioPlayerControls
                  word={currentQuestion.prompt.word ?? ''}
                  audioUrl={currentQuestion.prompt.audioUrl}
                  align="center"
                  prominent
                />
              </div>
            )}

            {currentQuestion.practiceMode === 'multiple_choice' && currentQuestion.prompt.options ? (
              <div className="grid grid-cols-1 gap-3.5 pt-2 sm:grid-cols-2">
                {currentQuestion.prompt.options.map((opt, idx) => {
                  const selected = answers[currentQuestion.vocabularyId] === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({ ...prev, [currentQuestion.vocabularyId]: opt }))
                      }
                      className={`group flex items-center gap-3.5 rounded-2xl border-2 border-b-4 px-5 py-4 text-left text-base font-extrabold transition-all duration-150 active:translate-y-0.5 active:border-b-2 sm:text-lg ${
                        selected
                          ? 'border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]'
                          : 'border-[#E5E5E5] bg-white text-slate-800 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 font-mono text-sm font-extrabold ${
                          selected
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
            ) : (
              <div className="pt-2">
                <label
                  htmlFor="lesson-practice-input"
                  className="mb-2 block text-sm font-extrabold text-slate-700"
                >
                  Nhập từ tiếng Anh
                </label>
                <input
                  id="lesson-practice-input"
                  type="text"
                  autoComplete="off"
                  maxLength={100}
                  value={answers[currentQuestion.vocabularyId] ?? ''}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.vocabularyId]: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (currentIndex < questions.length - 1) {
                        handleNextQuestion();
                      } else {
                        void handleSubmit();
                      }
                    }
                  }}
                  placeholder="Gõ từ vựng tương ứng..."
                  className="w-full rounded-2xl border-2 border-slate-300 bg-slate-50/50 px-5 py-4 text-lg font-bold text-slate-900 outline-none transition focus:border-[#1CB0F6] focus:bg-white focus:ring-4 focus:ring-sky-100 sm:text-xl"
                />
              </div>
            )}
          </div>

          <div className="mt-8 flex justify-end gap-3 border-t-2 border-slate-100 pt-6">
            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={handleNextQuestion}
                className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold"
              >
                <span>Câu tiếp theo</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || alreadySubmitted}
                onClick={() => void handleSubmit()}
                className="duo-btn-green inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold disabled:opacity-60"
              >
                <span>
                  {alreadySubmitted
                    ? 'Lượt làm bài đã được nộp'
                    : submitting
                      ? 'Đang chấm điểm...'
                      : 'Nộp bài & Chấm điểm'}
                </span>
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
