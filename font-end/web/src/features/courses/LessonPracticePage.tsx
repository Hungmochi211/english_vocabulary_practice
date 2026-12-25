import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MicOff, RefreshCw, X } from 'lucide-react';
import { PracticeActionDock } from '@/components/common/PracticeActionDock';
import { playSfx, playSfxSequence } from '@/services/audio/soundEffects';
import { AiSidePanel } from '@/components/ai/AiSidePanel';
import {
  PracticeLabModeNav,
  PracticeLabVocabCard,
  PracticeLabXpBadge,
  type PracticeLabCheckOutcome,
} from '@/components/common/PracticeLabCard';
import {
  learningApi,
  type CheckQuizAnswerResult,
  type LessonPracticeModeOption,
} from '@/services/api/learning.api';
import { pronunciationApi, type GeneratedReadingCompItem } from '@/services/api/pronunciation.api';
import { ApiError } from '@/services/api/httpClient';
import { invalidateLearningCaches } from '@/app/queryClient';
import { clampResponseTimeMs } from '@/utils/formatters';
import { getGradingFeedbackMeta } from '@/utils/gradingFeedback';
import { DuoBoltIcon, DuoCheckCircleIcon } from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { historyAdapter } from '@/services/adapters/history.adapter';
import { notificationsAdapter } from '@/services/adapters/notifications.adapter';
import { savedWordsAdapter } from '@/services/adapters/savedWords.adapter';
import { pickTopicReflexQuestions } from '@/features/courses/topicReflexData';
import { TopicReflexStage } from '@/features/courses/TopicReflexStage';
import { ReadingCompStage } from '@/features/courses/ReadingCompStage';
import type {
  QuizAnswerSubmission,
  QuizAttemptStart,
  QuizSubmitResult,
} from '@/types/models';

