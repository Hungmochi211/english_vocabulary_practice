import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  posPracticeApi,
  type CheckedPosAnswerResult,
  type CorePartOfSpeech,
  type InProgressPosAttempt,
  type PosPracticeMode,
  type StartPosAttemptResponse,
  type SubmitPosAttemptResponse,
} from '@/services/api/posPractice.api';
import { aiChatApi } from '@/services/api/aiChat.api';
import { ApiError } from '@/services/api/httpClient';
import { invalidateLearningCaches } from '@/app/queryClient';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { DuoFlameIcon } from '@/components/common/DuoIcons';
import { useNavigationGuard } from '@/components/layout/NavigationGuardContext';
import type { CefrLevel } from '@/types/models';
import { CatCoachMascot } from './CatCoachMascot';
import { InteractiveClozeSentence } from './InteractiveClozeSentence';
import { InteractiveSentenceLookup } from '@/components/common/InteractiveSentenceLookup';
import { PosAiSidebarPanel, PostCheckAiActions } from './PosAiHelpPanel';
import { PosConfusionMatrixCard } from './PosConfusionMatrixCard';
import { CORE_POS_ORDER, formatGrammarClueTag, POS_THEME } from './posTheme';

const ACTIVE_ATTEMPT_STORAGE_KEY = 'lexitag:pos:active_attempt_v1';
const LEVEL_OPTIONS: Array<CefrLevel | ''> = ['', 'A1', 'A2', 'B1', 'B2'];
const COUNT_OPTIONS = [5, 10, 15, 20];

const PRACTICE_MODES: Array<{
  id: PosPracticeMode;
  title: string;
  desc: string;
  accent: string;
}> = [
  {
    id: 'standard',
    title: 'Luyện tiêu chuẩn',
    desc: 'Trộn ngẫu nhiên 254 họ từ theo chủ đề, cấp độ và từ loại.',
    accent:
      'border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] text-[var(--lc-accent-fg)] ring-1 ring-[var(--lc-accent-border)]',
  },
  {
    id: 'weakness_drill',
    title: 'Luyện bù điểm yếu',
    desc: 'Ưu tiên các câu bạn đang làm sai và từ loại hay nhầm lẫn nhất.',
    accent:
      'border-[var(--lc-warn-border)] bg-[var(--lc-warn-bg)] text-[var(--lc-warn-fg)] ring-1 ring-[var(--lc-warn-border)]',
  },
  {
    id: 'homograph_focus',
    title: '84 họ từ dễ nhầm',
    desc: 'Tập trung các họ từ đa chức năng (back, fast, risk, light...) theo ngữ cảnh.',
    accent:
      'border-[var(--lc-pos-adv-border)] bg-[var(--lc-pos-adv-bg)] text-[var(--lc-pos-adv-fg)] ring-1 ring-[var(--lc-pos-adv-border)]',
  },
];

interface PendingFlight {
  formId: number;
  text: string;
  direction: 'to-blank' | 'to-bank';
  startCenterX: number;
  startCenterY: number;
  startWidth: number;
  startHeight: number;
}

