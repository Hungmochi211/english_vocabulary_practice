import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  posPracticeApi,
  type CheckedPosAnswerResult,
  type ExplainMistakeResponse,
  type SocraticHintResponse,
  type WordFamilyMapResponse,
} from '@/services/api/posPractice.api';
import { ApiError } from '@/services/api/httpClient';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import { InteractiveSentenceLookup } from '@/components/common/InteractiveSentenceLookup';
import { useNavigationGuard } from '@/components/layout/NavigationGuardContext';
import { CatCoachMascot, type CatCoachMood } from './CatCoachMascot';
import { POS_THEME } from './posTheme';

interface SocraticHintCoachProps {
  questionId: number;
  disabled?: boolean;
  onHintUsed: () => void;
  onLoadingChange?: (loading: boolean) => void;
  onHintContentChange?: (hasContent: boolean) => void;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
}

/**
 * AI Assistant Stage 1: Progressive 2-tier Socratic Hint (NEVER leaks the target answer).
 * Cached 30 days in Redis — cache hits cost 0 daily AI quota.
 */
export function SocraticHintCoach({
  questionId,
  disabled = false,
  onHintUsed,
  onLoadingChange,
  onHintContentChange,
  onQuotaUpdate,
}: SocraticHintCoachProps) {
  const [loadingTier, setLoadingTier] = useState<1 | 2 | null>(null);
  const [hint1, setHint1] = useState<SocraticHintResponse | null>(null);
  const [hint2, setHint2] = useState<SocraticHintResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeHint = hint2 ?? hint1;

  useEffect(() => {
    onLoadingChange?.(loadingTier !== null);
  }, [loadingTier, onLoadingChange]);

  useEffect(() => {
    onHintContentChange?.(Boolean(activeHint || errorMsg));
  }, [activeHint, errorMsg, onHintContentChange]);

  async function requestHint(tier: 1 | 2) {
    setLoadingTier(tier);
    setErrorMsg(null);
    try {
      const res = await posPracticeApi.getAiHint(questionId, tier);
      if (tier === 1) setHint1(res);
      else setHint2(res);
      onHintUsed();
      onQuotaUpdate?.(res.quota.dailyRemaining, res.quota.dailyLimit);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Trợ giảng AI tạm thời bận. Bạn thử quan sát 2 từ trước/sau chỗ trống nhé.',
      );
    } finally {
      setLoadingTier(null);
    }
  }

  return (
    <div className="space-y-3">
      {errorMsg && (
        <p className="rounded-[16px] border border-[var(--lc-warn-border)] bg-[var(--lc-warn-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--lc-warn-fg)]">
          {errorMsg}
        </p>
      )}

      {activeHint && (
        <div className="pos-sheet-up rounded-[18px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--lc-accent-strong)]">
              <Lightbulb className="h-3.5 w-3.5" />
              <span>Gợi ý AI Socratic · Nấc {activeHint.tier}/2</span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--lc-accent-fg)]">
              <Zap className="h-3 w-3 text-[#F97316]" />
              {activeHint.cached
                ? 'Tức thì từ Cache (0 lượt AI)'
                : activeHint.fallbackMode
                  ? 'Gợi ý cục bộ từ CSDL (0 lượt AI)'
                  : `Còn ${activeHint.quota.dailyRemaining}/${activeHint.quota.dailyLimit} lượt AI`}
            </span>
          </div>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--lc-text)]">
            {activeHint.hint.syntacticClue}
          </p>
          <p className="mt-1.5 text-sm font-semibold italic text-[var(--lc-accent-strong)]">
            💡 {activeHint.hint.socraticQuestion}
          </p>
          {activeHint.hint.suffixTip && (
            <div className="mt-2.5 rounded-[12px] border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] px-3 py-2 text-xs font-medium text-[var(--lc-accent-fg)]">
              <strong>Mẹo nhận diện:</strong> {activeHint.hint.suffixTip}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <span className="hidden text-[12px] font-semibold uppercase tracking-wide text-[var(--lc-accent-fg)] lg:block">
          Gợi ý bằng AI
        </span>
        <button
          type="button"
          disabled={disabled || loadingTier !== null}
          onClick={() => void requestHint(hint1 ? 2 : 1)}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft-2)] px-4 py-2.5 text-[13px] font-semibold text-[var(--lc-accent-fg)] transition-colors duration-150 hover:bg-[var(--lc-accent-soft-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lc-accent)] disabled:cursor-not-allowed disabled:opacity-60 lg:px-5 lg:py-3"
        >
          {loadingTier !== null ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <Lightbulb className="h-4 w-4 shrink-0" />
          )}
          <span>
            {loadingTier !== null
              ? 'AI đang phân tích khung câu...'
              : !hint1
                ? 'Gợi ý AI Socratic (Nấc 1 — Không lộ đáp án)'
                : !hint2
                  ? 'Gợi ý sâu hơn (Nấc 2 — Mẹo hậu tố)'
                  : 'Đã mở đủ 2 nấc gợi ý AI'}
          </span>
        </button>
      </div>
    </div>
  );
}

