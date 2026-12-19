import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  Sparkles,
  Target,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import {
  posPracticeApi,
  type CheckedPosAnswerResult,
  type CorePartOfSpeech,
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
import type { CefrLevel } from '@/types/models';
import { DolphinCoachMascot } from './DolphinCoachMascot';
import { InteractiveClozeSentence } from './InteractiveClozeSentence';
import { PostCheckAiActions, SocraticHintCoach } from './PosAiHelpPanel';
import { PosConfusionMatrixCard } from './PosConfusionMatrixCard';
import { CORE_POS_ORDER, formatGrammarClueTag, POS_THEME } from './posTheme';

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
    accent: 'border-[#58CC02] bg-[#E5F9D6]/60 text-[#2B6C00]',
  },
  {
    id: 'weakness_drill',
    title: 'Luyện bù điểm yếu',
    desc: 'Ưu tiên các câu bạn từng làm sai và từ loại hay nhầm lẫn nhất.',
    accent: 'border-[#FFC800] bg-[#FFF2DC]/75 text-[#9A5200]',
  },
  {
    id: 'homograph_focus',
    title: '84 từ đồng mặt chữ',
    desc: 'Tập trung các họ từ trùng chữ (back, fast, risk, light...) có nhãn từ loại.',
    accent: 'border-[#D8B4FE] bg-[#F4E8FF]/75 text-[#6B21A8]',
  },
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function PosClozePracticePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { play } = useVocabularyAudio();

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
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SubmitPosAttemptResponse | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [shakeWrong, setShakeWrong] = useState(false);
  const [celebrateJump, setCelebrateJump] = useState(false);
  const [aiQuotaLabel, setAiQuotaLabel] = useState<{ remaining: number; limit: number } | null>(
    null,
  );
  const questionStartRef = useRef<number>(Date.now());

  const filtersQuery = useQuery({
    queryKey: ['pos-practice', 'filters'],
    queryFn: () => posPracticeApi.getFilters(),
  });

  const confusionQuery = useQuery({
    queryKey: ['pos-practice', 'confusion-matrix'],
    queryFn: () => posPracticeApi.getConfusionMatrix(),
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

  useEffect(() => {
    if (!attempt || summary) return undefined;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, summary]);

  const currentQuestion = attempt?.questions[currentIndex] ?? null;
  const currentChecked = currentQuestion ? checkedMap[currentQuestion.questionId] ?? null : null;

  const selectedOption = useMemo(() => {
    if (!currentQuestion || selectedFormId === null) return null;
    return currentQuestion.options.find((o) => o.formId === selectedFormId) ?? null;
  }, [currentQuestion, selectedFormId]);

  // Keyboard shortcuts during active practice: 1-4 select option, Enter checks/continues
  useEffect(() => {
    if (!attempt || summary || !currentQuestion) return undefined;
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
        if (opt) {
          e.preventDefault();
          setSelectedFormId(opt.formId);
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

  async function handleStartSession(overrideMode?: PosPracticeMode) {
    const modeToRun = overrideMode ?? selectedMode;
    setStarting(true);
    setSessionError(null);
    try {
      const started = await posPracticeApi.startAttempt({
        mode: modeToRun,
        count: questionCount,
        ...(selectedTopicId !== '' ? { topicId: Number(selectedTopicId) } : {}),
        ...(selectedLevel !== '' ? { cefrLevel: selectedLevel } : {}),
        ...(selectedPos !== '' ? { targetPos: selectedPos } : {}),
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
      questionStartRef.current = Date.now();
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

  async function handleCheckCurrentAnswer() {
    if (!attempt || !currentQuestion || selectedFormId === null || checking || currentChecked) {
      return;
    }
    setChecking(true);
    setSessionError(null);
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
        window.setTimeout(() => setShakeWrong(false), 420);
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
      setCurrentIndex((prev) => prev + 1);
      setSelectedFormId(null);
      setSessionError(null);
      questionStartRef.current = Date.now();
      return;
    }

    setSubmitting(true);
    setSessionError(null);
    try {
      const res = await posPracticeApi.submitAttempt(attempt.attemptId, []);
      setSummary(res);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pos-practice', 'confusion-matrix'] }),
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

  function handleExitToHub() {
    setAttempt(null);
    setSummary(null);
    setSelectedFormId(null);
    setSessionError(null);
    void confusionQuery.refetch();
    void historyQuery.refetch();
  }

  // ============================================================================
  // VIEW 1: SESSION SUMMARY SCREEN
  // ============================================================================
  if (summary && attempt) {
    const wrongCount = summary.results.filter((r) => !r.isCorrect).length;
    return (
      <div className="min-h-screen w-full bg-white pb-14">
        <div className="mx-auto max-w-4xl space-y-6 px-4 pt-6 sm:px-6">
          <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-[#F7F9F4] p-6 text-center sm:p-8">
            <div className="mx-auto w-fit">
              <DolphinCoachMascot jumping={summary.scorePercentage >= 70} size={92} />
            </div>
            <h1 className="mt-3 font-heading text-2xl font-extrabold text-[#171E12] sm:text-3xl">
              {summary.scorePercentage >= 80
                ? 'Hoàn thành xuất sắc!'
                : 'Hoàn tất phiên luyện từ loại!'}
            </h1>
            <p className="mt-2 font-heading text-5xl font-extrabold text-[#58CC02]">
              {summary.scorePercentage}%
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-slate-700">
              <span>
                Đúng {summary.correctCount}/{summary.totalQuestions} câu · Thời gian{' '}
                {formatTimer(elapsedSeconds)}
              </span>
              {summary.streak?.streakQualified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-[#FFF2DC] px-3 py-1 text-xs font-extrabold text-[#9A5200]">
                  <DuoFlameIcon size={15} />
                  <span>Giữ chuỗi {summary.streak.currentStreak} ngày!</span>
                </span>
              )}
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-500">
              Điểm số được lưu vào Ma trận Nhầm lẫn 4×4 riêng — không làm ảnh hưởng lịch ôn SM-2 Oxford 3000.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {wrongCount > 0 && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={() => void handleStartSession('weakness_drill')}
                  className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
                >
                  <Target className="h-4.5 w-4.5" />
                  <span>Luyện bù điểm yếu ({wrongCount} câu sai)</span>
                </button>
              )}
              <button
                type="button"
                disabled={starting}
                onClick={() => void handleStartSession(selectedMode)}
                className="duo-btn-green inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
              >
                <RefreshCw className="h-4.5 w-4.5" />
                <span>Làm phiên mới</span>
              </button>
              <button
                type="button"
                onClick={handleExitToHub}
                className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
              >
                <span>Về bảng chọn chủ đề</span>
              </button>
            </div>
          </section>

          {confusionQuery.data && (
            <PosConfusionMatrixCard
              data={confusionQuery.data}
              onStartWeaknessDrill={() => void handleStartSession('weakness_drill')}
            />
          )}

          {/* Detailed Per-Question Review with AI Assistance */}
          <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-slate-900">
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
                    className={`rounded-2xl border-2 p-4 ${
                      item.isCorrect
                        ? 'border-[#89E219]/60 bg-[#E5F9D6]/35'
                        : 'border-rose-200 bg-rose-50/45'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-extrabold text-slate-700 shadow-2xs">
                          {idx + 1}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${expMeta.badge}`}
                        >
                          {expMeta.shortVi}
                        </span>
                        <span className="text-xs font-bold text-slate-500">
                          {item.questionCode} · Họ từ: <strong>{item.rootWord}</strong>
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          item.isCorrect
                            ? 'bg-[#E5F9D6] text-[#2B6C00]'
                            : 'bg-[#FFDAD6] text-[#93000A]'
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

                    <p className="mt-2.5 text-base font-bold text-slate-900">
                      {item.completedSentence}
                    </p>
                    <p className="mt-1 text-sm font-medium text-slate-600">{item.translationVi}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-700">
                      <span>
                        Đáp án đúng: <strong className="text-[#2B6C00]">{expectedOpt?.displayText}</strong>
                      </span>
                      {!item.isCorrect && (
                        <span>
                          Bạn chọn:{' '}
                          <strong className="text-[#BA1A1A]">
                            {selectedOpt ? selectedOpt.displayText : '(Bỏ trống)'}
                          </strong>
                        </span>
                      )}
                      {item.grammarClueTag && (
                        <span className="text-slate-500">
                          • {formatGrammarClueTag(item.grammarClueTag)}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-xs font-semibold text-slate-600">
                      💡 {item.explanationVi}
                    </p>

                    <div className="mt-3 border-t border-slate-200/70 pt-3">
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
  // VIEW 2: ACTIVE STITCH LINGOQUEST PRACTICE STAGE
  // ============================================================================
  if (attempt && currentQuestion) {
    const progressPct = Math.round(
      ((currentIndex + (currentChecked ? 1 : 0)) / Math.max(1, attempt.questions.length)) * 100,
    );
    const isLast = currentIndex >= attempt.questions.length - 1;
    const expectedOptAfterCheck = currentChecked
      ? currentChecked.options.find((o) => o.formId === currentChecked.expectedFormId)
      : null;

    return (
      <div className="min-h-screen w-full bg-white pb-16">
        <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-3xl flex-col justify-between px-4 pt-5 sm:px-6">
          {/* Top Focused Header (Stitch Close Button + Duolingo Progress Bar + Timer + AI Quota) */}
          <header className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExitToHub}
              aria-label="Đóng bài tập"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#E5E5E5] bg-white text-slate-600 transition hover:bg-[#EEF4E7] hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex-1">
              <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
                <div
                  className="duo-progress-bar h-full rounded-full bg-[#58CC02] transition-all duration-300"
                  style={{ width: `${Math.max(progressPct, 6)}%` }}
                />
              </div>
            </div>

            <span className="shrink-0 rounded-xl border-2 border-[#E5E5E5] bg-[#F7F9F4] px-3 py-1 text-xs font-extrabold text-slate-700">
              {currentIndex + 1} / {attempt.questions.length}
            </span>

            <span className="hidden items-center gap-1 rounded-xl border-2 border-[#E5E5E5] bg-white px-2.5 py-1 text-xs font-extrabold text-slate-600 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-[#1CB0F6]" />
              <span>{formatTimer(elapsedSeconds)}</span>
            </span>

            {aiQuotaLabel && (
              <span
                title="Hạn mức gọi AI không cache còn lại trong ngày"
                className="hidden items-center gap-1 rounded-xl border-2 border-[#D8B4FE] bg-[#F4E8FF] px-2.5 py-1 text-xs font-extrabold text-[#6B21A8] md:inline-flex"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {aiQuotaLabel.remaining}/{aiQuotaLabel.limit}
                </span>
              </span>
            )}
          </header>

          {/* Main Focused Practice Body */}
          <main className="my-6 flex flex-1 flex-col gap-6">
            {/* Prompt Headline (LingoQuest Headline MD) */}
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[#171E12]">
                  Chọn từ còn khuyết vào chỗ trống
                </h1>
                <p className="mt-1 text-sm font-semibold text-[#3F4A36]">
                  Phân biệt đúng 4 từ loại (Danh · Động · Tính · Trạng) của họ từ{' '}
                  <strong className="text-[#2B6C00]">{currentQuestion.rootWord}</strong> (
                  {currentQuestion.coreMeaningVi})
                </p>
              </div>
              <span className="text-xs font-bold text-slate-400">
                Phím 1–4 chọn nhanh · Enter kiểm tra
              </span>
            </div>

            {/* Stitch Mascot + Speech Bubble + Dotted-Underline Words + Blank Slot */}
            <InteractiveClozeSentence
              question={currentQuestion}
              selectedOption={selectedOption}
              checkedResult={currentChecked}
              shakeWrong={shakeWrong}
              celebrateJump={celebrateJump}
              onClearSelection={() => setSelectedFormId(null)}
            />

            {/* Stage 1 AI Help: Progressive 2-Tier Socratic Hint (Before checking) */}
            {!currentChecked && (
              <SocraticHintCoach
                key={`hint-${currentQuestion.questionId}`}
                questionId={currentQuestion.questionId}
                disabled={checking}
                onHintUsed={() =>
                  setHintUsedMap((prev) => ({
                    ...prev,
                    [currentQuestion.questionId]: true,
                  }))
                }
                onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
              />
            )}

            {sessionError && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-800"
              >
                {sessionError}
              </div>
            )}

            {/* Word Bank — 4 Tactile 3D Chips (Stitch LingoQuest style) */}
            <section aria-label="Kho 4 phương án từ loại" className="mt-auto space-y-2.5 pt-2">
              <p className="text-center text-xs font-extrabold uppercase tracking-wide text-[#3F4A36]/75">
                Chọn 1 từ bên dưới để điền vào chỗ trống
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {currentQuestion.options.map((opt, idx) => {
                  const isUsed = selectedFormId === opt.formId;
                  const fullOpt = currentChecked?.options.find((o) => o.formId === opt.formId);
                  const isExpected = currentChecked?.expectedFormId === opt.formId;
                  const isWrongSelected =
                    currentChecked && isUsed && !currentChecked.isCorrect;

                  if (isUsed && !currentChecked) {
                    // Stitch chip-action-used recessed placeholder
                    return (
                      <button
                        key={opt.formId}
                        type="button"
                        disabled
                        className="flex items-center justify-center rounded-2xl border-2 border-[#E5E5E5] bg-[#EEF4E7] px-4 py-3.5 text-base font-extrabold text-transparent select-none"
                      >
                        {opt.displayText}
                      </button>
                    );
                  }

                  const postCheckStyle = currentChecked
                    ? isExpected
                      ? 'border-[#89E219] bg-[#E5F9D6] text-[#2B6C00]'
                      : isWrongSelected
                        ? 'border-[#BA1A1A] bg-[#FFDAD6] text-[#93000A]'
                        : 'border-[#E5E5E5] bg-slate-50 text-slate-400 opacity-75'
                    : 'border-[#E5E5E5] border-b-4 bg-white text-[#171E12] hover:bg-[#F7F9F4] hover:border-[#84D8FF] active:translate-y-0.5 active:border-b-2';

                  return (
                    <button
                      key={opt.formId}
                      type="button"
                      disabled={Boolean(currentChecked)}
                      onClick={() => {
                        if (!currentChecked) setSelectedFormId(opt.formId);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition-transform duration-100 ${postCheckStyle} ${
                        currentChecked ? 'cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-current/20 bg-white/80 text-xs font-extrabold">
                          {idx + 1}
                        </span>
                        <div>
                          <span className="text-base font-extrabold">{opt.displayText}</span>
                          {fullOpt && (
                            <p className="mt-0.5 text-xs font-semibold opacity-85">
                              {POS_THEME[fullOpt.partOfSpeech].shortVi} · {fullOpt.vietnameseMeaning}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="rounded-md bg-black/5 px-2 py-0.5 text-[10px] font-extrabold opacity-75">
                        {opt.sourceTag}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </main>

          {/* Bottom Check Bar (Pre-check) OR Animated Duolingo Bottom Feedback Sheet (Post-check) */}
          {!currentChecked ? (
            <footer className="sticky bottom-0 z-20 border-t-2 border-[#E5E5E5] bg-white py-4">
              <button
                type="button"
                disabled={selectedFormId === null || checking}
                onClick={() => void handleCheckCurrentAnswer()}
                className={`w-full rounded-2xl border-b-4 px-6 py-3.5 font-heading text-base font-extrabold uppercase tracking-wider transition-transform duration-100 ${
                  selectedFormId !== null
                    ? 'cursor-pointer border-[#46A302] bg-[#58CC02] text-white hover:brightness-105 active:translate-y-0.5 active:border-b-2'
                    : 'cursor-not-allowed border-[#E5E5E5] bg-[#DDE5D2] text-[#3F4A36]/60'
                }`}
              >
                {checking ? 'Đang kiểm tra...' : 'Kiểm tra'}
              </button>
            </footer>
          ) : (
            <section
              role="status"
              aria-live="polite"
              className={`pos-sheet-up rounded-3xl border-2 p-5 shadow-lg sm:p-6 ${
                currentChecked.isCorrect
                  ? 'border-[#89E219] bg-[#E5F9D6] text-[#2B6C00]'
                  : 'border-[#BA1A1A] bg-[#FFDAD6] text-[#93000A]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {currentChecked.isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-[#46A302]" />
                  ) : (
                    <XCircle className="mt-0.5 h-7 w-7 shrink-0 text-[#BA1A1A]" />
                  )}
                  <div className="space-y-1">
                    <h2 className="font-heading text-xl font-extrabold">
                      {currentChecked.isCorrect ? 'Chính xác! Tuyệt vời!' : 'Chưa đúng rồi!'}
                    </h2>
                    {!currentChecked.isCorrect && expectedOptAfterCheck && (
                      <p className="text-sm font-extrabold">
                        Đáp án đúng:{' '}
                        <span className="rounded-lg bg-white/85 px-2 py-0.5 text-[#2B6C00]">
                          {expectedOptAfterCheck.displayText} (
                          {POS_THEME[currentChecked.expectedPos].shortVi})
                        </span>
                      </p>
                    )}
                    <p className="text-sm font-bold text-slate-800">
                      {currentChecked.translationVi}
                    </p>
                    <p className="text-xs font-semibold leading-relaxed text-slate-700">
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
                  className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-white/85 text-slate-800 shadow-xs hover:bg-white"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>

              {/* Stage 2 AI Help Buttons + Inline Expansion */}
              <div className="mt-4 border-t border-black/10 pt-4">
                <PostCheckAiActions
                  key={`ai-${currentChecked.questionId}-${currentChecked.selectedFormId}`}
                  result={currentChecked}
                  onQuotaUpdate={(remaining, limit) => setAiQuotaLabel({ remaining, limit })}
                />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleContinueNext()}
                className={`mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-b-4 px-6 py-3.5 font-heading text-base font-extrabold uppercase tracking-wider text-white transition-transform duration-100 active:translate-y-0.5 active:border-b-2 disabled:opacity-60 ${
                  currentChecked.isCorrect
                    ? 'border-[#46A302] bg-[#58CC02] hover:brightness-105'
                    : 'border-[#93000A] bg-[#BA1A1A] hover:brightness-110'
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
    );
  }

  // ============================================================================
  // VIEW 3: HUB / FILTER & DIAGNOSTICS LANDING SCREEN
  // ============================================================================
  const filters = filtersQuery.data;

  return (
    <div className="min-h-screen w-full bg-white pb-14">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Back link */}
        <div>
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-500 hover:text-[#1CB0F6]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại Trung tâm Ôn tập</span>
          </Link>
        </div>

        {/* Vibrant LingoQuest Hero Banner */}
        <header className="flex flex-col justify-between gap-5 rounded-3xl border-2 border-[#46A302] border-b-[6px] bg-gradient-to-r from-[#58CC02] via-[#45B800] to-[#2B6C00] p-6 text-white shadow-md lg:flex-row lg:items-center lg:px-8">
          <div className="flex items-center gap-4">
            <div className="shrink-0 rounded-2xl bg-white/95 p-2 shadow-inner">
              <DolphinCoachMascot size={82} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-extrabold text-[#2B6C00]">
                  <Layers className="h-3.5 w-3.5" />
                  <span>{filters?.totalQuestions ?? 254} câu 4 từ loại · 16 chủ đề</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-xl bg-white/20 px-3 py-1 text-xs font-extrabold text-white backdrop-blur-xs">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Trợ giảng AI Socratic &amp; Đối chiếu lỗi sai</span>
                </span>
              </div>
              <h1 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                Luyện Điền Từ Loại (Danh · Động · Tính · Trạng)
              </h1>
              <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                Chọn đúng hình thái từ loại theo ngữ cảnh câu, chạm từng từ để xem nghĩa và nhận gợi ý thông minh từ AI.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={starting || filtersQuery.isLoading}
            onClick={() => void handleStartSession()}
            className="duo-btn-white inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-7 py-4 text-base font-extrabold !text-[#2B6C00] disabled:opacity-60"
          >
            <span>{starting ? 'Đang trộn đề...' : `Bắt đầu luyện (${questionCount} câu)`}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </header>

        {filtersQuery.isError ? (
          <ErrorRetryBox
            message="Không thể tải danh mục bộ đề 4 từ loại. Hãy kiểm tra Backend đã chạy migration 005 và seed chưa."
            onRetry={() => void filtersQuery.refetch()}
          />
        ) : filtersQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-44 w-full rounded-3xl" />
            <Skeleton className="h-56 w-full rounded-3xl" />
          </div>
        ) : (
          <>
            {/* Setup & Filter Card */}
            <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-7">
              {/* 4-POS Color-Coded Tabs (Exact Stitch LingoQuest accents) */}
              <div>
                <h2 className="font-heading text-base font-extrabold text-slate-900">
                  1. Lọc theo Từ loại trọng tâm
                </h2>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPos('')}
                    className={`cursor-pointer rounded-full border-2 px-4 py-2 text-xs font-extrabold transition-transform duration-100 active:scale-95 sm:text-sm ${
                      selectedPos === ''
                        ? 'border-[#46A302] border-b-4 bg-[#58CC02] text-white'
                        : 'border-[#E5E5E5] bg-white text-slate-600 hover:bg-[#F7F9F4]'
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
                        className={`cursor-pointer rounded-full border-2 px-4 py-2 text-xs font-extrabold transition-transform duration-100 active:scale-95 sm:text-sm ${
                          active ? meta.pillActive : meta.pillIdle
                        }`}
                      >
                        {meta.shortVi} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 Modes */}
              <div className="mt-6">
                <h2 className="font-heading text-base font-extrabold text-slate-900">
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
                        className={`cursor-pointer rounded-2xl border-2 border-b-4 p-4 text-left transition-all duration-150 active:translate-y-0.5 active:border-b-2 ${
                          active
                            ? m.accent
                            : 'border-[#E5E5E5] bg-white text-slate-700 hover:bg-[#F7F9F4]'
                        }`}
                      >
                        <strong className="font-heading text-base font-extrabold">{m.title}</strong>
                        <p className="mt-1 text-xs font-semibold opacity-85">{m.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Topic, CEFR Level, Question Count */}
              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label
                    htmlFor="pos-topic-select"
                    className="block text-xs font-extrabold uppercase tracking-wide text-slate-500"
                  >
                    Chủ đề (16 chủ đề Oxford)
                  </label>
                  <select
                    id="pos-topic-select"
                    value={selectedTopicId}
                    onChange={(e) =>
                      setSelectedTopicId(e.target.value ? Number(e.target.value) : '')
                    }
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9F4] px-3.5 py-2.5 text-sm font-bold text-slate-800 focus:border-[#58CC02] focus:outline-none"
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
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-slate-500">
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
                          className={`cursor-pointer rounded-xl border-2 px-3 py-2 text-xs font-extrabold transition ${
                            active
                              ? 'border-[#1899D6] border-b-[3px] bg-[#E0F4FF] text-[#0B6E99]'
                              : 'border-[#E5E5E5] bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {lv || 'Mọi cấp'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-extrabold uppercase tracking-wide text-slate-500">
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
                          className={`cursor-pointer rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold transition ${
                            active
                              ? 'border-[#46A302] border-b-[3px] bg-[#E5F9D6] text-[#2B6C00]'
                              : 'border-[#E5E5E5] bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {cnt} câu
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* 4x4 Confusion Matrix Card */}
            {confusionQuery.data && (
              <PosConfusionMatrixCard
                data={confusionQuery.data}
                onStartWeaknessDrill={() => void handleStartSession('weakness_drill')}
              />
            )}

            {/* Recent POS Practice History */}
            {historyQuery.data && historyQuery.data.length > 0 && (
              <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-6">
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Các phiên luyện gần đây
                </h2>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {historyQuery.data.map((h) => (
                    <div
                      key={h.attemptId}
                      className="flex items-center justify-between rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9F4] px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-slate-800">
                          {h.topicNameVi || 'Tổng hợp 16 chủ đề'}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-500">
                          {h.cefrLevel || 'A1–B2'} · {h.targetPos || '4 POS'} ·{' '}
                          {h.mode === 'weakness_drill'
                            ? 'Luyện điểm yếu'
                            : h.mode === 'homograph_focus'
                              ? 'Đồng mặt chữ'
                              : 'Tiêu chuẩn'}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="font-heading text-base font-extrabold text-[#2B6C00]">
                          {h.status === 'submitted' ? `${Math.round(h.scorePercentage)}%` : 'Đang dở'}
                        </strong>
                        <p className="text-[11px] font-bold text-slate-500">
                          {h.correctCount}/{h.totalQuestions} câu
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