interface FlyingChipState {
  id: number;
  formId: number;
  text: string;
  fromCenterX: number;
  fromCenterY: number;
  fromWidth: number;
  fromHeight: number;
  toCenterX: number;
  toCenterY: number;
  toWidth: number;
  toHeight: number;
  direction: 'to-blank' | 'to-bank';
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function saveActiveAttemptMeta(attemptId: number, elapsedSeconds: number): void {
  try {
    window.sessionStorage.setItem(
      ACTIVE_ATTEMPT_STORAGE_KEY,
      JSON.stringify({ attemptId, elapsedSeconds }),
    );
  } catch {
    // Ignore storage restriction
  }
}

function readActiveAttemptMeta(): { attemptId: number; elapsedSeconds: number } | null {
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_ATTEMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { attemptId?: unknown; elapsedSeconds?: unknown };
    if (typeof parsed.attemptId === 'number' && parsed.attemptId > 0) {
      return {
        attemptId: parsed.attemptId,
        elapsedSeconds:
          typeof parsed.elapsedSeconds === 'number' && parsed.elapsedSeconds >= 0
            ? parsed.elapsedSeconds
            : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function clearActiveAttemptMeta(): void {
  try {
    window.sessionStorage.removeItem(ACTIVE_ATTEMPT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function PosClozePracticePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { play } = useVocabularyAudio();
  const { setGuard } = useNavigationGuard();

  // Filter / Setup states
  const [selectedPos, setSelectedPos] = useState<CorePartOfSpeech | ''>('');
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | ''>('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | ''>('');
  const [selectedMode, setSelectedMode] = useState<PosPracticeMode>('standard');
  const [questionCount, setQuestionCount] = useState<number>(10);

  // Active Practice Session states
  const [attempt, setAttempt] = useState<StartPosAttemptResponse | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedFormId, setSelectedFormId] = useState<number | null>(null);
  const [hintUsedMap, setHintUsedMap] = useState<Record<number, boolean>>({});
  const [checkedMap, setCheckedMap] = useState<Record<number, CheckedPosAnswerResult>>({});
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [resumingId, setResumingId] = useState<number | null>(null);
  const [discardingId, setDiscardingId] = useState<number | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SubmitPosAttemptResponse | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [shakeWrong, setShakeWrong] = useState(false);
  const [celebrateJump, setCelebrateJump] = useState(false);
  const [hintLoading, setHintLoading] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [aiQuotaLabel, setAiQuotaLabel] = useState<{ remaining: number; limit: number } | null>(
    null,
  );

  // Flying-chip FLIP animation refs & states
  const blankSlotRef = useRef<HTMLSpanElement | null>(null);
  const optionBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const optionTextRefs = useRef<Record<number, HTMLSpanElement | null>>({});
  const flyOverlayRef = useRef<HTMLDivElement | null>(null);
  const flyCounterRef = useRef(0);
  const pendingFlightRef = useRef<PendingFlight | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const [flyingChip, setFlyingChip] = useState<FlyingChipState | null>(null);
  const [justLanded, setJustLanded] = useState(false);
  const stayBtnRef = useRef<HTMLButtonElement | null>(null);
  const pendingExitActionRef = useRef<(() => void) | null>(null);
  const questionStartRef = useRef<number>(Date.now());
  const autoResumedOnceRef = useRef(false);

  const filtersQuery = useQuery({
    queryKey: ['pos-practice', 'filters'],
    queryFn: () => posPracticeApi.getFilters(),
  });

  const confusionQuery = useQuery({
    queryKey: ['pos-practice', 'confusion-matrix'],
    queryFn: () => posPracticeApi.getConfusionMatrix(),
  });

  const inProgressQuery = useQuery({
    queryKey: ['pos-practice', 'in-progress'],
    queryFn: () => posPracticeApi.getInProgressAttempts(),
  });

  const historyQuery = useQuery({
    queryKey: ['pos-practice', 'history'],
    queryFn: () => posPracticeApi.getHistory(6),
  });

  useEffect(() => {
    let mounted = true;
    void aiChatApi
      .getQuota()
      .then((q) => {
        if (mounted) {
          setAiQuotaLabel({ remaining: q.dailyRemaining, limit: q.dailyLimit });
        }
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleResumeAttempt = useCallback(
    async (attemptId: number, initialElapsed = 0, silent = false) => {
      setResumingId(attemptId);
      setSessionError(null);
      try {
        const resumed = await posPracticeApi.getAttemptForResume(attemptId);
        const restoredChecked: Record<number, CheckedPosAnswerResult> = {};
        const restoredHints: Record<number, boolean> = {};
        for (const item of resumed.checkedResults) {
          restoredChecked[item.questionId] = item;
          if (item.hintUsed) restoredHints[item.questionId] = true;
        }

        setAttempt({
          attemptId: resumed.attemptId,
          mode: resumed.mode,
          status: 'in_progress',
          totalQuestions: resumed.totalQuestions,
          startedAt: resumed.startedAt,
          questions: resumed.questions,
        });
        setCheckedMap(restoredChecked);
        setHintUsedMap(restoredHints);
        setCurrentIndex(resumed.nextQuestionIndex);

        const activeQ = resumed.questions[resumed.nextQuestionIndex];
        const activeChecked = activeQ ? restoredChecked[activeQ.questionId] : undefined;
        setSelectedFormId(activeChecked?.selectedFormId ?? null);
        setSummary(null);
        setElapsedSeconds(initialElapsed);
        setFlyingChip(null);
        questionStartRef.current = Date.now();
        saveActiveAttemptMeta(resumed.attemptId, initialElapsed);

        if (!silent) {
          showToast(
            `Đã khôi phục phiên đang dở (${resumed.answeredCount}/${resumed.totalQuestions} câu)!`,
            'success',
          );
        }
      } catch (err) {
        clearActiveAttemptMeta();
        if (!silent) {
          showToast(
            err instanceof ApiError
              ? err.message
              : 'Không thể khôi phục phiên đang dở này.',
            'error',
          );
        }
      } finally {
        setResumingId(null);
      }
    },
    [showToast],
  );

  // Auto-restore active attempt if user reloads the browser tab mid-session
  useEffect(() => {
    if (autoResumedOnceRef.current || attempt || summary) return;
    autoResumedOnceRef.current = true;
    const saved = readActiveAttemptMeta();
    if (saved) {
      void handleResumeAttempt(saved.attemptId, saved.elapsedSeconds, true);
    }
  }, [attempt, summary, handleResumeAttempt]);

  useEffect(() => {
    if (!attempt || summary) return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        saveActiveAttemptMeta(attempt.attemptId, next);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, summary]);

  const isSessionActive = Boolean(attempt && !summary);

  // Intercept sidebar / menu navigation while an active POS practice session is in progress
  useEffect(() => {
    if (!isSessionActive) {
      pendingExitActionRef.current = null;
      setGuard(null);
      return undefined;
    }

    setGuard((proceed) => {
      pendingExitActionRef.current = proceed;
      setShowExitConfirm(true);
    });

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      setGuard(null);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isSessionActive, setGuard]);

  // Focus primary "Ở lại luyện tiếp" button & support Escape close for exit confirm modal
  useEffect(() => {
    if (!showExitConfirm) return undefined;
    stayBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        pendingExitActionRef.current = null;
        setShowExitConfirm(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showExitConfirm]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  // Measure TRUE destination rect synchronously after React commits selectedFormId (FLIP)
  useLayoutEffect(() => {
    const pending = pendingFlightRef.current;
    if (!pending) return;
    pendingFlightRef.current = null;

    const targetEl =
      pending.direction === 'to-blank'
        ? blankSlotRef.current
        : (optionTextRefs.current[pending.formId] ?? optionBtnRefs.current[pending.formId]);
    if (!targetEl) return;

    const targetRect = targetEl.getBoundingClientRect();
    if (targetRect.width === 0 || targetRect.height === 0) return;

    const toWidth =
      pending.direction === 'to-blank'
        ? Math.max(targetRect.width, 84)
        : Math.max(targetRect.width + 28, 84);
    const toHeight =
      pending.direction === 'to-blank' ? Math.max(targetRect.height, 38) : 40;

    flyCounterRef.current += 1;
    setFlyingChip({
      id: flyCounterRef.current,
      formId: pending.formId,
      text: pending.text,
      fromCenterX: pending.startCenterX,
      fromCenterY: pending.startCenterY,
      fromWidth: pending.startWidth,
      fromHeight: pending.startHeight,
      toCenterX: targetRect.left + targetRect.width / 2,
      toCenterY: targetRect.top + targetRect.height / 2,
      toWidth,
      toHeight,
      direction: pending.direction,
    });
  }, [selectedFormId]);

  // Animate flying word chip along a true sampled quadratic Bézier parabolic arc
  useLayoutEffect(() => {
    if (!flyingChip) return undefined;
    const el = flyOverlayRef.current;
    if (!el || typeof el.animate !== 'function') {
      const t = window.setTimeout(() => setFlyingChip(null), 50);
      return () => window.clearTimeout(t);
    }

    const dx = flyingChip.toCenterX - flyingChip.fromCenterX;
    const dy = flyingChip.toCenterY - flyingChip.fromCenterY;
    const dist = Math.hypot(dx, dy);
    const arcLift =
      flyingChip.direction === 'to-blank'
        ? Math.min(68, Math.max(26, dist * 0.2))
        : Math.min(34, Math.max(14, dist * 0.1));

    const ctrlX = dx * 0.48;
    const ctrlY = Math.min(0, dy) - arcLift;
    const peakTilt =
      Math.sign(dx || 1) * (flyingChip.direction === 'to-blank' ? -5.5 : 3.2);
    const duration =
      flyingChip.direction === 'to-blank'
        ? Math.round(Math.min(410, Math.max(290, 240 + dist * 0.26)))
        : Math.round(Math.min(320, Math.max(230, 190 + dist * 0.2)));

    const steps = 8;
    const keyframes: Keyframe[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const rawT = i / steps;
      // Smooth cubic ease-out-quint blend so flight accelerates crisply then cushions softly in
      const t = 1 - Math.pow(1 - rawT, 2.35);
      const inv = 1 - t;
      const x = 2 * inv * t * ctrlX + t * t * dx;
      const y = 2 * inv * t * ctrlY + t * t * dy;

      const midBell = Math.sin(rawT * Math.PI);
      const widthScale =
        1 + ((flyingChip.toWidth / Math.max(1, flyingChip.fromWidth)) - 1) * t;
      const heightScale =
        1 + ((flyingChip.toHeight / Math.max(1, flyingChip.fromHeight)) - 1) * t;
      const popScale =
        flyingChip.direction === 'to-blank' ? 1 + 0.08 * midBell : 1 + 0.03 * midBell;
      const tiltDeg = peakTilt * midBell;
      const shadowAlpha = (0.14 + 0.16 * midBell).toFixed(2);
      const shadowBlur = Math.round(8 + 16 * midBell);
      const shadowY = Math.round(4 + 12 * midBell);

      keyframes.push({
        offset: rawT,
        transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0px) rotate(${tiltDeg.toFixed(2)}deg) scale(${(widthScale * popScale).toFixed(3)}, ${(heightScale * popScale).toFixed(3)})`,
        boxShadow: `0 ${shadowY}px ${shadowBlur}px -2px rgba(194, 65, 12, ${shadowAlpha})`,
        opacity: rawT === 1 && flyingChip.direction === 'to-bank' ? 0.92 : 1,
      });
    }

    const anim = el.animate(keyframes, {
      duration,
      easing: 'linear',
      fill: 'forwards',
    });

    let completed = false;
    const finishFlight = () => {
      if (completed) return;
      completed = true;
      const wasToBlank = flyingChip.direction === 'to-blank';
      setFlyingChip(null);
      if (wasToBlank) {
        setJustLanded(true);
        if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = window.setTimeout(() => setJustLanded(false), 340);
      }
    };

    anim.onfinish = finishFlight;
    anim.oncancel = () => {
      completed = true;
    };
    const safetyTimer = window.setTimeout(finishFlight, duration + 140);

    return () => {
      window.clearTimeout(safetyTimer);
      anim.cancel();
    };
  }, [flyingChip]);

  const currentQuestion = attempt?.questions[currentIndex] ?? null;
  const currentChecked = currentQuestion ? checkedMap[currentQuestion.questionId] ?? null : null;

  const selectedOption = useMemo(() => {
    if (!currentQuestion || selectedFormId === null) return null;
    return currentQuestion.options.find((o) => o.formId === selectedFormId) ?? null;
  }, [currentQuestion, selectedFormId]);

  const matchingQuestionCount = useMemo<number | null>(() => {
    const combos = filtersQuery.data?.combinations;
    if (!Array.isArray(combos)) return null;
    return combos.reduce((sum, combo) => {
      if (selectedTopicId !== '' && combo.topicId !== Number(selectedTopicId)) return sum;
      if (selectedLevel !== '' && combo.cefrLevel !== selectedLevel) return sum;
      if (selectedPos !== '' && combo.targetPos !== selectedPos) return sum;
      if (selectedMode === 'homograph_focus' && !combo.requiresPosLabel) return sum;
      return sum + combo.count;
    }, 0);
  }, [filtersQuery.data, selectedTopicId, selectedLevel, selectedPos, selectedMode]);

  const effectiveQuestionCount =
    matchingQuestionCount !== null
      ? Math.min(questionCount, matchingQuestionCount)
      : questionCount;

  const hasActiveFilters =
    selectedPos !== '' ||
    selectedLevel !== '' ||
    selectedTopicId !== '' ||
    selectedMode !== 'standard';

  function handleResetFilters() {
    setSelectedPos('');
    setSelectedLevel('');
    setSelectedTopicId('');
    setSelectedMode('standard');
  }

  const queueChipFlight = useCallback(
    (formId: number, text: string, direction: 'to-blank' | 'to-bank'): void => {
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        pendingFlightRef.current = null;
        return;
      }

      const sourceEl =
        direction === 'to-blank'
          ? (optionTextRefs.current[formId] ?? optionBtnRefs.current[formId])
          : blankSlotRef.current;
      if (!sourceEl) {
        pendingFlightRef.current = null;
        return;
      }

      const rect = sourceEl.getBoundingClientRect();
      // Skip in headless/JSDOM where layout rects are 0x0
      if (rect.width === 0 || rect.height === 0) {
        pendingFlightRef.current = null;
        return;
      }

      pendingFlightRef.current = {
        formId,
        text,
        direction,
        startCenterX: rect.left + rect.width / 2,
        startCenterY: rect.top + rect.height / 2,
        startWidth:
          direction === 'to-blank' ? Math.max(rect.width + 28, 84) : Math.max(rect.width, 84),
        startHeight: direction === 'to-blank' ? 40 : Math.max(rect.height, 38),
      };
    },
    [],
  );

  const handleSelectOption = useCallback(
    (formId: number, displayText: string) => {
      if (currentChecked) return;
      if (selectedFormId === formId) {
        queueChipFlight(formId, displayText, 'to-bank');
        setSelectedFormId(null);
        return;
      }
      queueChipFlight(formId, displayText, 'to-blank');
      setSelectedFormId(formId);
    },
    [currentChecked, selectedFormId, queueChipFlight],
  );

  const handleClearSelection = useCallback(() => {
    if (currentChecked || selectedFormId === null || !selectedOption) return;
    queueChipFlight(selectedFormId, selectedOption.displayText, 'to-bank');
    setSelectedFormId(null);
  }, [currentChecked, selectedFormId, selectedOption, queueChipFlight]);

  // Keyboard shortcuts during active practice: 1-4 select option (with flight!), Enter checks/continues
  useEffect(() => {
    if (!attempt || summary || !currentQuestion || showExitConfirm) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (!currentChecked && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = currentQuestion.options[Number(e.key) - 1];
        if (opt && opt.formId !== selectedFormId) {
          e.preventDefault();
          handleSelectOption(opt.formId, opt.displayText);
        }
        return;
      }

      if (e.key === 'Enter') {
        if (!currentChecked && selectedFormId !== null && !checking) {
          e.preventDefault();
          void handleCheckCurrentAnswer();
        } else if (currentChecked && !submitting) {
          e.preventDefault();
          void handleContinueNext();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  async function handleStartSession(
    overrideMode?: PosPracticeMode,
    options?: { ignoreFilters?: boolean },
  ) {
    const modeToRun = overrideMode ?? selectedMode;
    const ignoreFilters = Boolean(options?.ignoreFilters);
    if (!overrideMode && !ignoreFilters && matchingQuestionCount === 0) {
      return;
    }
    setStarting(true);
    setSessionError(null);
    try {
      const started = await posPracticeApi.startAttempt({
        mode: modeToRun,
        count: questionCount,
        ...(!ignoreFilters && selectedTopicId !== '' ? { topicId: Number(selectedTopicId) } : {}),
        ...(!ignoreFilters && selectedLevel !== '' ? { cefrLevel: selectedLevel } : {}),
        ...(!ignoreFilters && selectedPos !== '' ? { targetPos: selectedPos } : {}),
      });
      setAttempt(started);
      setCurrentIndex(0);
      setSelectedFormId(null);
      setHintUsedMap({});
      setCheckedMap({});
      setSummary(null);
      setElapsedSeconds(0);
      setShakeWrong(false);
      setCelebrateJump(false);
      setFlyingChip(null);
      questionStartRef.current = Date.now();
      saveActiveAttemptMeta(started.attemptId, 0);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Không thể khởi tạo phiên luyện điền từ loại lúc này.';
      showToast(msg, 'error');
    } finally {
      setStarting(false);
    }
  }

  async function handleDiscardAttempt(attemptId: number) {
    setDiscardingId(attemptId);
    try {
      await posPracticeApi.discardInProgressAttempt(attemptId);
      const saved = readActiveAttemptMeta();
      if (saved?.attemptId === attemptId) clearActiveAttemptMeta();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'in-progress'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'history'] }),
      ]);
      showToast('Đã hủy phiên luyện tập đang dở.', 'info');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Không thể hủy phiên này lúc này.',
        'error',
      );
    } finally {
      setDiscardingId(null);
    }
  }

  async function handleCheckCurrentAnswer() {
    if (!attempt || !currentQuestion || selectedFormId === null || checking || currentChecked) {
      return;
    }
    setChecking(true);
    setSessionError(null);
    setFlyingChip(null);
    const responseTimeMs = Math.min(300000, Math.max(0, Date.now() - questionStartRef.current));
    try {
      const checked = await posPracticeApi.checkAnswer(attempt.attemptId, {
        questionId: currentQuestion.questionId,
        selectedFormId,
        hintUsed: Boolean(hintUsedMap[currentQuestion.questionId]),
        responseTimeMs,
      });

      setCheckedMap((prev) => ({ ...prev, [currentQuestion.questionId]: checked }));

      if (checked.isCorrect) {
        setCelebrateJump(true);
        window.setTimeout(() => setCelebrateJump(false), 620);
      } else {
        setShakeWrong(true);
        window.setTimeout(() => setShakeWrong(false), 720);
      }
    } catch (err) {
      setSessionError(
        err instanceof ApiError ? err.message : 'Không thể kiểm tra đáp án lúc này.',
      );
    } finally {
      setChecking(false);
    }
  }

  async function handleContinueNext() {
    if (!attempt) return;
    const isLast = currentIndex >= attempt.questions.length - 1;
    if (!isLast) {
      const nextIdx = currentIndex + 1;
      const nextQ = attempt.questions[nextIdx];
      const nextChecked = nextQ ? checkedMap[nextQ.questionId] : undefined;
      setCurrentIndex(nextIdx);
      setSelectedFormId(nextChecked?.selectedFormId ?? null);
      setSessionError(null);
      setFlyingChip(null);
      questionStartRef.current = Date.now();
      return;
    }

    setSubmitting(true);
    setSessionError(null);
    try {
      const res = await posPracticeApi.submitAttempt(attempt.attemptId, []);
      clearActiveAttemptMeta();
      setSummary(res);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'confusion-matrix'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'in-progress'] }),
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'history'] }),
        invalidateLearningCaches(queryClient),
      ]);
      showToast(
        `Hoàn tất ${res.correctCount}/${res.totalQuestions} câu (${res.scorePercentage}%)!`,
        'success',
      );
    } catch (err) {
      setSessionError(
        err instanceof ApiError ? err.message : 'Không thể hoàn tất phiên ôn tập lúc này.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleCancelExit() {
    pendingExitActionRef.current = null;
    setShowExitConfirm(false);
  }

  function handleExitToHub() {
    const wasInProgress = Boolean(attempt && !summary);
    setShowExitConfirm(false);
    clearActiveAttemptMeta();
    setAttempt(null);
    setSummary(null);
    setSelectedFormId(null);
    setFlyingChip(null);
    setSessionError(null);
    void confusionQuery.refetch();
    void inProgressQuery.refetch();
    void historyQuery.refetch();
    if (wasInProgress) {
      showToast(
        'Đã lưu tiến độ phiên đang dở — bạn có thể quay lại làm tiếp bất cứ lúc nào!',
        'info',
      );
    }
  }

  function handleConfirmExit() {
    const pendingAction = pendingExitActionRef.current;
    pendingExitActionRef.current = null;
    setGuard(null);
    handleExitToHub();
    if (pendingAction) {
      pendingAction();
    }
  }

  // ============================================================================
  // VIEW 1: SESSION SUMMARY SCREEN (LingoCat Stitch Flat-Warm)
  // ============================================================================
  if (summary && attempt) {
    const wrongCount = summary.results.filter((r) => !r.isCorrect).length;
    return (
      <div className="lingocat-surface min-h-screen w-full pb-14">
        <div className="mx-auto max-w-4xl space-y-6 px-4 pt-6 sm:px-6">
          <section className="rounded-[24px] border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] p-6 text-center shadow-xs sm:p-8">
            <div className="mx-auto w-fit rounded-[20px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] px-5 py-3 shadow-2xs">
              <CatCoachMascot
                variant="stage"
                mood={summary.scorePercentage >= 70 ? 'celebrate' : 'encourage'}
                jumping={summary.scorePercentage >= 70}
                size={158}
              />
            </div>
            <h1 className="mt-4 font-heading text-2xl font-bold text-[var(--lc-text)] sm:text-3xl">
              {summary.scorePercentage >= 80
                ? 'Hoàn thành xuất sắc!'
                : 'Hoàn tất phiên luyện từ loại!'}
            </h1>
            <p className="mt-2 font-heading text-5xl font-extrabold tabular-nums text-[var(--lc-ok-solid)]">
              {summary.scorePercentage}%
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-[var(--lc-text)]">
              <span>
                Đúng {summary.correctCount}/{summary.totalQuestions} câu · Thời gian{' '}
                {formatTimer(elapsedSeconds)}
              </span>
              {summary.streak?.streakQualified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft-2)] px-3 py-1 text-xs font-bold text-[var(--lc-accent-fg)]">
                  <DuoFlameIcon size={15} />
                  <span>Giữ chuỗi {summary.streak.currentStreak} ngày!</span>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs font-medium text-[var(--lc-text-muted)]">
              Điểm số được lưu vào Ma trận Nhầm lẫn 4×4 riêng — không làm ảnh hưởng lịch ôn SM-2 Oxford 3000.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {wrongCount > 0 && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStartSession('weakness_drill')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-[14px] bg-[var(--lc-accent)] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--lc-accent-hover)] disabled:opacity-60"
                >
                  <Target className="h-4.5 w-4.5" />
                  <span>Luyện bù điểm yếu ({wrongCount} câu sai)</span>
                </button>
              )}
              <button
                type="button"
                disabled={starting}
                onClick={() => void handleStartSession(selectedMode)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[14px] bg-[var(--lc-ok-solid)] px-6 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--lc-ok-solid-hover)] disabled:opacity-60"
              >
                <RefreshCw className="h-4.5 w-4.5" />
                <span>Làm phiên mới</span>
              </button>
              <button
                type="button"
                onClick={handleExitToHub}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[14px] border border-[var(--lc-border)] bg-[var(--lc-surface)] px-6 py-3 text-sm font-semibold text-[var(--lc-text)] transition-colors hover:bg-[var(--lc-surface-subtle)]"
              >
                <span>Về bảng chọn chủ đề</span>
              </button>
            </div>
          </section>

          {confusionQuery.data && (
            <PosConfusionMatrixCard
              data={confusionQuery.data}
              onStartWeaknessDrill={() =>
                void handleStartSession('weakness_drill', { ignoreFilters: true })
              }
            />
          )}

          {/* Detailed Per-Question Review with AI Assistance */}
          <section className="rounded-[24px] border border-[var(--lc-border)] bg-[var(--lc-surface)] p-5 shadow-xs sm:p-6">
            <h2 className="font-heading text-xl font-bold text-[var(--lc-text)]">
              Xem lại từng câu &amp; Hỏi Trợ giảng AI
            </h2>
            <div className="mt-4 space-y-4">
              {summary.results.map((item, idx) => {
                const expMeta = POS_THEME[item.expectedPos];
                const expectedOpt = item.options.find((o) => o.formId === item.expectedFormId);
                const selectedOpt = item.options.find((o) => o.formId === item.selectedFormId);

                return (
                  <article
                    key={item.questionId}
                    className={`rounded-[18px] border p-4 ${
                      item.isCorrect
                        ? 'border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)]'
                        : 'border-[var(--lc-err-border)] bg-[var(--lc-err-bg)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface)] text-xs font-bold text-[var(--lc-text)]">
                          {idx + 1}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${expMeta.badge}`}
                        >
                          {expMeta.shortVi}
                        </span>
                        <span className="text-xs font-semibold text-[var(--lc-text-muted)]">
                          {item.questionCode} · Họ từ: <strong className="text-[var(--lc-text)]">{item.rootWord}</strong>
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          item.isCorrect
                            ? 'border-[var(--lc-ok-border)] bg-[var(--lc-surface)] text-[var(--lc-ok-fg)]'
                            : 'border-[var(--lc-err-border)] bg-[var(--lc-surface)] text-[var(--lc-err-fg)]'
                        }`}
                      >
                        {item.isCorrect ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        {item.isCorrect ? 'Chính xác' : 'Cần xem lại'}
                      </span>
                    </div>

                    <p className="mt-2.5 text-base font-bold text-[var(--lc-text)]">
                      <InteractiveSentenceLookup
                        text={item.completedSentence}
                        sourceContextType="pos_cloze"
                        inline
                        onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
                      />
                    </p>
                    <p className="mt-1 text-sm font-medium text-[var(--lc-text-secondary)]">
                      {item.translationVi}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[var(--lc-text-secondary)]">
                      <span>
                        Đáp án đúng:{' '}
                        <strong className="text-[var(--lc-ok-fg)]">{expectedOpt?.displayText}</strong>
                      </span>
                      {!item.isCorrect && (
                        <span>
                          Bạn chọn:{' '}
                          <strong className="text-[var(--lc-err-fg)]">
                            {selectedOpt ? selectedOpt.displayText : '(Bỏ trống)'}
                          </strong>
                        </span>
                      )}
                      {item.grammarClueTag && (
                        <span className="text-[var(--lc-text-muted)]">
                          • {formatGrammarClueTag(item.grammarClueTag)}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-xs font-medium text-[var(--lc-text-secondary)]">
                      💡 {item.explanationVi}
                    </p>

                    <div className="mt-3 border-t border-[var(--lc-border)] pt-3">
                      <PostCheckAiActions
                        result={item}
                        onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: ACTIVE LINGOCAT STITCH PRACTICE STAGE (2-COLUMN: LEFT QUIZ + RIGHT AI)
  // ============================================================================
  if (attempt && currentQuestion) {
    const answeredTotal = Object.keys(checkedMap).length;
    const progressPct = Math.round(
      (Math.max(answeredTotal, currentIndex + (currentChecked ? 1 : 0)) /
        Math.max(1, attempt.questions.length)) *
        100,
    );
    const isLast = currentIndex >= attempt.questions.length - 1;
    const expectedOptAfterCheck = currentChecked
      ? currentChecked.options.find((o) => o.formId === currentChecked.expectedFormId)
      : null;

    return (
      <div className="lingocat-surface min-h-screen w-full">
        {/* Flying Word Chip Overlay (Smooth FLIP parabolic Bézier arc) */}
        {flyingChip && (
          <div
            key={flyingChip.id}
            ref={flyOverlayRef}
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: `${flyingChip.fromCenterX - flyingChip.fromWidth / 2}px`,
              top: `${flyingChip.fromCenterY - flyingChip.fromHeight / 2}px`,
              width: `${flyingChip.fromWidth}px`,
              height: `${flyingChip.fromHeight}px`,
              zIndex: 60,
              pointerEvents: 'none',
              transformOrigin: 'center center',
              willChange: 'transform, box-shadow',
            }}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-[14px] border-2 border-[var(--lc-accent)] bg-[var(--lc-accent-soft)] px-3.5 font-heading text-[17px] font-bold text-[var(--lc-accent-strong)]"
          >
            {flyingChip.text}
          </div>
        )}

        <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-7">
          {/* Top Progress Header */}
          <header className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                pendingExitActionRef.current = null;
                setShowExitConfirm(true);
              }}
              title="Lưu tạm và quay về bảng chọn"
              aria-label="Đóng bài tập và lưu tiến độ"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-muted)] transition-colors duration-150 hover:bg-[var(--lc-surface-subtle)] hover:text-[var(--lc-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lc-accent)]"
            >
              <X className="h-5 w-5" />
            </button>

            <div
              className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--lc-track)]"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tiến độ bài học"
            >
              <div
                className="h-full rounded-full bg-[var(--lc-ok-solid)] transition-all duration-300"
                style={{ width: `${Math.max(progressPct, 6)}%` }}
              />
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span
                role="status"
                className="inline-flex items-center rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] px-3.5 py-1.5 text-[13px] font-semibold tabular-nums text-[var(--lc-text)]"
              >
                Câu {currentIndex + 1} / {attempt.questions.length}
              </span>

              <span
                role="status"
                className="hidden items-center gap-1.5 rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] px-3.5 py-1.5 text-[12px] font-medium tabular-nums text-[var(--lc-text)] sm:inline-flex"
              >
                <Clock className="h-3.5 w-3.5 text-[var(--lc-pos-n-bar)]" />
                <span className="font-mono">{formatTimer(elapsedSeconds)}</span>
              </span>
            </div>
          </header>

          {/* Main 2-Column Quiz & AI Companion Grid
              - Desktop (lg+): items-start + grid-rows-[auto_1fr] keeps Question, 4 Options, and Check/Continue
                tightly stacked on the left without stretching whitespace when right AI cards expand.
              - Mobile (< lg): pre-check places compact AI Socratic Hint bar directly under the sentence
                (above the 4 options); post-check prioritizes Options + Feedback/Continue right under the sentence. */}
          <main
            data-testid="pos-practice-grid"
            className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-6"
          >
            {/* BLOCK 1 (Desktop Left Top / Mobile Order 1): Title & Interactive Sentence Card */}
            <div className="order-1 flex flex-col gap-4 lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:gap-5">
              <div className="flex flex-col gap-1.5">
                <h1 className="font-heading text-[22px] leading-[30px] font-bold tracking-[-0.3px] text-[var(--lc-text)] sm:text-[28px] sm:leading-[36px]">
                  Chọn từ còn khuyết vào chỗ trống
                </h1>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--lc-text-muted)]">
                  <span>Phím 1–4 chọn · Enter kiểm tra</span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] px-2.5 py-0.5 text-xs font-medium text-[var(--lc-text-muted)]">
                    Họ từ: <strong className="font-semibold text-[var(--lc-text)]">{currentQuestion.rootWord}</strong>
                    <span className="opacity-75">({currentQuestion.coreMeaningVi})</span>
                  </span>
                </div>
              </div>

              {/* Animated Mini Cat + Elevated Question Card */}
              <InteractiveClozeSentence
                question={currentQuestion}
                selectedOption={selectedOption}
                checkedResult={currentChecked}
                shakeWrong={shakeWrong}
                celebrateJump={celebrateJump}
                isHintLoading={hintLoading}
                isFlyingToBlank={flyingChip?.direction === 'to-blank'}
                justLanded={justLanded}
                blankSlotRef={blankSlotRef}
                onClearSelection={handleClearSelection}
                onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
              />

              {sessionError && (
                <div
                  role="alert"
                  className="rounded-[14px] border border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] px-4 py-3 text-sm font-semibold text-[var(--lc-err-fg)]"
                >
                  {sessionError}
                </div>
              )}
            </div>

            {/* BLOCK 2 (Desktop Left Bottom / Mobile Order 3 pre-check, Order 2 post-check): 2x2 Options + Check/Feedback */}
            <div
              data-testid="pos-options-and-actions"
              className={`flex flex-col gap-4 self-start lg:order-none lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:gap-5 ${
                currentChecked ? 'order-2' : 'order-3'
              }`}
            >
              {/* 2x2 Options Grid (ZERO POS spoiler before check!) */}
              <section
                aria-label="Các lựa chọn từ"
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              >
                {currentQuestion.options.map((opt, idx) => {
                  const isUsed = selectedFormId === opt.formId;
                  const fullOpt = currentChecked?.options.find((o) => o.formId === opt.formId);
                  const isExpected = currentChecked?.expectedFormId === opt.formId;
                  const isWrongSelected =
                    currentChecked && isUsed && !currentChecked.isCorrect;

                  const optionStyle = currentChecked
                    ? isExpected
                      ? 'border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] text-[var(--lc-ok-fg)]'
                      : isWrongSelected
                        ? 'border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] text-[var(--lc-err-fg)]'
                        : 'border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] text-[var(--lc-text-muted)] opacity-75'
                    : isUsed
                      ? 'border-[var(--lc-accent)] bg-[var(--lc-accent-soft)] text-[var(--lc-text)] ring-1 ring-[var(--lc-accent-border)]'
                      : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text)] hover:border-[var(--lc-accent-border)] hover:bg-[var(--lc-accent-soft)]';

                  const badgeStyle = currentChecked
                    ? isExpected
                      ? 'border-[var(--lc-ok-border)] bg-[var(--lc-surface)] text-[var(--lc-ok-fg)]'
                      : isWrongSelected
                        ? 'border-[var(--lc-err-border)] bg-[var(--lc-surface)] text-[var(--lc-err-fg)]'
                        : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-muted)]'
                    : isUsed
                      ? 'border-[var(--lc-accent)] bg-[var(--lc-accent)] text-white'
                      : 'border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] text-[var(--lc-text-muted)]';

                  return (
                    <button
                      key={opt.formId}
                      ref={(node) => {
                        optionBtnRefs.current[opt.formId] = node;
                      }}
                      type="button"
                      disabled={Boolean(currentChecked)}
                      aria-pressed={isUsed}
                      onClick={() => handleSelectOption(opt.formId, opt.displayText)}
                      className={`flex min-h-[58px] items-center justify-between gap-2.5 rounded-[14px] border px-4 py-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lc-accent)] ${optionStyle} ${
                        currentChecked ? 'cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border font-mono text-[12px] font-medium transition-colors ${badgeStyle}`}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <span
                            ref={(node) => {
                              optionTextRefs.current[opt.formId] = node;
                            }}
                            className={`inline-block text-[16px] leading-[24px] font-semibold transition-opacity duration-150 ${
                              flyingChip?.direction === 'to-blank' &&
                              flyingChip.formId === opt.formId
                                ? 'opacity-25'
                                : 'opacity-100'
                            }`}
                          >
                            {opt.displayText}
                          </span>
                          {/* Reveal POS + Vietnamese meaning ONLY AFTER clicking Kiểm tra */}
                          {fullOpt && (
                            <p className="mt-0.5 text-xs font-medium opacity-90">
                              {POS_THEME[fullOpt.partOfSpeech].shortVi} · {fullOpt.vietnameseMeaning}
                            </p>
                          )}
                        </div>
                      </div>
                      {currentChecked && (
                        <span className="shrink-0 rounded-full bg-[var(--lc-badge-neutral-bg)] px-2 py-0.5 text-[10px] font-semibold opacity-85">
                          {opt.sourceTag}
                        </span>
                      )}
                    </button>
                  );
                })}
              </section>

              {/* Bottom Check Action (Pre-check) OR Feedback Banner (Post-check) */}
              <div data-testid="pos-check-action-bar" className="pt-1">
                {!currentChecked ? (
                  <button
                    type="button"
                    disabled={selectedFormId === null || checking}
                    onClick={() => void handleCheckCurrentAnswer()}
                    className={`inline-flex w-full items-center justify-center rounded-[14px] px-6 py-3.5 text-[15px] leading-[20px] font-bold uppercase tracking-[0.4px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lc-accent)] ${
                      selectedFormId !== null
                        ? 'cursor-pointer bg-[var(--lc-accent)] text-white shadow-xs hover:bg-[var(--lc-accent-hover)]'
                        : 'cursor-not-allowed bg-[var(--lc-disabled-bg)] text-[var(--lc-disabled-fg)]'
                    }`}
                  >
                    {checking ? 'Đang kiểm tra...' : 'Kiểm tra'}
                  </button>
                ) : (
                  <section
                    role="status"
                    aria-live="polite"
                    className={`pos-sheet-up rounded-[18px] border p-5 shadow-xs ${
                      currentChecked.isCorrect
                        ? 'border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] text-[var(--lc-ok-fg)]'
                        : 'border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] text-[var(--lc-err-fg)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {currentChecked.isCorrect ? (
                          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--lc-ok-fg)]" />
                        ) : (
                          <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-[var(--lc-err-fg)]" />
                        )}
                        <div className="space-y-1">
                          <h2 className="font-heading text-lg font-bold">
                            {currentChecked.isCorrect ? 'Chính xác! Tuyệt vời!' : 'Chưa đúng rồi!'}
                          </h2>
                          {!currentChecked.isCorrect && expectedOptAfterCheck && (
                            <p className="text-sm font-semibold">
                              Đáp án đúng:{' '}
                              <span className="rounded-[8px] border border-[var(--lc-ok-border)] bg-[var(--lc-surface)] px-2 py-0.5 font-bold text-[var(--lc-ok-fg)]">
                                {expectedOptAfterCheck.displayText} (
                                {POS_THEME[currentChecked.expectedPos].shortVi})
                              </span>
                            </p>
                          )}
                          <p className="text-sm font-semibold text-[var(--lc-text)]">
                            {currentChecked.translationVi}
                          </p>
                          <p className="text-[13px] leading-relaxed text-[var(--lc-text-secondary)]">
                            💡 {currentChecked.explanationVi}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label="Nghe lại câu hoàn chỉnh"
                        onClick={() =>
                          void play({
                            word: currentChecked.completedSentence,
                            rate: 1,
                            accent: 'en-US',
                          })
                        }
                        className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text)] shadow-2xs hover:bg-[var(--lc-surface-subtle)]"
                      >
                        <Volume2 className="h-4.5 w-4.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleContinueNext()}
                      className={`mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] px-6 py-3.5 text-[15px] font-bold uppercase tracking-[0.4px] text-white shadow-xs transition-colors duration-150 disabled:opacity-60 ${
                        currentChecked.isCorrect
                          ? 'bg-[var(--lc-ok-solid)] hover:bg-[var(--lc-ok-solid-hover)]'
                          : 'bg-[var(--lc-err-solid)] hover:bg-[var(--lc-err-solid-hover)]'
                      }`}
                    >
                      <span>
                        {submitting
                          ? 'Đang tổng kết phiên...'
                          : isLast
                            ? 'Hoàn tất & Xem tổng kết'
                            : 'Tiếp tục'}
                      </span>
                      <ArrowRight className="h-5 w-5" />
                    </button>
                  </section>
                )}
              </div>
            </div>

            {/* BLOCK 3 (Desktop Right Spanning / Mobile Order 2 pre-check, Order 3 post-check): Warm Orange AI Study Companion */}
            <div
              data-testid="pos-ai-companion-slot"
              className={`self-start lg:order-none lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 ${
                currentChecked ? 'order-3' : 'order-2'
              }`}
            >
              <PosAiSidebarPanel
                questionId={currentQuestion.questionId}
                rootWord={currentQuestion.rootWord}
                checkedResult={currentChecked}
                checking={checking}
                celebrateJump={celebrateJump}
                shakeWrong={shakeWrong}
                aiQuotaLabel={aiQuotaLabel}
                onHintUsed={() =>
                  setHintUsedMap((prev) => ({
                    ...prev,
                    [currentQuestion.questionId]: true,
                  }))
                }
                onHintLoadingChange={setHintLoading}
                onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
              />
            </div>
          </main>
        </div>

        {/* Sad-Cat Exit Confirmation Modal */}
        {showExitConfirm && (
          <div
            className="fixed inset-0 z-70 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={handleCancelExit}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-exit-dialog-title"
              onClick={(e) => e.stopPropagation()}
              className="pos-modal-pop w-full max-w-md overflow-hidden rounded-[24px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] shadow-2xl"
            >
              <div className="flex flex-col items-center justify-center border-b border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] px-6 pt-5 pb-3">
                <CatCoachMascot
                  variant="stage"
                  mood="encourage"
                  shaking
                  size={196}
                  label="Mèo Mochi buồn khi bạn muốn thoát phiên ôn tập"
                />
              </div>

              <div className="space-y-2 px-6 pt-5 pb-6 text-center">
                <h2
                  id="pos-exit-dialog-title"
                  className="font-heading text-xl font-bold text-[var(--lc-text)]"
                >
                  Bạn muốn rời khỏi phiên ôn tập?
                </h2>
                <p className="text-sm leading-relaxed text-[var(--lc-text-muted)]">
                  Bạn đã làm được{' '}
                  <strong className="font-semibold text-[var(--lc-text)]">
                    {answeredTotal}/{attempt.questions.length}
                  </strong>{' '}
                  câu. Mèo Mochi sẽ buồn lắm nếu bạn dừng lại giữa chừng — nhưng đừng lo, tiến độ đã
                  được lưu tạm an toàn!
                </p>

                <div className="flex flex-col gap-2.5 pt-4 sm:flex-row-reverse">
                  <button
                    ref={stayBtnRef}
                    type="button"
                    onClick={handleCancelExit}
                    className="flex-1 cursor-pointer rounded-[14px] bg-[var(--lc-accent)] px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--lc-accent-hover)]"
                  >
                    Ở lại luyện tiếp
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmExit}
                    className="flex-1 cursor-pointer rounded-[14px] border border-[var(--lc-border)] bg-[var(--lc-surface)] px-5 py-3 text-sm font-semibold text-[var(--lc-text-secondary)] transition-colors hover:bg-[var(--lc-surface-subtle)] hover:text-[var(--lc-text)]"
                  >
                    Lưu tạm &amp; Thoát
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: HUB / FILTER, RESUME BANNER & DIAGNOSTICS LANDING SCREEN (LingoCat Stitch)
  // ============================================================================
  const filters = filtersQuery.data;
  const latestInProgress: InProgressPosAttempt | null =
    inProgressQuery.data && inProgressQuery.data.length > 0 ? inProgressQuery.data[0] : null;

  return (
    <div className="lingocat-surface min-h-screen w-full pb-14">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        <div>
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--lc-text-muted)] transition-colors hover:text-[var(--lc-accent-strong)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Trung tâm Ôn tập</span>
          </Link>
        </div>

        {/* Warm Orange LingoCat Stitch Hero Banner */}
        <header className="flex flex-col justify-between gap-5 rounded-[24px] border border-[var(--lc-accent-border)] bg-gradient-to-r from-[#EA580C] via-[#C2410C] to-[#9A3412] p-6 text-white shadow-sm lg:flex-row lg:items-center lg:px-8">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="lc-hero-mascot shrink-0 rounded-[20px] px-2.5 py-1.5 shadow-inner">
              <CatCoachMascot variant="stage" mood="study" size={116} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="lc-hero-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold">
                  <Layers className="h-3.5 w-3.5 text-[#F97316]" />
                  <span>{filters?.totalQuestions ?? 254} câu 4 từ loại · 16 chủ đề</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Mèo trợ giảng AI đồng hành</span>
                </span>
              </div>
              <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
                Luyện Điền Từ Loại (Danh · Động · Tính · Trạng)
              </h1>
              <p className="mt-1 text-sm font-medium text-white/90 sm:text-base">
                Chọn đúng hình thái từ loại theo ngữ cảnh câu, tự động lưu tiến độ làm dở và có mèo trợ giảng AI gợi ý ngay bên cạnh.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={starting || filtersQuery.isLoading || matchingQuestionCount === 0}
            onClick={() => void handleStartSession()}
            className="lc-hero-cta inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[14px] px-7 py-3.5 text-base font-bold shadow-xs transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span>
              {starting
                ? 'Đang trộn đề...'
                : matchingQuestionCount === 0
                  ? 'Không có câu phù hợp (0 câu)'
                  : `Bắt đầu luyện (${effectiveQuestionCount} câu)`}
            </span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </header>

        {/* Prominent Resume In-Progress Session Banner */}
        {latestInProgress && (
          <section className="flex flex-col justify-between gap-4 rounded-[24px] border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] p-5 shadow-xs sm:flex-row sm:items-center sm:px-6">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lc-accent)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <Clock className="h-3 w-3" />
                  <span>Phiên đang làm dở</span>
                </span>
                <span className="text-xs font-bold text-[var(--lc-accent-fg)]">
                  Đã hoàn thành {latestInProgress.answeredCount}/{latestInProgress.totalQuestions} câu
                </span>
              </div>
              <h2 className="font-heading text-lg font-bold text-[var(--lc-text)]">
                Tiếp tục bài luyện {latestInProgress.topicNameVi || 'Tổng hợp 16 chủ đề'} (
                {latestInProgress.cefrLevel || 'A1–B2'})
              </h2>
              <p className="text-xs font-medium text-[var(--lc-text-muted)]">
                Tiến độ các câu bạn đã làm đã được lưu an toàn trong CSDL — bấm tiếp tục để làm ngay câu kế tiếp.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={resumingId === latestInProgress.attemptId}
                onClick={() => void handleResumeAttempt(latestInProgress.attemptId)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-[14px] bg-[var(--lc-accent)] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--lc-accent-hover)] disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {resumingId === latestInProgress.attemptId
                    ? 'Đang khôi phục...'
                    : `Tiếp tục câu ${Math.min(latestInProgress.answeredCount + 1, latestInProgress.totalQuestions)}/${latestInProgress.totalQuestions}`}
                </span>
              </button>
              <button
                type="button"
                disabled={discardingId === latestInProgress.attemptId}
                onClick={() => void handleDiscardAttempt(latestInProgress.attemptId)}
                aria-label="Hủy phiên đang làm dở"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[14px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--lc-accent-fg)] transition-colors hover:bg-[var(--lc-accent-soft-2)] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                <span>Bỏ phiên này</span>
              </button>
            </div>
          </section>
        )}

        {filtersQuery.isError ? (
          <ErrorRetryBox
            message="Không thể tải danh mục bộ đề 4 từ loại. Hãy kiểm tra Backend đã chạy migration 005 và seed chưa."
            onRetry={() => void filtersQuery.refetch()}
          />
        ) : filtersQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-[24px]" />
            <Skeleton className="h-56 w-full rounded-[24px]" />
          </div>
        ) : (
          <>
            {/* Setup & Filter Card */}
            <section className="rounded-[24px] border border-[var(--lc-border)] bg-[var(--lc-surface)] p-5 shadow-xs sm:p-7">
              <div>
                <h2 className="font-heading text-base font-bold text-[var(--lc-text)]">
                  1. Lọc theo Từ loại trọng tâm
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPos('')}
                    className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                      selectedPos === ''
                        ? 'border-[var(--lc-accent)] bg-[var(--lc-accent)] text-white shadow-2xs'
                        : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] hover:bg-[var(--lc-surface-subtle)]'
                    }`}
                  >
                    Trộn cả 4 từ loại ({filters?.totalQuestions ?? 254})
                  </button>
                  {CORE_POS_ORDER.map((pos) => {
                    const meta = POS_THEME[pos];
                    const count =
                      filters?.partsOfSpeech.find((p) => p.partOfSpeech === pos)?.count ?? 0;
                    const active = selectedPos === pos;
                    return (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setSelectedPos(pos)}
                        className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-colors duration-150 sm:text-sm ${
                          active ? meta.pillActive : meta.pillIdle
                        }`}
                      >
                        {meta.shortVi} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6">
                <h2 className="font-heading text-base font-bold text-[var(--lc-text)]">
                  2. Chế độ luyện tập
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {PRACTICE_MODES.map((m) => {
                    const active = selectedMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMode(m.id)}
                        className={`cursor-pointer rounded-[18px] border p-4 text-left transition-colors duration-150 ${
                          active
                            ? m.accent
                            : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] hover:bg-[var(--lc-surface-subtle)]'
                        }`}
                      >
                        <strong className="font-heading text-base font-bold">{m.title}</strong>
                        <p className="mt-1 text-xs font-medium opacity-85">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label
                    htmlFor="pos-topic-select"
                    className="block text-xs font-bold uppercase tracking-wide text-[var(--lc-text-muted)]"
                  >
                    Chủ đề (16 chủ đề Oxford)
                  </label>
                  <select
                    id="pos-topic-select"
                    value={selectedTopicId}
                    onChange={(e) =>
                      setSelectedTopicId(e.target.value ? Number(e.target.value) : '')
                    }
                    className="mt-1.5 w-full rounded-[14px] border border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] px-3.5 py-2.5 text-sm font-semibold text-[var(--lc-text)] transition-colors focus:border-[var(--lc-accent)] focus:outline-none"
                  >
                    <option value="">Tất cả 16 chủ đề ({filters?.totalQuestions ?? 254} câu)</option>
                    {filters?.topics.map((t) => (
                      <option key={t.topicId} value={t.topicId}>
                        {t.nameVi} ({t.questionCount} câu)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wide text-[var(--lc-text-muted)]">
                    Cấp độ CEFR
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {LEVEL_OPTIONS.map((lv) => {
                      const active = selectedLevel === lv;
                      return (
                        <button
                          key={lv || 'ALL'}
                          type="button"
                          onClick={() => setSelectedLevel(lv)}
                          className={`cursor-pointer rounded-[12px] border px-3 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[var(--lc-pos-n-border)] bg-[var(--lc-pos-n-bg)] text-[var(--lc-pos-n-fg)] ring-1 ring-[var(--lc-pos-n-border)]'
                              : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] hover:bg-[var(--lc-surface-subtle)]'
                          }`}
                        >
                          {lv || 'Mọi cấp'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wide text-[var(--lc-text-muted)]">
                    Số câu mỗi phiên
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {COUNT_OPTIONS.map((cnt) => {
                      const active = questionCount === cnt;
                      return (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setQuestionCount(cnt)}
                          className={`cursor-pointer rounded-[12px] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] text-[var(--lc-accent-fg)] ring-1 ring-[var(--lc-accent-border)]'
                              : 'border-[var(--lc-border)] bg-[var(--lc-surface)] text-[var(--lc-text-secondary)] hover:bg-[var(--lc-surface-subtle)]'
                          }`}
                        >
                          {cnt} câu
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {matchingQuestionCount !== null && (
                <div
                  role="status"
                  className={`mt-5 flex flex-col justify-between gap-3 rounded-[16px] border px-4 py-3 sm:flex-row sm:items-center ${
                    matchingQuestionCount === 0
                      ? 'border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] text-[var(--lc-err-fg)]'
                      : matchingQuestionCount < questionCount
                        ? 'border-[var(--lc-warn-border)] bg-[var(--lc-warn-bg)] text-[var(--lc-warn-fg)]'
                        : 'border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] text-[var(--lc-ok-fg)]'
                  }`}
                >
                  <p className="text-xs font-semibold sm:text-sm">
                    {matchingQuestionCount === 0
                      ? 'Không có câu hỏi nào khớp tổ hợp bộ lọc hiện tại (Chủ đề + CEFR + Từ loại + Chế độ). Hãy nới lỏng bộ lọc hoặc đặt lại mặc định.'
                      : matchingQuestionCount < questionCount
                        ? `Khớp ${matchingQuestionCount} câu hỏi với tổ hợp bộ lọc — phiên sẽ tự động tạo tối đa ${matchingQuestionCount} câu.`
                        : `Khớp ${matchingQuestionCount} câu hỏi với tổ hợp bộ lọc đang chọn.`}
                  </p>
                  {(matchingQuestionCount === 0 || hasActiveFilters) && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-[var(--lc-border)] bg-[var(--lc-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--lc-text)] transition-colors hover:bg-[var(--lc-surface-subtle)]"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* 4x4 Confusion Matrix Card */}
            {confusionQuery.data && (
              <PosConfusionMatrixCard
                data={confusionQuery.data}
                onStartWeaknessDrill={() =>
                  void handleStartSession('weakness_drill', { ignoreFilters: true })
                }
              />
            )}

            {/* Recent POS Practice History (clickable Resume for in-progress sessions!) */}
            {historyQuery.data && historyQuery.data.length > 0 && (
              <section className="rounded-[24px] border border-[var(--lc-border)] bg-[var(--lc-surface)] p-5 shadow-xs sm:p-6">
                <h2 className="font-heading text-lg font-bold text-[var(--lc-text)]">
                  Các phiên luyện gần đây
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {historyQuery.data.map((h) => {
                    const isDraft = h.status === 'in_progress';
                    return (
                      <div
                        key={h.attemptId}
                        className={`flex items-center justify-between gap-2 rounded-[16px] border px-4 py-3 ${
                          isDraft
                            ? 'border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)]'
                            : 'border-[var(--lc-border)] bg-[var(--lc-surface-subtle)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[var(--lc-text)]">
                            {h.topicNameVi || 'Tổng hợp 16 chủ đề'}
                          </p>
                          <p className="mt-0.5 text-xs font-medium text-[var(--lc-text-muted)]">
                            {h.cefrLevel || 'A1–B2'} · {h.targetPos || '4 POS'} ·{' '}
                            {h.mode === 'weakness_drill'
                              ? 'Luyện điểm yếu'
                              : h.mode === 'homograph_focus'
                                ? 'Họ từ dễ nhầm'
                                : 'Tiêu chuẩn'}
                          </p>
                        </div>

                        {isDraft ? (
                          <button
                            type="button"
                            disabled={resumingId === h.attemptId}
                            onClick={() => void handleResumeAttempt(h.attemptId)}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[12px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--lc-accent-fg)] transition-colors hover:bg-[var(--lc-accent-soft-2)]"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>
                              Làm tiếp ({h.answeredCount ?? 0}/{h.totalQuestions})
                            </span>
                          </button>
                        ) : (
                          <div className="shrink-0 text-right">
                            <strong className="font-heading text-base font-bold tabular-nums text-[var(--lc-ok-fg)]">
                              {Math.round(h.scorePercentage)}%
                            </strong>
                            <p className="text-[11px] font-semibold text-[var(--lc-text-muted)]">
                              {h.correctCount}/{h.totalQuestions} câu
                            </p>
                          </div>
                        )}
                      </div>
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