interface PostCheckAiActionsProps {
  result: CheckedPosAnswerResult;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
  onContentChange?: (hasContent: boolean) => void;
  onLoadingChange?: (loading: boolean) => void;
}

/**
 * AI Assistant Stage 2 (Inside LingoCat Right Companion & Summary Review):
 * - Contrastive Mistake Diagnosis (when wrong)
 * - Word Family 4-POS Map & Homograph Nuance Warnings (always available)
 */
export function PostCheckAiActions({
  result,
  onQuotaUpdate,
  onContentChange,
  onLoadingChange,
}: PostCheckAiActionsProps) {
  const navigate = useNavigate();
  const { requestNavigation } = useNavigationGuard();
  const { play } = useVocabularyAudio();

  const [mistakeData, setMistakeData] = useState<ExplainMistakeResponse | null>(null);
  const [loadingMistake, setLoadingMistake] = useState(false);
  const [mistakeError, setMistakeError] = useState<string | null>(null);

  const [familyMapData, setFamilyMapData] = useState<WordFamilyMapResponse | null>(null);
  const [loadingFamilyMap, setLoadingFamilyMap] = useState(false);
  const [familyMapError, setFamilyMapError] = useState<string | null>(null);

  const selectedOpt = result.options.find((o) => o.formId === result.selectedFormId) ?? null;

  useEffect(() => {
    onLoadingChange?.(loadingMistake || loadingFamilyMap);
  }, [loadingMistake, loadingFamilyMap, onLoadingChange]);

  useEffect(() => {
    onContentChange?.(
      Boolean(mistakeData || familyMapData || mistakeError || familyMapError),
    );
  }, [mistakeData, familyMapData, mistakeError, familyMapError, onContentChange]);

  async function handleExplainMistake() {
    if (!result.selectedFormId || result.isCorrect) return;
    setLoadingMistake(true);
    setMistakeError(null);
    try {
      const res = await posPracticeApi.explainMistake(result.questionId, result.selectedFormId);
      setMistakeData(res);
      onQuotaUpdate?.(res.quota.dailyRemaining, res.quota.dailyLimit);
    } catch (err) {
      setMistakeError(
        err instanceof ApiError ? err.message : 'Không thể phân tích lỗi sai lúc này.',
      );
    } finally {
      setLoadingMistake(false);
    }
  }

  async function handleLoadFamilyMap() {
    setLoadingFamilyMap(true);
    setFamilyMapError(null);
    try {
      const res = await posPracticeApi.getWordFamilyMap(result.wordFamilyId);
      setFamilyMapData(res);
      onQuotaUpdate?.(res.quota.dailyRemaining, res.quota.dailyLimit);
    } catch (err) {
      setFamilyMapError(
        err instanceof ApiError ? err.message : 'Không thể tải Bản đồ họ từ lúc này.',
      );
    } finally {
      setLoadingFamilyMap(false);
    }
  }

  function handleAskDeepInChat() {
    const prompt =
      !result.isCorrect && selectedOpt
        ? `Trong câu "${result.sentenceTemplate}", mình chọn nhầm "${selectedOpt.word}" (${selectedOpt.partOfSpeech}) thay vì đáp án đúng (${result.expectedPos}). Hãy giải thích sâu hơn về họ từ "${result.rootWord}" và cho mình 2 câu luyện tập bổ sung nhé!`
        : `Hãy phân tích kỹ 4 từ loại của họ từ "${result.rootWord}" (${result.coreMeaningVi}) kèm collocation hay gặp và cho mình 2 câu điền từ loại luyện thêm.`;
    requestNavigation(() => navigate('/ai-chat', { state: { prefillPrompt: prompt } }));
  }

  return (
    <div className="space-y-3">
      {/* Contrastive Mistake Diagnosis Card */}
      {mistakeData && (
        <div className="pos-sheet-up rounded-[18px] border border-[var(--lc-err-border)] bg-[var(--lc-surface)] p-4 text-[var(--lc-text)] shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--lc-err-fg)]">
              <Sparkles className="h-3.5 w-3.5" />
              Chẩn đoán đối chiếu lỗi sai (AI)
            </span>
            <span className="text-[11px] font-semibold text-[var(--lc-text-muted)]">
              {mistakeData.cached
                ? '⚡ Cache tức thì (0 lượt AI)'
                : mistakeData.fallbackMode
                  ? 'Phân tích từ CSDL (0 lượt AI)'
                  : `Còn ${mistakeData.quota.dailyRemaining}/${mistakeData.quota.dailyLimit} lượt AI`}
            </span>
          </div>

          <p className="mt-2 text-sm font-medium leading-relaxed text-[var(--lc-text)]">
            {mistakeData.diagnosis.whySelectedWrong}
          </p>

          <div className="mt-2.5 inline-flex items-center rounded-[12px] border border-[var(--lc-ok-border)] bg-[var(--lc-ok-bg)] px-3 py-1.5 text-xs font-bold text-[var(--lc-ok-fg)]">
            Công thức neo: {mistakeData.diagnosis.correctRuleFormula}
          </div>

          <div className="mt-3 rounded-[14px] border border-[var(--lc-border)] bg-[var(--lc-surface-subtle)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--lc-text-muted)]">
                  Khi nào dùng đúng &ldquo;{selectedOpt?.word}&rdquo;:
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--lc-text)]">
                  <InteractiveSentenceLookup
                    text={mistakeData.diagnosis.exampleWithSelectedWord.en}
                    sourceContextType="ai_explanation"
                    inline
                    onQuotaUpdate={onQuotaUpdate}
                  />
                </p>
                <p className="mt-0.5 text-xs font-normal text-[var(--lc-text-muted)]">
                  {mistakeData.diagnosis.exampleWithSelectedWord.vi}
                </p>
              </div>
              <button
                type="button"
                aria-label="Nghe câu ví dụ"
                onClick={() =>
                  void play({
                    word: mistakeData.diagnosis.exampleWithSelectedWord.en,
                    rate: 1,
                    accent: 'en-US',
                  })
                }
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--lc-pos-n-border)] bg-[var(--lc-pos-n-bg)] text-[var(--lc-pos-n-fg)] hover:bg-[var(--lc-pos-n-hover)]"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Word Family 4-POS Map Card */}
      {familyMapData && (
        <div className="pos-sheet-up rounded-[18px] border border-[var(--lc-pos-n-border)] bg-[var(--lc-surface)] p-4 text-[var(--lc-text)] shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--lc-pos-n-fg)]">
              <MapIcon className="h-3.5 w-3.5" />
              Bản đồ Họ từ &ldquo;{familyMapData.rootWord}&rdquo; (4 từ loại)
            </span>
            <span className="text-[11px] font-semibold text-[var(--lc-text-muted)]">
              {familyMapData.cached
                ? '⚡ Cache tức thì (0 lượt AI)'
                : familyMapData.fallbackMode
                  ? 'Bản đồ từ CSDL (0 lượt AI)'
                  : `Còn ${familyMapData.quota.dailyRemaining}/${familyMapData.quota.dailyLimit} lượt AI`}
            </span>
          </div>

          <p className="mt-2 text-xs font-medium leading-relaxed text-[var(--lc-text-muted)]">
            {familyMapData.familyMap.rootAnalysis}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {familyMapData.familyMap.formsBreakdown.map((f) => {
              const meta = POS_THEME[f.partOfSpeech];
              const optMatch = result.options.find((o) => o.partOfSpeech === f.partOfSpeech);
              return (
                <div
                  key={`${f.partOfSpeech}-${f.word}`}
                  className={`rounded-[14px] border p-2.5 ${meta.cardSurface}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-bold">{f.word}</span>
                      <span className="rounded-full bg-[var(--lc-surface)] px-2 py-0.5 text-[10px] font-semibold">
                        {meta.shortVi}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Nghe phát âm ${f.word}`}
                      onClick={() =>
                        void play({
                          word: f.word,
                          audioUrl: optMatch?.audioUrl,
                          rate: 1,
                          accent: 'en-US',
                        })
                      }
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--lc-surface)] hover:brightness-95"
                    >
                      <Volume2 className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs font-semibold">{f.meaningVi}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] opacity-85">
                    {f.pattern && <span>• {f.pattern}</span>}
                    {optMatch?.phonetic && <span className="font-mono">{optMatch.phonetic}</span>}
                    {optMatch?.sourceTag && (
                      <span className="rounded bg-[var(--lc-surface)] px-1.5 py-0.5 text-[10px] font-semibold">
                        {optMatch.sourceTag}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {familyMapData.familyMap.nuanceWarnings.length > 0 && (
            <div className="mt-3 rounded-[14px] border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] p-3 text-xs font-semibold text-[var(--lc-accent-fg)]">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Lưu ý bẫy nghĩa &amp; đồng mặt chữ:</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {familyMapData.familyMap.nuanceWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Error messages */}
      {mistakeError && (
        <p className="rounded-[14px] border border-[var(--lc-err-border)] bg-[var(--lc-err-bg)] px-3 py-2 text-xs font-semibold text-[var(--lc-err-fg)]">
          {mistakeError}
        </p>
      )}
      {familyMapError && (
        <p className="rounded-[14px] border border-[var(--lc-warn-border)] bg-[var(--lc-warn-bg)] px-3 py-2 text-xs font-semibold text-[var(--lc-warn-fg)]">
          {familyMapError}
        </p>
      )}

      {/* AI Action Pills */}
      <div className="flex flex-col gap-2">
        {!result.isCorrect && selectedOpt && (
          <button
            type="button"
            disabled={loadingMistake}
            onClick={() => void handleExplainMistake()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--lc-err-border)] bg-[var(--lc-surface)] px-4 py-2.5 text-[13px] font-semibold text-[var(--lc-err-fg)] transition-colors hover:bg-[var(--lc-err-bg)] disabled:opacity-60"
          >
            {loadingMistake ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              AI giải thích vì sao &ldquo;{selectedOpt.displayText}&rdquo; sai ở đây
            </span>
          </button>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingFamilyMap}
            onClick={() => void handleLoadFamilyMap()}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--lc-pos-n-border)] bg-[var(--lc-pos-n-bg)] px-4 py-2.5 text-[12px] font-semibold text-[var(--lc-pos-n-fg)] transition-colors hover:bg-[var(--lc-pos-n-hover)] disabled:opacity-60"
          >
            {loadingFamilyMap ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MapIcon className="h-3.5 w-3.5 text-[var(--lc-pos-n-bar)]" />
            )}
            <span>Bản đồ 4 từ loại &amp; Bẫy nghĩa (AI)</span>
          </button>

          <button
            type="button"
            onClick={handleAskDeepInChat}
            className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--lc-accent-fg)] transition-colors hover:bg-[var(--lc-accent-soft-2)]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Hỏi Trợ lý AI</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface PosAiSidebarPanelProps {
  questionId: number;
  rootWord: string;
  checkedResult: CheckedPosAnswerResult | null;
  checking: boolean;
  celebrateJump?: boolean;
  shakeWrong?: boolean;
  aiQuotaLabel: { remaining: number; limit: number } | null;
  onHintUsed: () => void;
  onHintLoadingChange?: (loading: boolean) => void;
  onQuotaUpdate: (remaining: number, limit: number) => void;
}

/**
 * Extended Warm Orange AI Study Companion matching the LingoCat Stitch design.
 * Features the animated Mochi Scholar Cat stage, quota counter pill, and
 * full-width rounded-full Socratic hint / post-check diagnosis controls.
 */
export function PosAiSidebarPanel({
  questionId,
  rootWord,
  checkedResult,
  checking,
  celebrateJump = false,
  shakeWrong = false,
  aiQuotaLabel,
  onHintUsed,
  onHintLoadingChange,
  onQuotaUpdate,
}: PosAiSidebarPanelProps) {
  const [hintLoading, setHintLoading] = useState(false);
  const [postLoading, setPostLoading] = useState(false);
  const [hasHintContent, setHasHintContent] = useState(false);
  const [hasPostContent, setHasPostContent] = useState(false);

  useEffect(() => {
    setHasHintContent(false);
    setHasPostContent(false);
    setHintLoading(false);
    setPostLoading(false);
  }, [questionId]);

  useEffect(() => {
    onHintLoadingChange?.(hintLoading);
  }, [hintLoading, onHintLoadingChange]);

  const isLoading = hintLoading || postLoading || checking;
  const hasAiOutput = checkedResult ? hasPostContent : hasHintContent;

  const catMood: CatCoachMood = checkedResult
    ? checkedResult.isCorrect
      ? 'celebrate'
      : 'encourage'
    : isLoading
      ? 'thinking'
      : 'study';

  const stageTitle =
    catMood === 'celebrate'
      ? 'Tuyệt vời! Mèo tự hào về bạn lắm!'
      : catMood === 'encourage'
        ? 'Không sao đâu, sai để nhớ lâu hơn!'
        : catMood === 'thinking'
          ? 'Mèo đang phân tích manh mối ngữ pháp...'
          : 'Mèo trợ giảng đang học bài cùng bạn';

  const stageSubtitle =
    catMood === 'celebrate'
      ? `Mở Bản đồ họ từ "${rootWord}" để nhớ sâu cả 4 dạng nhé.`
      : catMood === 'encourage'
        ? 'Thử bấm AI chẩn đoán lỗi sai bên dưới để xem mẹo phân biệt nhé!'
        : catMood === 'thinking'
          ? 'Chờ xíu nha, gợi ý sẽ xuất hiện ngay bên dưới.'
          : 'Bấm nút bên dưới bất cứ lúc nào nếu cần gợi ý nhé!';

  return (
    <aside
      aria-label="Bảng Trợ giảng AI"
      className="flex w-full flex-col gap-3.5 rounded-[20px] border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft)] p-3.5 sm:p-4 lg:gap-5 lg:rounded-[24px] lg:p-6"
    >
      {/* Header (includes compact mini-cat on mobile < lg to avoid a 238px stage hogging viewport) */}
      <header className="flex items-center justify-between gap-2.5 lg:items-start lg:gap-3">
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3">
          <div className="shrink-0 lg:hidden">
            <CatCoachMascot
              variant="mini"
              mood={catMood}
              jumping={celebrateJump}
              shaking={shakeWrong}
              size={44}
            />
          </div>
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft-2)] text-[var(--lc-accent-fg)] lg:flex">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex flex-col">
            <h2 className="font-heading text-[15px] leading-[20px] font-bold text-[var(--lc-text)] lg:text-[18px] lg:leading-[24px]">
              Trợ giảng AI đồng hành
            </h2>
            <p className="truncate text-[12px] leading-[17px] text-[var(--lc-text-muted)] lg:hidden">
              {stageTitle}
            </p>
            <p className="hidden text-[13px] leading-[19px] text-[var(--lc-text-muted)] lg:block">
              Mèo học bài · Gợi ý thông minh
            </p>
          </div>
        </div>

        {aiQuotaLabel && (
          <span
            role="status"
            title="Hạn mức gọi AI mới (không cache) còn lại hôm nay"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--lc-accent-border)] bg-[var(--lc-accent-soft-2)] px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[var(--lc-accent-fg)] lg:px-3"
          >
            <Zap className="h-3.5 w-3.5 text-[#F97316]" />
            <span>
              {aiQuotaLabel.remaining}/{aiQuotaLabel.limit}
            </span>
          </span>
        )}
      </header>

      {/* Center Animated Studying Cat Stage (Desktop lg+ only; compact mini-cat used on mobile) */}
      <div
        data-testid="pos-ai-cat-stage"
        className="hidden flex-col items-center justify-center gap-3 rounded-[18px] border border-[var(--lc-accent-border)] bg-[var(--lc-surface)] px-5 py-5 lg:flex"
      >
        <CatCoachMascot
          variant="stage"
          mood={catMood}
          jumping={celebrateJump}
          shaking={shakeWrong}
          size={hasAiOutput ? 148 : 220}
          label="Hoạt ảnh chú mèo Mochi đang chăm chỉ học bài"
        />

        <div className="flex flex-col gap-1 text-center">
          <p className="text-[16px] leading-[22px] font-semibold text-[var(--lc-text)]">{stageTitle}</p>
          <p className="text-[13px] leading-[19px] text-[var(--lc-text-muted)]">{stageSubtitle}</p>
        </div>
      </div>

      {/* Footer Action Zone */}
      <footer className="flex flex-col gap-2">
        {checkedResult ? (
          <>
            <span className="text-[12px] font-semibold uppercase tracking-wide text-[var(--lc-accent-fg)]">
              Phân tích &amp; Mở rộng bằng AI
            </span>
            <PostCheckAiActions
              key={`sidebar-post-${checkedResult.questionId}-${checkedResult.selectedFormId}`}
              result={checkedResult}
              onQuotaUpdate={onQuotaUpdate}
              onContentChange={setHasPostContent}
              onLoadingChange={setPostLoading}
            />
          </>
        ) : (
          <SocraticHintCoach
            key={`sidebar-hint-${questionId}`}
            questionId={questionId}
            disabled={checking}
            onHintUsed={onHintUsed}
            onLoadingChange={setHintLoading}
            onHintContentChange={setHasHintContent}
            onQuotaUpdate={onQuotaUpdate}
          />
        )}
      </footer>
    </aside>
  );
}
