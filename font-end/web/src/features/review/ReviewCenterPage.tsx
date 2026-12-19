import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bookmark,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { reviewApi } from '@/services/api/review.api';
import { learningApi } from '@/services/api/learning.api';
import { statsApi } from '@/services/api/stats.api';
import { ApiError } from '@/services/api/httpClient';
import { invalidateLearningCaches } from '@/app/queryClient';
import { clampResponseTimeMs } from '@/utils/formatters';
import { getGradingFeedbackMeta, gradeLocalAnswer } from '@/utils/gradingFeedback';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { DuoBoltIcon, DuoBookIcon, DuoClockIcon } from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';
import { LeitnerBoxesBar } from '@/features/review/LeitnerBoxesBar';
import { SrsFlashcardStage } from '@/features/review/modes/SrsFlashcardStage';
import { QuizQuestionStage } from '@/features/review/modes/QuizQuestionStage';
import { TypingQuestionStage } from '@/features/review/modes/TypingQuestionStage';
import { DictationQuestionStage } from '@/features/review/modes/DictationQuestionStage';
import {
  SAVED_WORDS_EVENT,
  savedWordsAdapter,
} from '@/services/adapters/savedWords.adapter';
import { historyAdapter } from '@/services/adapters/history.adapter';
import { notificationsAdapter } from '@/services/adapters/notifications.adapter';
import type {
  DueReviewItem,
  GradedAnswerResult,
  LeitnerDistribution,
  QuizAnswerSubmission,
  QuizAttemptStart,
  QuizQuestion,
  QuizSubmitResult,
  ReviewSessionOrigin,
  SavedWordRecord,
} from '@/types/models';

const FALLBACK_QUIZ_DISTRACTORS = [
  'achieve',
  'balance',
  'climate',
  'discover',
  'energy',
  'freedom',
  'horizon',
  'inspire',
  'journey',
  'library',
  'natural',
  'protect',
];

function deriveLeitnerFromDueItems(items: DueReviewItem[]): LeitnerDistribution {
  const dist: LeitnerDistribution = { box1: 0, box2: 0, box3: 0, box4: 0, box5: 0 };
  for (const item of items) {
    if (item.leitnerBox === 1) dist.box1 += 1;
    else if (item.leitnerBox === 2) dist.box2 += 1;
    else if (item.leitnerBox === 3) dist.box3 += 1;
    else if (item.leitnerBox === 4) dist.box4 += 1;
    else if (item.leitnerBox === 5) dist.box5 += 1;
  }
  return dist;
}

function buildClientQuizQuestion(
  question: QuizQuestion,
  targetWord: string,
  candidateWords: string[],
  fallbackMeaning?: string,
): QuizQuestion {
  if (question.prompt.options && question.prompt.options.length > 0) {
    return question;
  }
  const cleanTarget = targetWord.trim();
  if (!cleanTarget) return question;

  const distractors: string[] = [];
  const seen = new Set<string>([cleanTarget.toLowerCase()]);
  for (const w of [...candidateWords, ...FALLBACK_QUIZ_DISTRACTORS]) {
    const clean = w.trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      distractors.push(clean);
      if (distractors.length === 3) break;
    }
  }

  const options = [cleanTarget, ...distractors];
  const shift = question.vocabularyId % options.length;
  const rotated = [...options.slice(shift), ...options.slice(0, shift)];

  return {
    ...question,
    prompt: {
      ...question.prompt,
      word: undefined,
      vietnameseMeaning: question.prompt.vietnameseMeaning || fallbackMeaning,
      options: rotated,
    },
  };
}

type ReviewUiMode = 'srs' | 'quiz' | 'typing' | 'dictation';

interface ActiveSession {
  origin: ReviewSessionOrigin;
  attemptId: number | null;
  title: string;
  uiMode: ReviewUiMode | 'mixed';
  questions: QuizQuestion[];
  targetWordsByVocabId: Record<number, string>;
  dueLookup: Record<number, DueReviewItem>;
}

