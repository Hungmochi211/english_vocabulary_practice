import { useState } from 'react';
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
import { POS_THEME } from './posTheme';

interface SocraticHintCoachProps {
  questionId: number;
  disabled?: boolean;
  onHintUsed: () => void;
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
  onQuotaUpdate,
}: SocraticHintCoachProps) {
  const [loadingTier, setLoadingTier] = useState<1 | 2 | null>(null);
  const [hint1, setHint1] = useState<SocraticHintResponse | null>(null);
  const [hint2, setHint2] = useState<SocraticHintResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const activeHint = hint2 ?? hint1;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={disabled || loadingTier !== null}
          onClick={() => void requestHint(hint1 ? 2 : 1)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-[#D8B4FE] border-b-4 bg-[#F4E8FF] px-4 py-2 text-sm font-extrabold text-[#6B21A8] transition-transform duration-100 hover:brightness-95 active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loadingTier !== null ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Lightbulb className="h-4 w-4" />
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

        {activeHint && (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">
            <Zap className="h-3 w-3 text-[#FF9600]" />
            {activeHint.cached
              ? 'Tức thì từ Cache (0 lượt AI)'
              : activeHint.fallbackMode
                ? 'Gợi ý cục bộ từ CSDL (0 lượt AI)'
                : `Còn ${activeHint.quota.dailyRemaining}/${activeHint.quota.dailyLimit} lượt AI`}
          </span>
        )}
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
          {errorMsg}
        </p>
      )}

      {activeHint && (
        <div className="pos-sheet-up rounded-2xl border-2 border-[#D8B4FE] bg-gradient-to-br from-[#F4E8FF]/90 to-white p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#6B21A8]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Trợ giảng AI Socratic · Nấc {activeHint.tier}/2</span>
          </div>
          <p className="mt-2 text-sm font-bold text-slate-800">
            {activeHint.hint.syntacticClue}
          </p>
          <p className="mt-1.5 text-sm font-semibold italic text-[#6B21A8]">
            💡 {activeHint.hint.socraticQuestion}
          </p>
          {activeHint.hint.suffixTip && (
            <div className="mt-2.5 rounded-xl border border-[#D8B4FE] bg-white/90 px-3 py-2 text-xs font-semibold text-slate-700">
              <strong className="text-[#6B21A8]">Mẹo nhận diện:</strong> {activeHint.hint.suffixTip}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface PostCheckAiActionsProps {
  result: CheckedPosAnswerResult;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
}

/**
 * AI Assistant Stage 2 (Inside Duolingo Bottom Feedback Sheet & Summary Review):
 * - Contrastive Mistake Diagnosis (when wrong)
 * - Word Family 4-POS Map & Homograph Nuance Warnings (always available)
 */
export function PostCheckAiActions({ result, onQuotaUpdate }: PostCheckAiActionsProps) {
  const navigate = useNavigate();
  const { play } = useVocabularyAudio();

  const [mistakeData, setMistakeData] = useState<ExplainMistakeResponse | null>(null);
  const [loadingMistake, setLoadingMistake] = useState(false);
  const [mistakeError, setMistakeError] = useState<string | null>(null);

  const [familyMapData, setFamilyMapData] = useState<WordFamilyMapResponse | null>(null);
  const [loadingFamilyMap, setLoadingFamilyMap] = useState(false);
  const [familyMapError, setFamilyMapError] = useState<string | null>(null);

  const selectedOpt = result.options.find((o) => o.formId === result.selectedFormId) ?? null;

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
    const prompt = !result.isCorrect && selectedOpt
      ? `Trong câu "${result.sentenceTemplate}", mình chọn nhầm "${selectedOpt.word}" (${selectedOpt.partOfSpeech}) thay vì đáp án đúng (${result.expectedPos}). Hãy giải thích sâu hơn về họ từ "${result.rootWord}" và cho mình 2 câu luyện tập bổ sung nhé!`
      : `Hãy phân tích kỹ 4 từ loại của họ từ "${result.rootWord}" (${result.coreMeaningVi}) kèm collocation hay gặp và cho mình 2 câu điền từ loại luyện thêm.`;
    navigate('/ai-chat', { state: { prefillPrompt: prompt } });
  }

  return (
    <div className="space-y-3">
      {/* AI Trigger Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {!result.isCorrect && selectedOpt && (
          <button
            type="button"
            disabled={loadingMistake}
            onClick={() => void handleExplainMistake()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#BA1A1A]/35 border-b-[3px] bg-white px-3.5 py-2 text-xs font-extrabold text-[#93000A] transition-transform duration-100 hover:bg-rose-50 active:translate-y-0.5 active:border-b disabled:opacity-60"
          >
            {loadingMistake ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-[#BA1A1A]" />
            )}
            <span>
              AI giải thích vì sao &ldquo;{selectedOpt.displayText}&rdquo; sai ở đây
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={loadingFamilyMap}
          onClick={() => void handleLoadFamilyMap()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-[#84D8FF] border-b-[3px] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0B6E99] transition-transform duration-100 hover:bg-[#E0F4FF]/40 active:translate-y-0.5 active:border-b disabled:opacity-60"
        >
          {loadingFamilyMap ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <MapIcon className="h-3.5 w-3.5 text-[#1CB0F6]" />
          )}
          <span>Bản đồ 4 từ loại &amp; Bẫy nghĩa (AI)</span>
        </button>

        <button
          type="button"
          onClick={handleAskDeepInChat}
          className="inline-flex cursor-pointer items-center gap-1 rounded-xl border-2 border-slate-200 bg-white/90 px-3 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
        >
          <BookOpen className="h-3.5 w-3.5 text-[#6B21A8]" />
          <span>Hỏi Trợ lý AI</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Error messages */}
      {mistakeError && (
        <p className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700">
          {mistakeError}
        </p>
      )}
      {familyMapError && (
        <p className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-800">
          {familyMapError}
        </p>
      )}

      {/* Contrastive Mistake Diagnosis Card */}
      {mistakeData && (
        <div className="pos-sheet-up rounded-2xl border-2 border-rose-200 bg-white p-4 text-slate-800 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#BA1A1A]">
              <Sparkles className="h-3.5 w-3.5" />
              Chẩn đoán đối chiếu lỗi sai (AI)
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              {mistakeData.cached
                ? '⚡ Cache tức thì (0 lượt AI)'
                : mistakeData.fallbackMode
                  ? 'Phân tích từ CSDL (0 lượt AI)'
                  : `Còn ${mistakeData.quota.dailyRemaining}/${mistakeData.quota.dailyLimit} lượt AI`}
            </span>
          </div>

          <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-800">
            {mistakeData.diagnosis.whySelectedWrong}
          </p>

          <div className="mt-2.5 inline-flex items-center rounded-xl border border-[#89E219] bg-[#E5F9D6] px-3 py-1.5 text-xs font-extrabold text-[#2B6C00]">
            Công thức neo: {mistakeData.diagnosis.correctRuleFormula}
          </div>

          <div className="mt-3 rounded-xl border border-slate-200 bg-[#F7F9F4] p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                  Khi nào dùng đúng &ldquo;{selectedOpt?.word}&rdquo;:
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {mistakeData.diagnosis.exampleWithSelectedWord.en}
                </p>
                <p className="mt-0.5 text-xs font-medium text-slate-600">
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
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#E0F4FF] text-[#0B6E99] hover:brightness-95"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Word Family 4-POS Map Card */}
      {familyMapData && (
        <div className="pos-sheet-up rounded-2xl border-2 border-[#84D8FF] bg-white p-4 text-slate-800 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0B6E99]">
              <MapIcon className="h-3.5 w-3.5" />
              Bản đồ Họ từ &ldquo;{familyMapData.rootWord}&rdquo; (4 từ loại)
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              {familyMapData.cached
                ? '⚡ Cache tức thì (0 lượt AI)'
                : familyMapData.fallbackMode
                  ? 'Bản đồ từ CSDL (0 lượt AI)'
                  : `Còn ${familyMapData.quota.dailyRemaining}/${familyMapData.quota.dailyLimit} lượt AI`}
            </span>
          </div>

          <p className="mt-2 text-sm font-semibold text-slate-700">
            {familyMapData.familyMap.rootAnalysis}
          </p>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {familyMapData.familyMap.formsBreakdown.map((f) => {
              const meta = POS_THEME[f.partOfSpeech];
              const optMatch = result.options.find((o) => o.partOfSpeech === f.partOfSpeech);
              return (
                <div
                  key={`${f.partOfSpeech}-${f.word}`}
                  className={`rounded-xl border-2 p-3 ${meta.cardSurface}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold">{f.word}</span>
                      <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-extrabold">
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
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/80 hover:bg-white"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-xs font-bold">{f.meaningVi}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] opacity-85">
                    {f.pattern && <span>• {f.pattern}</span>}
                    {optMatch?.phonetic && (
                      <span className="font-mono">{optMatch.phonetic}</span>
                    )}
                    {optMatch?.sourceTag && (
                      <span className="rounded bg-white/75 px-1.5 py-0.5 text-[10px] font-extrabold">
                        {optMatch.sourceTag}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {familyMapData.familyMap.nuanceWarnings.length > 0 && (
            <div className="mt-3 rounded-xl border-2 border-[#FFC800] bg-[#FFF2DC] p-3 text-xs font-bold text-[#9A5200]">
              <div className="flex items-center gap-1.5 font-extrabold">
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
    </div>
  );
}