export function LessonPracticePage() {
  const { lessonId: rawLessonId } = useParams();
  const lessonId = Number(rawLessonId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [selectedPracticeMode, setSelectedPracticeMode] =
    useState<LessonPracticeModeOption>('mixed');
  const selectedPracticeModeRef = useRef<LessonPracticeModeOption>('mixed');
  const [switchingMode, setSwitchingMode] = useState(false);
  const [comboCount, setComboCount] = useState(0);
  const xpBadgeRef = useRef<HTMLDivElement | null>(null);
  const [attempt, setAttempt] = useState<QuizAttemptStart | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ code?: string; message: string } | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [checkedVocabResults, setCheckedVocabResults] = useState<
    Record<number, CheckQuizAnswerResult>
  >({});
  const [checkingVocab, setCheckingVocab] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<number, boolean>>({});
  const [responseTimes, setResponseTimes] = useState<Record<number, number>>({});
  const questionStartRef = useRef<number>(Date.now());
  const sessionStartRef = useRef<number>(Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<QuizSubmitResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  // Speaking reflex state (2 topic-matched questions embedded right inside practice)
  const [reflexResults, setReflexResults] = useState<Record<string, boolean>>({});
  const [reflexSelection, setReflexSelection] = useState<Record<string, 'A' | 'B'>>({});
  const [reflexBonusXp, setReflexBonusXp] = useState(0);
  const [speakingMuted, setSpeakingMuted] = useState(false);
  const [swappedReflexIndices, setSwappedReflexIndices] = useState<number[]>([]);
  const [aiReflexQuestions, setAiReflexQuestions] = useState<
    ReturnType<typeof pickTopicReflexQuestions> | null
  >(null);

  // Reading comprehension state (short passage + VN lead-in + blue evidence highlight)
  const [readingCompItems, setReadingCompItems] = useState<GeneratedReadingCompItem[]>([]);
  const [readingCompResults, setReadingCompResults] = useState<Record<string, boolean>>({});
  const [readingCompSelection, setReadingCompSelection] = useState<Record<string, string>>({});
  const [requeuedReadingIds, setRequeuedReadingIds] = useState<string[]>([]);

  const lessonsListQuery = useQuery({
    queryKey: ['learning', 'lessons', 'all'],
    queryFn: () => learningApi.listLessons(),
  });

  const currentLessonMeta = useMemo(
    () => (lessonsListQuery.data ?? []).find((l) => l.lessonId === lessonId) ?? null,
    [lessonsListQuery.data, lessonId],
  );

  useEffect(() => {
    let active = true;
    if (!Number.isFinite(lessonId) || lessonId <= 0) return undefined;
    setAiReflexQuestions(null);
    void pronunciationApi
      .generateTopicReflex(lessonId, 2)
      .then((res) => {
        if (!active) return;
        if (res.questions && res.questions.length > 0) {
          setAiReflexQuestions(res.questions);
        }
      })
      .catch(() => {
        // Keep static topic fallback silently
      });
    setReadingCompItems([]);
    setReadingCompResults({});
    setReadingCompSelection({});
    setRequeuedReadingIds([]);
    void pronunciationApi
      .generateReadingComp(lessonId, 1)
      .then((res) => {
        if (!active) return;
        if (res.items && res.items.length > 0) {
          setReadingCompItems(res.items);
        }
      })
      .catch(() => {
        // Optional comprehension drill; fail silently
      });
    return () => {
      active = false;
    };
  }, [lessonId]);

  const reflexQuestions = useMemo(
    () =>
      aiReflexQuestions && aiReflexQuestions.length > 0
        ? aiReflexQuestions
        : pickTopicReflexQuestions(currentLessonMeta?.topicId ?? null, 2),
    [aiReflexQuestions, currentLessonMeta?.topicId],
  );

  const startAttempt = useCallback(
    async (modeOverride?: LessonPracticeModeOption) => {
      const modeToUse = modeOverride ?? selectedPracticeModeRef.current;
      setLoading(true);
      setLoadError(null);
      setSubmitResult(null);
      setSubmitError(null);
      setAlreadySubmitted(false);
      setCurrentIndex(0);
      setComboCount(0);
      setAnswers({});
      setCheckedVocabResults({});
      setCheckingVocab(false);
      setResponseTimes({});
      setReflexResults({});
      setReflexSelection({});
      setReflexBonusXp(0);
      setSpeakingMuted(false);
      setSwappedReflexIndices([]);
      setReadingCompResults({});
      setReadingCompSelection({});
      setRequeuedReadingIds([]);
      try {
        const started = await learningApi.startLessonPractice(lessonId, modeToUse);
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
    },
    [lessonId],
  );

  async function handleSelectPracticeMode(mode: LessonPracticeModeOption) {
    if (mode === selectedPracticeMode || switchingMode) return;
    selectedPracticeModeRef.current = mode;
    setSelectedPracticeMode(mode);

    if (!attempt) {
      void startAttempt(mode);
      return;
    }

    setSwitchingMode(true);
    try {
      const lockedIds = Object.keys(checkedVocabResults).map((id) => Number(id));
      const updated = await learningApi.switchPracticeMode(
        attempt.attemptId,
        mode,
        lockedIds,
      );
      setAttempt(updated);
      // Clear draft text/selection ONLY for the current unanswered question so typing/MCQ input doesn't mismatch
      if (currentQuestion && !checkedVocabResults[currentQuestion.vocabularyId]) {
        setAnswers((prev) => {
          const next = { ...prev };
          delete next[currentQuestion.vocabularyId];
          return next;
        });
      }
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Chưa đổi được chế độ làm bài, thử lại nhé!',
        'error',
      );
    } finally {
      setSwitchingMode(false);
    }
  }

  useEffect(() => {
    if (Number.isFinite(lessonId) && lessonId > 0) {
      void startAttempt();
    } else {
      setLoading(false);
      setLoadError({ code: 'INVALID_LESSON_ID', message: 'Mã bài học không hợp lệ.' });
    }
  }, [lessonId, startAttempt]);

  const questions = attempt?.questions ?? [];
  const practiceSteps = useMemo(() => {
    const steps: Array<
      | { kind: 'vocab'; question: QuizAttemptStart['questions'][number] }
      | { kind: 'reflex'; reflexIndex: number }
      | { kind: 'reading_comp'; itemIndex: number; isRequeue: boolean }
    > = questions.map((question) => ({ kind: 'vocab', question }));

    if (readingCompItems.length > 0) {
      if (steps.length === 0) {
        readingCompItems.forEach((_, itemIndex) => {
          steps.push({ kind: 'reading_comp', itemIndex, isRequeue: false });
        });
      } else {
        const rcPos = Math.max(1, Math.floor(questions.length / 3));
        readingCompItems.forEach((_, itemIndex) => {
          steps.splice(Math.min(steps.length, rcPos + itemIndex), 0, {
            kind: 'reading_comp',
            itemIndex,
            isRequeue: false,
          });
        });
      }
    }

    if (reflexQuestions.length > 0) {
      if (steps.length === 0) {
        reflexQuestions.forEach((_, reflexIndex) => {
          steps.push({ kind: 'reflex', reflexIndex });
        });
      } else if (reflexQuestions.length === 1) {
        const midPos = Math.max(1, Math.floor(steps.length / 2));
        steps.splice(midPos, 0, { kind: 'reflex', reflexIndex: 0 });
      } else {
        // Place the first reflex question in the middle and the remaining one(s) at the end
        const middleInsertAt = Math.max(1, Math.floor(steps.length / 2));
        steps.splice(middleInsertAt, 0, { kind: 'reflex', reflexIndex: 0 });
        for (let i = 1; i < reflexQuestions.length; i += 1) {
          steps.push({ kind: 'reflex', reflexIndex: i });
        }
      }
    }

    requeuedReadingIds.forEach((rcId) => {
      const idx = readingCompItems.findIndex((r) => r.id === rcId);
      if (idx >= 0) {
        steps.push({ kind: 'reading_comp', itemIndex: idx, isRequeue: true });
      }
    });

    // If user clicked "Tạm thời không nói được" on a reflex step, swap it with the next step
    // so it reappears immediately as click-to-select on the very next turn (not at the end).
    swappedReflexIndices.forEach((swapIdx) => {
      if (swapIdx >= 0 && swapIdx + 1 < steps.length) {
        const tmp = steps[swapIdx];
        steps[swapIdx] = steps[swapIdx + 1];
        steps[swapIdx + 1] = tmp;
      }
    });

    return steps;
  }, [
    questions,
    reflexQuestions.length,
    readingCompItems,
    requeuedReadingIds,
    swappedReflexIndices,
  ]);

  const totalSteps = practiceSteps.length;
  const currentStep = practiceSteps[currentIndex];
  const isReflexStep = currentStep?.kind === 'reflex';
  const isReadingCompStep = currentStep?.kind === 'reading_comp';
  const currentQuestion = currentStep?.kind === 'vocab' ? currentStep.question : undefined;
  const currentReflex =
    currentStep?.kind === 'reflex' ? reflexQuestions[currentStep.reflexIndex] : undefined;
  const currentReadingComp =
    currentStep?.kind === 'reading_comp' ? readingCompItems[currentStep.itemIndex] : undefined;
  const currentReadingCompKey =
    currentStep?.kind === 'reading_comp' && currentReadingComp
      ? `${currentReadingComp.id}${currentStep.isRequeue ? ':requeue' : ''}`
      : '';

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

  const currentVocabCheck = currentQuestion
    ? checkedVocabResults[currentQuestion.vocabularyId]
    : undefined;
  const currentVocabIsSaved = currentQuestion
    ? savedIds[currentQuestion.vocabularyId] ??
      savedWordsAdapter.isSaved(currentQuestion.vocabularyId)
    : false;

  function handleToggleSaveCurrentWord() {
    if (!currentQuestion || !currentVocabCheck) return;
    const isMc = currentQuestion.practiceMode === 'multiple_choice';
    const wordText =
      currentQuestion.prompt.word?.trim() ||
      (!isMc ? currentVocabCheck.correctAnswer : '');
    const meaningText =
      currentQuestion.prompt.vietnameseMeaning?.trim() ||
      (isMc ? currentVocabCheck.correctAnswer : '');
    const res = savedWordsAdapter.toggle({
      id: currentQuestion.vocabularyId,
      word: wordText || currentVocabCheck.correctAnswer,
      cefrLevel: currentLessonMeta?.cefrLevel ?? 'A1',
      partOfSpeech: currentQuestion.prompt.partOfSpeech ?? '',
      phonetic: currentQuestion.prompt.phonetic ?? '',
      vietnameseMeaning: meaningText,
      exampleEn: currentQuestion.prompt.clozeExampleEn ?? '',
      exampleVi: '',
      topicId: currentLessonMeta?.topicId ?? 1,
      audioUrl: currentQuestion.prompt.audioUrl ?? null,
    });
    setSavedIds((prev) => ({ ...prev, [currentQuestion.vocabularyId]: res.saved }));
    showToast(
      res.saved
        ? `Đã lưu từ “${wordText || currentVocabCheck.correctAnswer}” vào danh sách ôn tập!`
        : `Đã bỏ lưu từ “${wordText || currentVocabCheck.correctAnswer}”.`,
      res.saved ? 'success' : 'info',
    );
  }
  const currentVocabHasAnswer = currentQuestion
    ? Boolean(answers[currentQuestion.vocabularyId]?.trim())
    : false;

  async function handleCheckVocabAnswer() {
    if (!attempt || !currentQuestion || checkingVocab || currentVocabCheck) return;
    const rawVal = answers[currentQuestion.vocabularyId]?.trim().slice(0, 100) || null;
    if (!rawVal) return;
    recordCurrentTime();
    setCheckingVocab(true);
    try {
      const checked = await learningApi.checkAnswer(
        attempt.attemptId,
        currentQuestion.vocabularyId,
        rawVal,
      );
      setCheckedVocabResults((prev) => ({
        ...prev,
        [currentQuestion.vocabularyId]: checked,
      }));
      setComboCount((prev) =>
        checked.gradingStatus === 'exact' || checked.gradingStatus === 'near_match' ? prev + 1 : 0,
      );
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Chưa kiểm tra được đáp án, thử lại nhé!',
        'error',
      );
    } finally {
      setCheckingVocab(false);
    }
  }

  function handleCheckReadingComp() {
    if (!currentReadingComp || !currentReadingCompKey) return;
    const picked = readingCompSelection[currentReadingCompKey];
    if (!picked || readingCompResults[currentReadingCompKey] !== undefined) return;
    const ok = picked === currentReadingComp.correctOptionId;
    if (!ok && currentStep?.kind === 'reading_comp' && !currentStep.isRequeue) {
      setRequeuedReadingIds((prev) =>
        prev.includes(currentReadingComp.id) ? prev : [...prev, currentReadingComp.id],
      );
    }
    setReadingCompResults((prev) => ({ ...prev, [currentReadingCompKey]: ok }));
  }

  async function handleSkipVocabAnswer() {
    if (!attempt || !currentQuestion || checkingVocab || currentVocabCheck) return;
    recordCurrentTime();
    setCheckingVocab(true);
    try {
      const checked = await learningApi.checkAnswer(
        attempt.attemptId,
        currentQuestion.vocabularyId,
        null,
      );
      setCheckedVocabResults((prev) => ({
        ...prev,
        [currentQuestion.vocabularyId]: checked,
      }));
      setComboCount(0);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Chưa bỏ qua được câu này, thử lại nhé!',
        'error',
      );
    } finally {
      setCheckingVocab(false);
    }
  }

  function handleSkipReadingComp() {
    if (!currentReadingComp || !currentReadingCompKey) return;
    if (readingCompResults[currentReadingCompKey] !== undefined) return;
    if (currentStep?.kind === 'reading_comp' && !currentStep.isRequeue) {
      setRequeuedReadingIds((prev) =>
        prev.includes(currentReadingComp.id) ? prev : [...prev, currentReadingComp.id],
      );
    }
    setReadingCompResults((prev) => ({ ...prev, [currentReadingCompKey]: false }));
  }

  function handleDisableSpeakingForSession() {
    setSpeakingMuted(true);
    if (currentIndex + 1 < totalSteps) {
      setSwappedReflexIndices((prev) =>
        prev.includes(currentIndex) ? prev : [...prev, currentIndex],
      );
      showToast(
        'Câu phản xạ sẽ chuyển sang chọn đáp án ngay ở câu tiếp theo. Các câu phản xạ còn lại cũng sẽ ở chế độ chọn đáp án.',
        'info',
      );
    } else {
      showToast(
        'Đã chuyển các câu phản xạ nói sang chế độ chọn đáp án cho lượt học này.',
        'info',
      );
    }
  }

  function handleNextQuestion() {
    if (!isReflexStep && !isReadingCompStep) {
      recordCurrentTime();
    }
    setCurrentIndex((prev) => Math.min(totalSteps - 1, prev + 1));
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
      const reflexCorrectCount = reflexQuestions.filter((q) => reflexResults[q.id] === true).length;
      const rcCorrectCount = readingCompItems.filter(
        (r) =>
          readingCompResults[r.id] === true ||
          readingCompResults[`${r.id}:requeue`] === true,
      ).length;
      let totalBonusXp = 0;
      if (reflexQuestions.length > 0 && reflexCorrectCount > 0) {
        try {
          const bonus = await pronunciationApi.submitAttempt({
            mode: 'topic_reflex',
            correctCount: reflexCorrectCount,
            totalQuestions: reflexQuestions.length,
            outcomes: [],
          });
          totalBonusXp += bonus.attempt.xpEarned;
        } catch {
          // ignore
        }
      }
      if (readingCompItems.length > 0 && rcCorrectCount > 0) {
        try {
          const rcBonus = await pronunciationApi.submitAttempt({
            mode: 'reading_comp',
            correctCount: rcCorrectCount,
            totalQuestions: readingCompItems.length,
            outcomes: [],
          });
          totalBonusXp += rcBonus.attempt.xpEarned;
        } catch {
          // ignore
        }
      }
      setReflexBonusXp(totalBonusXp);
      setSubmitResult(result);
      const totalEarnedXp = result.xpEarned + totalBonusXp;
      if (result.passed) {
        if (result.scorePercent === 100) {
          playSfxSequence([
            { kind: 'level', delayMs: 0 },
            ...(totalEarnedXp > 0 ? [{ kind: 'xp' as const, delayMs: 750 }] : []),
          ]);
        } else {
          playSfxSequence([
            { kind: 'finish', delayMs: 0 },
            ...(totalEarnedXp > 0 ? [{ kind: 'xp' as const, delayMs: 650 }] : []),
          ]);
        }
      } else {
        playSfx('retry');
      }
      await invalidateLearningCaches(queryClient);
      void queryClient.invalidateQueries({ queryKey: ['stats', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['stats', 'leaderboard'] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', 'weekly'] });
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
              <span>+{submitResult.xpEarned + reflexBonusXp} XP</span>
            </span>
          </p>
          {reflexBonusXp > 0 && (
            <p className="mt-1.5 text-xs font-extrabold text-indigo-700">
              Bao gồm +{reflexBonusXp} XP thưởng từ câu phản xạ nói &amp; đọc hiểu!
            </p>
          )}
          {(reflexQuestions.length > 0 || readingCompItems.length > 0) && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-600">
              <span className="rounded-xl bg-white px-3 py-1 ring-1 ring-slate-200">
                Từ vựng (mở khóa): {submitResult.correctCount}/{submitResult.totalQuestions}
              </span>
              {readingCompItems.length > 0 && (
                <span className="rounded-xl bg-sky-50 px-3 py-1 text-[#0284C7] ring-1 ring-sky-200">
                  Đọc hiểu:{' '}
                  {
                    readingCompItems.filter(
                      (r) =>
                        readingCompResults[r.id] === true ||
                        readingCompResults[`${r.id}:requeue`] === true,
                    ).length
                  }
                  /{readingCompItems.length}
                </span>
              )}
              {reflexQuestions.length > 0 && (
                <span className="rounded-xl bg-purple-50 px-3 py-1 text-purple-700 ring-1 ring-purple-200">
                  Phản xạ nói: {reflexQuestions.filter((q) => reflexResults[q.id] === true).length}/
                  {reflexQuestions.length}
                </span>
              )}
            </div>
          )}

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

  const liveXp =
    Object.values(checkedVocabResults).reduce(
      (sum, r) => sum + (r.gradingStatus === 'exact' ? 10 : r.gradingStatus === 'near_match' ? 5 : 0),
      0,
    ) + reflexBonusXp;
  const progressPct =
    totalSteps > 0 ? Math.round(((currentIndex + (currentVocabCheck ? 1 : 0)) / totalSteps) * 100) : 0;

  const isLastStep = currentIndex >= totalSteps - 1;
  const currentRcChecked =
    isReadingCompStep && currentReadingCompKey
      ? readingCompResults[currentReadingCompKey] !== undefined
      : false;
  const currentRcCorrect =
    isReadingCompStep && currentReadingCompKey
      ? readingCompResults[currentReadingCompKey]
      : undefined;
  const currentRcSelected =
    isReadingCompStep && currentReadingCompKey
      ? readingCompSelection[currentReadingCompKey] ?? null
      : null;

  // Determine Duolingo bottom bar tone & content
  let barState: 'idle' | 'correct' | 'near' | 'wrong' = 'idle';
  let barTitle = '';
  let barSubtitle = '';
  let canCheck = false;
  let isChecked = false;
  let onCheckAction: (() => void) | null = null;
  let onSkipAction: (() => void) | null = null;

  if (isReadingCompStep && currentReadingComp) {
    if (!currentRcChecked) {
      barState = 'idle';
      canCheck = Boolean(currentRcSelected);
      onCheckAction = handleCheckReadingComp;
      onSkipAction = handleSkipReadingComp;
    } else {
      isChecked = true;
      const rightOpt = currentReadingComp.options.find(
        (o) => o.id === currentReadingComp.correctOptionId,
      );
      if (currentRcCorrect) {
        barState = 'correct';
        barTitle = 'Chính xác!';
        barSubtitle = currentReadingComp.explanationVi || '';
      } else {
        barState = 'wrong';
        barTitle = rightOpt ? `Đáp án đúng: ${rightOpt.text}` : 'Chưa đúng rồi!';
        barSubtitle =
          currentReadingComp.explanationVi ||
          'Hãy xem cụm chữ xanh trong đoạn văn — câu này sẽ lặp lại ở cuối bài.';
      }
    }
  } else if (isReflexStep && currentReflex) {
    const rRes = reflexResults[currentReflex.id];
    if (rRes === true) {
      barState = 'correct';
      barTitle = 'Chính xác!';
      barSubtitle = 'Bạn phản xạ câu đáp rất tốt!';
      isChecked = true;
    } else if (rRes === false) {
      const rightOpt = currentReflex.options.find(
        (o) => o.id === currentReflex.correctOptionId,
      );
      barState = 'wrong';
      barTitle = rightOpt ? `Đáp án đúng: ${rightOpt.text}` : 'Chưa đúng rồi!';
      barSubtitle = 'Nghe lại câu hỏi để quen phản xạ hơn nhé.';
      isChecked = true;
    } else if (speakingMuted) {
      const pickedOpt = reflexSelection[currentReflex.id] ?? null;
      barState = 'idle';
      isChecked = false;
      canCheck = Boolean(pickedOpt);
      onCheckAction = () => {
        if (!pickedOpt) return;
        const ok = pickedOpt === currentReflex.correctOptionId;
        setReflexResults((prev) => ({ ...prev, [currentReflex.id]: ok }));
      };
      onSkipAction = () => {
        setReflexResults((prev) => ({ ...prev, [currentReflex.id]: false }));
      };
    } else {
      barState = 'idle';
      isChecked = true; // Allow moving on after reflex
      onSkipAction = handleDisableSpeakingForSession;
    }
  } else if (currentQuestion) {
    if (!currentVocabCheck) {
      barState = 'idle';
      canCheck = currentVocabHasAnswer && !checkingVocab;
      onCheckAction = () => void handleCheckVocabAnswer();
      onSkipAction = () => void handleSkipVocabAnswer();
    } else {
      isChecked = true;
      if (currentVocabCheck.gradingStatus === 'exact') {
        barState = 'correct';
        barTitle = 'Chính xác!';
        barSubtitle = '';
      } else if (currentVocabCheck.gradingStatus === 'incorrect') {
        barState = 'wrong';
        barTitle = 'Đáp án đúng:';
        barSubtitle = currentVocabCheck.correctAnswer;
      } else {
        barState = 'near';
        barTitle = 'Gần đúng rồi!';
        barSubtitle = `Đáp án chuẩn: ${currentVocabCheck.correctAnswer}`;
      }
    }
  }

  return (
    <div className="plab-page">
      {/* Accessible heading contract */}
      <h1 className="sr-only">Thực hành Bước 2</h1>

      <div className="plab-shell">
        {/* Practice Lab Top Progress Header */}
        <header className="plab-header">
          <Link
            to={`/courses/${lessonId}/study`}
            aria-label="Thoát về bài học"
            title="Thoát về bài học"
            className="plab-quiet-btn"
          >
            <X className="h-5 w-5" />
          </Link>

          <div className="plab-track">
            <div
              className="plab-track-fill"
              style={{ width: `${Math.max(progressPct, 5)}%` }}
            />
          </div>

          <strong className="plab-count">
            {currentIndex + 1} / {totalSteps}
          </strong>

          <PracticeLabXpBadge xp={liveXp} badgeRef={xpBadgeRef} />

          {speakingMuted && (
            <button
              type="button"
              onClick={() => {
                setSpeakingMuted(false);
                showToast('Đã bật lại các câu phản xạ nói cho lượt học này.', 'success');
              }}
              title="Bấm để bật lại bài nói"
              className="plab-btn !px-2.5 !py-1.5 !text-xs"
            >
              <MicOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Bật lại nói</span>
            </button>
          )}
        </header>

        {/* Tactile 4-mode switcher */}
        <PracticeLabModeNav
          selectedMode={selectedPracticeMode}
          disabled={switchingMode}
          onSelect={(mode) => void handleSelectPracticeMode(mode)}
        />

        <main className="space-y-5">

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

      {isReadingCompStep && currentReadingComp && currentStep?.kind === 'reading_comp' && (
        <section
          key={`reading-comp-${currentReadingCompKey}`}
          className="duo-scene-pop rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:p-9"
        >
          <div className="mb-6 flex items-center gap-4 border-b-2 border-slate-100 pb-5">
            <div className="duo-hero-float shrink-0">
              <MimiMascot
                mood={
                  readingCompResults[currentReadingCompKey] === undefined
                    ? 'listen'
                    : readingCompResults[currentReadingCompKey]
                      ? 'cheer'
                      : 'think'
                }
                size={74}
                alt="Mèo Mimi đồng hành đọc nghe hiểu"
              />
            </div>
            <div>
              <span className="rounded-xl bg-sky-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#0284C7]">
                Đọc &amp; Nghe hiểu ngữ cảnh
              </span>
              <h2 className="mt-1.5 font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
                Đọc hoặc nghe đoạn ngắn rồi chọn ý đúng nhé!
              </h2>
            </div>
          </div>

          <ReadingCompStage
            item={currentReadingComp}
            answered={currentRcChecked}
            isCorrect={readingCompResults[currentReadingCompKey] ?? null}
            isRequeue={currentStep.isRequeue}
            selectedId={currentRcSelected}
            onSelect={(optId) =>
              setReadingCompSelection((prev) => ({
                ...prev,
                [currentReadingCompKey]: optId,
              }))
            }
          />
        </section>
      )}

      {isReflexStep && currentReflex && (
        <section
          key={`reflex-${currentReflex.id}`}
          className="duo-scene-pop rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:p-9"
        >
          <div className="mb-6 flex items-center gap-4 border-b-2 border-slate-100 pb-5">
            <div className="duo-hero-float shrink-0">
              <MimiMascot
                mood={
                  reflexResults[currentReflex.id] === undefined
                    ? 'listen'
                    : reflexResults[currentReflex.id]
                      ? 'cheer'
                      : 'think'
                }
                size={74}
                alt="Mèo Mimi đồng hành phản xạ nói"
              />
            </div>
            <div>
              <span className="rounded-xl bg-purple-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-purple-700">
                Phản xạ nói • Nghe &amp; đáp
              </span>
              <h2 className="mt-1.5 font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
                Nghe câu hỏi rồi nói câu trả lời phù hợp nhé!
              </h2>
            </div>
          </div>

          <TopicReflexStage
            question={currentReflex}
            answered={reflexResults[currentReflex.id] !== undefined}
            isCorrect={reflexResults[currentReflex.id] ?? null}
            forceManualMode={speakingMuted}
            selectedOptionId={speakingMuted ? reflexSelection[currentReflex.id] ?? null : undefined}
            onSelectOption={
              speakingMuted
                ? (optId) =>
                    setReflexSelection((prev) => ({ ...prev, [currentReflex.id]: optId }))
                : undefined
            }
            onAnswered={(qId, ok) =>
              setReflexResults((prev) => ({ ...prev, [qId]: ok }))
            }
          />
        </section>
      )}

      {currentQuestion && (
        <PracticeLabVocabCard
          questionKey={`vocab-${currentIndex}-${currentQuestion.vocabularyId}-${currentQuestion.practiceMode}`}
          exerciseType={currentQuestion.practiceMode}
          wordForAudio={currentQuestion.prompt.word ?? ''}
          displayWord={currentQuestion.prompt.word ?? ''}
          phonetic={currentQuestion.prompt.phonetic}
          partOfSpeech={currentQuestion.prompt.partOfSpeech}
          vietnameseMeaning={currentQuestion.prompt.vietnameseMeaning}
          clozeSentence={currentQuestion.prompt.clozeExampleEn ?? null}
          fullExampleSentence={
            currentQuestion.prompt.clozeExampleEn && currentQuestion.prompt.word
              ? currentQuestion.prompt.clozeExampleEn.replace(/_{3,}/g, currentQuestion.prompt.word)
              : null
          }
          audioUrl={currentQuestion.prompt.audioUrl}
          options={currentQuestion.prompt.options}
          value={answers[currentQuestion.vocabularyId] ?? ''}
          onChange={(val) =>
            setAnswers((prev) => ({
              ...prev,
              [currentQuestion.vocabularyId]: val,
            }))
          }
          checked={Boolean(currentVocabCheck)}
          outcome={
            currentVocabCheck
              ? ((currentVocabCheck.gradingStatus === 'incorrect'
                  ? 'wrong'
                  : currentVocabCheck.gradingStatus) as PracticeLabCheckOutcome)
              : null
          }
          correctAnswer={currentVocabCheck?.correctAnswer}
          feedbackMessage={currentVocabCheck?.feedbackMessage}
          comboCount={comboCount}
          checking={checkingVocab}
          isLastStep={isLastStep}
          xpBadgeRef={xpBadgeRef}
          isSaved={currentVocabIsSaved}
          onToggleSave={handleToggleSaveCurrentWord}
          onCheck={() => void handleCheckVocabAnswer()}
          onSkip={() => void handleSkipVocabAnswer()}
          onContinue={isLastStep ? () => void handleSubmit() : handleNextQuestion}
          continueLabel={
            isLastStep
              ? alreadySubmitted
                ? 'Đã nộp bài'
                : submitting
                  ? 'Đang chấm...'
                  : 'Nộp bài'
              : 'Tiếp tục'
          }
        />
      )}
        </main>

        <p className="plab-note">
          LexiTag · Dùng phím 1–4 để chọn trắc nghiệm và Enter để kiểm tra
        </p>
      </div>

      {/* VS Code-style Right AI Side Panel for instant question help */}
      <AiSidePanel
        docked={false}
        contextHints={
          currentQuestion && currentVocabCheck
            ? [
                `Giải thích từ "${currentQuestion.prompt.word || currentVocabCheck.correctAnswer}" dễ hiểu`,
                `Cho 2 câu ví dụ với "${currentQuestion.prompt.word || currentVocabCheck.correctAnswer}"`,
                `Cách phân biệt từ dễ nhầm với "${currentQuestion.prompt.word || currentVocabCheck.correctAnswer}"`,
              ]
            : currentQuestion?.prompt.word && currentQuestion.practiceMode === 'multiple_choice'
              ? [
                  `Gợi ý cách nhớ từ "${currentQuestion.prompt.word}" (không lộ đáp án)`,
                  `Loại từ và ngữ cảnh hay dùng của "${currentQuestion.prompt.word}"`,
                  `Cho ví dụ thực tế dễ hiểu`,
                ]
              : undefined
        }
      />

      {/* Bottom dock kept only for embedded reading comprehension & speaking reflex steps */}
      {!currentQuestion && (
        <PracticeActionDock
          state={barState}
          title={barTitle}
          subtitle={barSubtitle}
          isChecked={isChecked}
          onSkip={onSkipAction ?? undefined}
          skipDisabled={checkingVocab}
          showCantSpeakButton={isReflexStep && !speakingMuted && barState === 'idle'}
          onCantSpeak={onSkipAction ?? undefined}
          showSaveWord={false}
          isWordSaved={false}
          onToggleSaveWord={handleToggleSaveCurrentWord}
          showCheckButton={Boolean(onCheckAction)}
          canCheck={canCheck}
          checking={checkingVocab}
          onCheck={onCheckAction ?? undefined}
          isLastStep={isLastStep}
          onNext={handleNextQuestion}
          onSubmit={() => void handleSubmit()}
          submitLabel={
            alreadySubmitted ? 'Đã nộp bài' : submitting ? 'Đang chấm...' : 'Nộp bài'
          }
          submitDisabled={submitting || alreadySubmitted}
        />
      )}
    </div>
  );
}