const MODE_CARDS: Array<{
  id: ReviewUiMode;
  label: string;
  desc: string;
  iconSrc: string;
  activeBorder: string;
}> = [
  {
    id: 'srs',
    label: 'Thẻ ghi nhớ',
    desc: 'Lật thẻ & tự đánh giá 4 mức nhớ',
    iconSrc: '/icons/review-modes/cards.svg',
    activeBorder: 'border-[#FF9600] bg-amber-50/70 ring-2 ring-[#FF9600]/30',
  },
  {
    id: 'quiz',
    label: 'Trắc nghiệm',
    desc: 'Chọn nhanh 1 trong 4 đáp án (phím 1–4)',
    iconSrc: '/icons/review-modes/quiz.svg',
    activeBorder: 'border-[#1CB0F6] bg-[#DDF4FF]/70 ring-2 ring-[#1CB0F6]/30',
  },
  {
    id: 'typing',
    label: 'Gõ từ',
    desc: 'Gõ chính xác từ tiếng Anh theo nghĩa',
    iconSrc: '/icons/review-modes/type.svg',
    activeBorder: 'border-[#58CC02] bg-[#F2FFE5] ring-2 ring-[#58CC02]/30',
  },
  {
    id: 'dictation',
    label: 'Nghe chép',
    desc: 'Nghe US/UK 1.0× / 0.7× và chép lại',
    iconSrc: '/icons/review-modes/listen.svg',
    activeBorder: 'border-[#A560E8] bg-purple-50/70 ring-2 ring-[#CE82FF]/40',
  },
];

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ReviewCenterPage() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [selectedMode, setSelectedMode] = useState<ReviewUiMode>('typing');
  const [selectedBox, setSelectedBox] = useState<number | null>(null);
  const [savedWords, setSavedWords] = useState<SavedWordRecord[]>(() => savedWordsAdapter.list());
  const [starting, setStarting] = useState(false);
  const [session, setSession] = useState<ActiveSession | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [responseTimes, setResponseTimes] = useState<Record<number, number>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const questionStartRef = useRef<number>(Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [summary, setSummary] = useState<QuizSubmitResult | null>(null);

  const dueQuery = useQuery({
    queryKey: ['reviews', 'due'],
    queryFn: () => reviewApi.getDueReviews(),
  });

  const overviewQuery = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
  });

  useEffect(() => {
    const syncSaved = () => setSavedWords(savedWordsAdapter.list());
    window.addEventListener(SAVED_WORDS_EVENT, syncSaved);
    void savedWordsAdapter.syncFromServer();
    return () => window.removeEventListener(SAVED_WORDS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    const state = location.state as {
      customPractice?: {
        title: string;
        words: Array<{
          vocabularyId: number;
          word: string;
          phonetic: string;
          vietnameseMeaning: string;
        }>;
      };
    } | null;
    if (state?.customPractice && state.customPractice.words.length > 0) {
      const targetWords: Record<number, string> = {};
      const questions: QuizQuestion[] = state.customPractice.words.map((w) => {
        targetWords[w.vocabularyId] = w.word;
        return {
          vocabularyId: w.vocabularyId,
          practiceMode: 'typing',
          prompt: {
            phonetic: w.phonetic,
            vietnameseMeaning: w.vietnameseMeaning,
          },
        };
      });
      initSessionState({
        origin: 'client_custom_practice',
        attemptId: null,
        title: state.customPractice.title,
        uiMode: 'typing',
        questions,
        targetWordsByVocabId: targetWords,
        dueLookup: {},
      });
      navigate('/review', { replace: true, state: null });
    }
  }, [location.state, navigate]);

  useEffect(() => {
    if (!session || summary) return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session, summary]);

  const dueItems = dueQuery.data?.items ?? [];
  const dueCount = dueQuery.data?.dueCount ?? 0;
  const distribution: LeitnerDistribution = useMemo(() => {
    if (overviewQuery.data?.leitnerDistribution) {
      return overviewQuery.data.leitnerDistribution;
    }
    if (dueQuery.data?.leitnerDistribution) {
      return dueQuery.data.leitnerDistribution;
    }
    return deriveLeitnerFromDueItems(dueItems);
  }, [dueItems, dueQuery.data?.leitnerDistribution, overviewQuery.data?.leitnerDistribution]);

  const filteredDuePreview = useMemo(() => {
    if (selectedBox === null) return dueItems;
    return dueItems.filter((item) => item.leitnerBox === selectedBox);
  }, [dueItems, selectedBox]);

  const dueLookup = useMemo(() => {
    const map: Record<number, DueReviewItem> = {};
    for (const item of dueItems) {
      map[item.vocabularyId] = item;
    }
    return map;
  }, [dueItems]);

  function initSessionState(nextSession: ActiveSession) {
    setSession(nextSession);
    setSummary(null);
    setAlreadySubmitted(false);
    setSubmitError(null);
    setCurrentIndex(0);
    setAnswers({});
    setResponseTimes({});
    setElapsedSeconds(0);
    questionStartRef.current = Date.now();
  }

  async function handleStartOfficialSm2() {
    if (starting || dueCount === 0) return;
    setStarting(true);
    setSubmitError(null);
    try {
      const attempt: QuizAttemptStart = await reviewApi.startSm2Session(20);
      if (attempt.questions.length === 0) {
        showToast('Hôm nay chưa có từ nào cần ôn tập.', 'info');
        return;
      }
      const targetWords: Record<number, string> = {};
      for (const item of dueItems) {
        targetWords[item.vocabularyId] = item.word;
      }
      initSessionState({
        origin: 'server_official',
        attemptId: attempt.attemptId,
        title: 'Phiên ôn tập hôm nay',
        uiMode: selectedMode,
        questions: attempt.questions,
        targetWordsByVocabId: targetWords,
        dueLookup,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể bắt đầu phiên ôn tập.';
      showToast(msg, 'error');
    } finally {
      setStarting(false);
    }
  }

  async function handleStartMixedQuiz() {
    if (starting) return;
    setStarting(true);
    setSubmitError(null);
    try {
      const attempt = await reviewApi.startMixedQuiz(5);
      initSessionState({
        origin: 'server_official',
        attemptId: attempt.attemptId,
        title: 'Bài kiểm tra tổng hợp',
        uiMode: 'mixed',
        questions: attempt.questions,
        targetWordsByVocabId: {},
        dueLookup,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Không thể khởi tạo Bài kiểm tra tổng hợp.';
      showToast(msg, 'error');
    } finally {
      setStarting(false);
    }
  }

  function handleStartSavedWordsPractice() {
    if (savedWords.length === 0) {
      showToast('Sổ từ đã lưu hiện đang trống. Hãy lưu từ trong mục Tra từ trước.', 'info');
      return;
    }
    const targetWords: Record<number, string> = {};
    const questions: QuizQuestion[] = savedWords.map((item) => {
      targetWords[item.vocabularyId] = item.word;
      return {
        vocabularyId: item.vocabularyId,
        practiceMode: 'typing',
        prompt: {
          phonetic: item.phonetic,
          partOfSpeech: item.partOfSpeech,
          cefrLevel: item.cefrLevel,
          vietnameseMeaning: item.vietnameseMeaning,
        },
      };
    });
    initSessionState({
      origin: 'client_custom_practice',
      attemptId: null,
      title: 'Luyện tập tự chọn — Sổ từ đã lưu',
      uiMode: 'typing',
      questions,
      targetWordsByVocabId: targetWords,
      dueLookup: {},
    });
  }

  function handleRetryMissedWords(missed: GradedAnswerResult[]) {
    if (missed.length === 0) return;
    const questions: QuizQuestion[] = missed.map((item) => ({
      vocabularyId: item.vocabularyId,
      practiceMode: 'typing',
      prompt: {
        phonetic: item.phonetic,
        vietnameseMeaning: item.vietnameseMeaning || `Gõ lại từ "${item.word}"`,
      },
    }));
    const targetWords: Record<number, string> = {};
    for (const item of missed) {
      targetWords[item.vocabularyId] = item.word;
    }
    initSessionState({
      origin: 'client_custom_practice',
      attemptId: null,
      title: 'Luyện tập tự chọn — Ôn lại các từ sai',
      uiMode: 'typing',
      questions,
      targetWordsByVocabId: targetWords,
      dueLookup,
    });
  }

  const currentQuestion = session?.questions[currentIndex];

  function captureCurrentResponseTime(): Record<number, number> {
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
    if (!session) return;
    captureCurrentResponseTime();
    setCurrentIndex((prev) => Math.min(session.questions.length - 1, prev + 1));
  }

  async function submitSession(finalAnswersMap: Record<number, string>) {
    if (!session || submitting || alreadySubmitted) return;
    const latestTimes = captureCurrentResponseTime();
    setSubmitting(true);
    setSubmitError(null);

    if (session.origin === 'client_custom_practice') {
      let totalPoints = 0;
      let exactCount = 0;
      const results: GradedAnswerResult[] = session.questions.map((q) => {
        const targetWord = session.targetWordsByVocabId[q.vocabularyId] ?? '';
        const rawAnswer = finalAnswersMap[q.vocabularyId]?.trim() || null;
        const graded = gradeLocalAnswer(targetWord, rawAnswer);
        totalPoints += graded.pointsAwarded;
        if (graded.gradingStatus === 'exact') exactCount += 1;
        return {
          vocabularyId: q.vocabularyId,
          word: targetWord,
          phonetic: q.prompt.phonetic,
          vietnameseMeaning: q.prompt.vietnameseMeaning,
          userAnswer: rawAnswer,
          gradingStatus: graded.gradingStatus,
          pointsAwarded: graded.pointsAwarded,
          feedbackMessage: graded.feedbackMessage,
        };
      });

      const totalQuestions = Math.max(1, session.questions.length);
      const scorePercent = Math.round((totalPoints / totalQuestions) * 100);
      const localSummary: QuizSubmitResult = {
        attemptId: null,
        origin: 'client_custom_practice',
        scorePercent,
        passed: scorePercent >= 80,
        correctCount: exactCount,
        totalQuestions,
        xpEarned: 0,
        results,
      };
      setSummary(localSummary);
      historyAdapter.record({
        type: 'typing',
        title: session.title,
        correct: exactCount,
        total: totalQuestions,
        accuracy: scorePercent,
        xp: 0,
        duration: formatElapsed(elapsedSeconds),
        words: results.map((r) => ({
          vocabularyId: r.vocabularyId,
          word: r.word,
          phonetic: r.phonetic,
          meaning: r.vietnameseMeaning,
          ok: r.gradingStatus === 'exact',
        })),
      });
      setSubmitting(false);
      return;
    }

    if (session.attemptId === null) {
      setSubmitting(false);
      return;
    }

    const payload: QuizAnswerSubmission[] = session.questions.map((q) => ({
      vocabularyId: q.vocabularyId,
      userAnswer: finalAnswersMap[q.vocabularyId]?.trim().slice(0, 100) || null,
      responseTimeMs: clampResponseTimeMs(latestTimes[q.vocabularyId] ?? 1000),
    }));

    try {
      const result = await learningApi.submitAttempt(session.attemptId, payload);
      setSummary(result);
      await invalidateLearningCaches(queryClient);
      const historyType =
        session.uiMode === 'mixed'
          ? 'quiz'
          : session.uiMode === 'srs'
            ? 'srs'
            : session.uiMode === 'dictation'
              ? 'dictation'
              : session.uiMode === 'quiz'
                ? 'quiz'
                : 'typing';
      historyAdapter.record({
        attemptId: result.attemptId ?? undefined,
        type: historyType,
        title: session.title,
        correct: result.correctCount,
        total: result.totalQuestions,
        accuracy: result.scorePercent,
        xp: result.xpEarned,
        duration: formatElapsed(elapsedSeconds),
        words: result.results.map((r) => ({
          vocabularyId: r.vocabularyId,
          word: r.word,
          phonetic: r.phonetic,
          meaning: r.vietnameseMeaning,
          ok: r.gradingStatus === 'exact',
        })),
      });
      notificationsAdapter.push({
        title: 'Hoàn tất phiên ôn tập',
        body: `Bạn vừa đạt ${result.scorePercent}% và nhận +${result.xpEarned} XP.`,
        icon: 'trophy',
        tone: result.passed ? 'green' : 'amber',
        targetRoute: '/history',
      });
      showToast(`Hoàn tất phiên ôn tập! Đạt ${result.scorePercent}% (+${result.xpEarned} XP)`, 'success');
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

  function handleSrsRate(rating: 1 | 2 | 3 | 4) {
    if (!session || !currentQuestion) return;
    const targetWord = session.targetWordsByVocabId[currentQuestion.vocabularyId] ?? '';
    const expectedPositiveAnswer =
      session.origin === 'server_official' && currentQuestion.practiceMode === 'multiple_choice'
        ? currentQuestion.prompt.vietnameseMeaning ||
          session.dueLookup[currentQuestion.vocabularyId]?.vietnameseMeaning ||
          targetWord
        : targetWord;
    const mappedAnswer = rating >= 3 ? expectedPositiveAnswer : '';
    const updatedAnswers = { ...answers, [currentQuestion.vocabularyId]: mappedAnswer };
    setAnswers(updatedAnswers);

    if (currentIndex < session.questions.length - 1) {
      captureCurrentResponseTime();
      setCurrentIndex((prev) => prev + 1);
    } else {
      void submitSession(updatedAnswers);
    }
  }

  // Summary Screen
  if (summary && session) {
    const missedResults = summary.results.filter((item) => item.gradingStatus !== 'exact');
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-7 text-center sm:p-9">
          <div className="duo-hero-float mx-auto w-fit">
            <MimiMascot
              mood={summary.scorePercent >= 80 ? 'trophy' : 'cheer'}
              size={108}
              alt="Mèo Mimi chúc mừng hoàn thành phiên ôn tập"
            />
          </div>
          <h1 className="mt-4 font-heading text-3xl font-extrabold text-slate-900 sm:text-4xl">
            Tổng kết phiên ôn tập
          </h1>
          <p className="mt-2 font-heading text-5xl font-extrabold text-[#FF9600]">
            {summary.scorePercent}%
          </p>
          <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 text-base font-bold text-slate-700">
            <span>
              Đúng hoàn toàn {summary.correctCount}/{summary.totalQuestions} câu • Thời gian{' '}
              {formatElapsed(elapsedSeconds)}
            </span>
            {summary.origin === 'server_official' && (
              <span className="inline-flex items-center gap-1 rounded-xl border-2 border-yellow-300 bg-yellow-50 px-3 py-1 text-sm font-extrabold text-amber-900">
                <DuoBoltIcon size={16} />
                <span>+{summary.xpEarned} XP</span>
              </span>
            )}
          </p>

          {summary.origin === 'client_custom_practice' && (
            <p className="mx-auto mt-3 max-w-lg rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-800">
              Phiên luyện tập tự chọn — không ảnh hưởng lịch ôn tập hay chuỗi ngày học chính thức.
            </p>
          )}

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {missedResults.length > 0 && (
              <button
                type="button"
                onClick={() => handleRetryMissedWords(missedResults)}
                className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
              >
                <RefreshCw className="h-4.5 w-4.5" />
                <span>Ôn lại các từ sai ({missedResults.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSession(null);
                setSummary(null);
                void dueQuery.refetch();
              }}
              className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
            >
              <span>Về Trung tâm Ôn tập</span>
            </button>
          </div>
        </section>

        <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:p-7">
          <h2 className="font-heading text-xl font-extrabold text-slate-900">Chi tiết từng từ</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {summary.results.map((item) => {
              const meta = getGradingFeedbackMeta(item.gradingStatus);
              return (
                <div
                  key={`${item.vocabularyId}-${item.word}`}
                  className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="font-heading text-base text-slate-900">{item.word}</strong>
                      {item.phonetic && (
                        <span className="font-mono text-xs text-slate-500">{item.phonetic}</span>
                      )}
                      {item.newLeitnerBox && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                          Hộp {item.newLeitnerBox}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Bạn nhập: <strong>{item.userAnswer || '(Bỏ trống)'}</strong> • {item.feedbackMessage}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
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

  // Active Review Session Runner
  if (session && currentQuestion) {
    const isLast = currentIndex >= session.questions.length - 1;
    const effectiveMode: ReviewUiMode =
      session.origin === 'server_official' &&
      session.uiMode !== 'srs' &&
      currentQuestion.practiceMode === 'multiple_choice' &&
      Boolean(currentQuestion.prompt.options?.length)
        ? 'quiz'
        : session.uiMode === 'mixed'
          ? currentQuestion.practiceMode === 'multiple_choice'
            ? 'quiz'
            : currentQuestion.practiceMode === 'dictation'
              ? 'dictation'
              : 'typing'
          : session.uiMode;

    const currentDueItem = session.dueLookup[currentQuestion.vocabularyId];
    const spokenText =
      currentQuestion.prompt.word ||
      session.targetWordsByVocabId[currentQuestion.vocabularyId] ||
      currentDueItem?.word ||
      '';

    const sessionProgressPct =
      session.questions.length > 0
        ? Math.round(((currentIndex + 1) / session.questions.length) * 100)
        : 0;

    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top Duolingo Progress Bar */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setSession(null);
              setSubmitError(null);
            }}
            className="duo-btn-ghost shrink-0 rounded-xl px-4 py-2 text-sm font-extrabold"
          >
            Thoát
          </button>

          <div className="flex-1">
            <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
              <div
                className="duo-progress-bar h-full rounded-full bg-[#58CC02] transition-all duration-300"
                style={{ width: `${Math.max(sessionProgressPct, 5)}%` }}
              />
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-3.5 py-1.5 text-sm font-extrabold text-slate-700">
            <DuoClockIcon size={18} />
            <span>{formatElapsed(elapsedSeconds)}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-[#E5E5E5] bg-white px-6 py-4">
          <div>
            <h1 className="font-heading text-xl font-extrabold text-slate-900">{session.title}</h1>
            <p className="text-sm font-bold text-slate-500">
              Câu {currentIndex + 1} / {session.questions.length}
              {session.origin === 'client_custom_practice' && ' • Phiên tự chọn'}
            </p>
          </div>
          <div className="duo-hero-float shrink-0">
            <MimiMascot
              mood={effectiveMode === 'dictation' ? 'listen' : effectiveMode === 'quiz' ? 'think' : 'type'}
              size={60}
              alt="Mèo Mimi đồng hành ôn tập"
            />
          </div>
        </div>

        {session.origin === 'client_custom_practice' && (
          <div
            role="note"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"
          >
            Phiên luyện tập tự chọn — không ảnh hưởng lịch ôn tập hay chuỗi ngày học chính thức.
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
          >
            <span>{submitError}</span>
            {alreadySubmitted && (
              <button
                type="button"
                onClick={() => {
                  setSession(null);
                  setSummary(null);
                  setAlreadySubmitted(false);
                  setSubmitError(null);
                  void dueQuery.refetch();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Về Trung tâm Ôn tập</span>
              </button>
            )}
          </div>
        )}

        <section
          key={`${currentQuestion.vocabularyId}-${currentIndex}`}
          className="duo-scene-pop rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:p-8"
        >
          {effectiveMode === 'srs' && currentDueItem ? (
            <SrsFlashcardStage
              key={`${currentQuestion.vocabularyId}-${currentIndex}`}
              item={currentDueItem}
              onRate={handleSrsRate}
            />
          ) : effectiveMode === 'quiz' ? (
            (() => {
              const targetWord =
                session.targetWordsByVocabId[currentQuestion.vocabularyId] ||
                currentDueItem?.word ||
                '';
              const distractorPool = [
                ...Object.values(session.targetWordsByVocabId),
                ...dueItems.map((d) => d.word),
              ];
              const quizQuestion = buildClientQuizQuestion(
                currentQuestion,
                targetWord,
                distractorPool,
                currentDueItem?.vietnameseMeaning,
              );
              return quizQuestion.prompt.options?.length ? (
                <QuizQuestionStage
                  key={`${currentQuestion.vocabularyId}-${currentIndex}`}
                  question={quizQuestion}
                  selectedAnswer={answers[currentQuestion.vocabularyId] ?? ''}
                  onSelect={(val) =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.vocabularyId]: val }))
                  }
                  onEnterNext={() => (isLast ? void submitSession(answers) : handleNextQuestion())}
                />
              ) : (
                <TypingQuestionStage
                  key={`${currentQuestion.vocabularyId}-${currentIndex}`}
                  question={currentQuestion}
                  value={answers[currentQuestion.vocabularyId] ?? ''}
                  onChange={(val) =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.vocabularyId]: val }))
                  }
                  onEnterNext={() => (isLast ? void submitSession(answers) : handleNextQuestion())}
                />
              );
            })()
          ) : effectiveMode === 'dictation' ? (
            <DictationQuestionStage
              key={`${currentQuestion.vocabularyId}-${currentIndex}`}
              question={currentQuestion}
              spokenFallbackText={spokenText}
              value={answers[currentQuestion.vocabularyId] ?? ''}
              onChange={(val) =>
                setAnswers((prev) => ({ ...prev, [currentQuestion.vocabularyId]: val }))
              }
              onEnterNext={() => (isLast ? void submitSession(answers) : handleNextQuestion())}
            />
          ) : (
            <TypingQuestionStage
              key={`${currentQuestion.vocabularyId}-${currentIndex}`}
              question={currentQuestion}
              value={answers[currentQuestion.vocabularyId] ?? ''}
              onChange={(val) =>
                setAnswers((prev) => ({ ...prev, [currentQuestion.vocabularyId]: val }))
              }
              onEnterNext={() => (isLast ? void submitSession(answers) : handleNextQuestion())}
            />
          )}

          {effectiveMode !== 'srs' && (
            <div className="mt-7 flex justify-end gap-3 border-t-2 border-slate-100 pt-5">
              {!isLast ? (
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
                  onClick={() => void submitSession(answers)}
                  className="duo-btn-green inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold disabled:opacity-50"
                >
                  <span>{submitting ? 'Đang chấm điểm...' : 'Nộp bài & Chấm điểm'}</span>
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Review Center Landing Screen
  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Vibrant Duolingo Sky-Blue Review Header Banner */}
        <header className="flex flex-col justify-between gap-5 rounded-3xl border-2 border-[#1899D6] border-b-[6px] bg-gradient-to-r from-[#1CB0F6] via-[#0EA5E9] to-[#0284C7] p-6 text-white shadow-md lg:flex-row lg:items-center lg:px-8">
          <div className="flex items-center gap-4">
            <div className="duo-hero-float shrink-0 rounded-2xl bg-white/95 p-2 shadow-inner">
              <img
                src="/mascot/study/review.svg"
                width={92}
                height={92}
                alt="Mèo Mimi nhắc ôn tập từ vựng"
                draggable={false}
                className="h-[92px] w-[92px] select-none object-contain"
              />
            </div>
            <div>
              <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[11px] bg-white px-3 text-sm font-extrabold text-[#223054] shadow-xs">
                <img
                  src="/icons/badges/cards.svg"
                  width={20}
                  height={20}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-5 w-5 shrink-0 select-none"
                />
                <span>{dueCount} từ đến hạn</span>
              </span>
              <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Trung tâm Ôn tập
              </h1>
              <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                Ôn nhẹ mỗi ngày với 4 chế độ luyện tập vui mắt để nhớ từ cực lâu.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {savedWords.length > 0 && (
              <button
                type="button"
                onClick={handleStartSavedWordsPractice}
                className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
              >
                <Bookmark className="h-4.5 w-4.5 fill-white/30" />
                <span>Ôn Sổ từ đã lưu ({savedWords.length})</span>
              </button>
            )}
            <button
              type="button"
              disabled={starting}
              onClick={() => void handleStartMixedQuiz()}
              className="duo-btn-white inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold !text-[#0284C7] disabled:opacity-60"
            >
              <Shuffle className="h-4.5 w-4.5" />
              <span>Bài kiểm tra tổng hợp</span>
            </button>
          </div>
        </header>

        {dueQuery.isError ? (
          <ErrorRetryBox
            message="Không thể tải danh sách từ cần ôn hôm nay. Vui lòng thử lại."
            onRetry={() => void dueQuery.refetch()}
          />
        ) : dueQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-3xl" />
            <Skeleton className="h-48 w-full rounded-3xl" />
          </div>
        ) : (
          <>
            <LeitnerBoxesBar
              distribution={distribution}
              selectedBox={selectedBox}
              onSelectBox={setSelectedBox}
            />

            {/* Featured 4-POS Contextual Cloze + AI Tutor Module (LingoQuest Stitch Style) */}
            <section className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#89E219] border-b-4 bg-gradient-to-r from-[#F7F9F4] via-[#E5F9D6]/45 to-[#E0F4FF]/45 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-[#84D8FF] bg-[#E0F4FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0B6E99]">
                    Danh từ (n.)
                  </span>
                  <span className="rounded-full border border-[#89E219] bg-[#E5F9D6] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2B6C00]">
                    Động từ (v.)
                  </span>
                  <span className="rounded-full border border-[#FFC800] bg-[#FFF2DC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#9A5200]">
                    Tính từ (adj.)
                  </span>
                  <span className="rounded-full border border-[#D8B4FE] bg-[#F4E8FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B21A8]">
                    Trạng từ (adv.)
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#6B21A8] shadow-2xs">
                    <Sparkles className="h-3 w-3" />
                    <span>Trợ giảng AI</span>
                  </span>
                </div>
                <h2 className="font-heading text-xl font-extrabold text-slate-900">
                  Luyện Điền Từ Loại theo Ngữ cảnh (254 câu Oxford)
                </h2>
                <p className="text-sm font-semibold text-slate-600">
                  Chọn đúng Danh – Động – Tính – Trạng điền chỗ trống, có gợi ý AI Socratic 2 nấc, giải thích lỗi sai và Ma trận nhầm lẫn 4×4.
                </p>
              </div>

              <Link
                to="/review/pos-cloze"
                className="duo-btn-green inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-sm font-extrabold"
              >
                <span>Luyện điền từ loại</span>
                <ArrowRight className="h-4.5 w-4.5" />
              </Link>
            </section>

            {dueCount === 0 ? (
              <section className="rounded-3xl border-2 border-[#58CC02]/40 border-b-4 bg-[#F2FFE5] p-8 text-center">
                <div className="duo-hero-float mx-auto w-fit">
                  <MimiMascot mood="cheer" size={96} alt="Mèo Mimi ăn mừng sạch lịch ôn" />
                </div>
                <h2 className="mt-3 font-heading text-2xl font-extrabold text-slate-900">
                  Hôm nay bạn không còn từ nào cần ôn tập!
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-base font-medium text-slate-600">
                  Tuyệt vời! Bạn đã hoàn thành sạch lịch nhắc hôm nay. Học thêm bài mới hoặc tra từ điển nhé.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link
                    to="/courses"
                    className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
                  >
                    <DuoBookIcon size={20} />
                    <span>Học bài mới</span>
                  </Link>
                  <Link
                    to="/dictionary"
                    className="duo-btn-blue inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold"
                  >
                    <Search className="h-4.5 w-4.5" />
                    <span>Tra từ Oxford 3000</span>
                  </Link>
                </div>
              </section>
            ) : (
              <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:p-7">
                <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
                      Chọn chế độ ôn tập
                    </h2>
                    <p className="mt-0.5 text-sm font-medium text-slate-500">
                      {selectedBox !== null
                        ? `Đang lọc xem ${filteredDuePreview.length} từ ở Hộp ${selectedBox}`
                        : `Sẵn sàng ôn tập ${dueCount} từ đến hạn hôm nay`}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => void handleStartOfficialSm2()}
                    className="duo-btn-green inline-flex items-center justify-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold disabled:opacity-60"
                  >
                    <span>{starting ? 'Đang khởi tạo...' : 'Bắt đầu ôn tập'}</span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {MODE_CARDS.map(({ id, label, desc, iconSrc, activeBorder }) => {
                    const active = selectedMode === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedMode(id)}
                        aria-pressed={active}
                        className={`group flex cursor-pointer flex-col items-start rounded-2xl border-2 border-b-4 p-5 text-left transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2 ${
                          active
                            ? activeBorder
                            : 'border-[#E5E5E5] bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <img
                          src={iconSrc}
                          alt=""
                          aria-hidden="true"
                          width={56}
                          height={56}
                          draggable={false}
                          className="h-14 w-14 select-none object-contain transition-transform duration-150 group-hover:scale-110"
                        />
                        <strong className="mt-3.5 font-heading text-base font-extrabold text-slate-900">
                          {label}
                        </strong>
                        <span className="mt-1 text-sm font-medium text-slate-600">{desc}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
