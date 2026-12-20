import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Languages,
  Lightbulb,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';
import { PracticeActionDock } from '@/components/common/PracticeActionDock';
import { InteractiveSentenceLookup } from '@/components/common/InteractiveSentenceLookup';
import { MimiMascot } from '@/components/common/MimiMascot';
import { CefrLevelBadge } from '@/components/common/VocabBadges';
import { dictionaryAiApi } from '@/services/api/dictionaryAi.api';
import { pronunciationApi } from '@/services/api/pronunciation.api';
import { playSfx } from '@/services/audio/soundEffects';
import {
  DICTATION_SOURCE_META,
  buildDictationClozeTokens,
  buildDictationHint,
  clearDictationProgress,
  evaluateDictationSentence,
  formatSec,
  getAllDictationLessons,
  getDictationLessonById,
  getDictationProgress,
  saveDictationProgress,
} from '@/features/pronunciation/dictationData';

type PracticeMode = 'cloze' | 'full';

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function DictationPracticePage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const lessonId = searchParams.get('lesson') || '';
  const lesson = useMemo(
    () => (lessonId ? getDictationLessonById(lessonId) : getAllDictationLessons()[0]),
    [lessonId],
  );

  const [accent, setAccent] = useState<AccentCode>('en-US');
  const [playMode, setPlayMode] = useState<PracticeMode>('cloze');
  const { play } = useVocabularyAudio();

  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState('');
  const [clozeInputs, setClozeInputs] = useState<Record<number, string>>({});
  const [showHint, setShowHint] = useState(false);
  const [showMeaningHint, setShowMeaningHint] = useState(false);
  const [blankMeanings, setBlankMeanings] = useState<Array<{ label: string; meaning: string }>>([]);
  const [loadingBlankMeanings, setLoadingBlankMeanings] = useState(false);
  const blankMeaningCacheRef = useRef<Map<string, Array<{ label: string; meaning: string }>>>(
    new Map(),
  );
  const [checked, setChecked] = useState<ReturnType<typeof evaluateDictationSentence> | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [ytReplayNonce, setYtReplayNonce] = useState(0);
  const [compactVideo, setCompactVideo] = useState(false);
  const [revealScript, setRevealScript] = useState(false);
  const [completedIndices, setCompletedIndices] = useState<Set<number>>(() => new Set());
  const progressHydratedRef = useRef(false);

  // Mini shadowing state
  const [shadowing, setShadowing] = useState(false);
  const [shadowResult, setShadowResult] = useState<{ text: string; ratio: number } | null>(null);
  const recogRef = useRef<BrowserSpeechRecognition | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const sentences = lesson?.sentences ?? [];
  const current = sentences[index];
  const isLast = index >= sentences.length - 1;

  const clozeTokens = useMemo(
    () => (current ? buildDictationClozeTokens(current.textEn, current.focusWord, 2) : []),
    [current],
  );

  const handlePlay = useCallback(
    (rate: 1 | 0.7) => {
      if (!current) return;
      if (lesson?.sourceType === 'youtube_embed') {
        setYtReplayNonce((n) => n + 1);
        return;
      }
      void play({ word: current.textEn, rate, accent });
    },
    [accent, current, lesson?.sourceType, play],
  );

  useEffect(() => {
    progressHydratedRef.current = false;
    const saved = lesson ? getDictationProgress(lesson.id) : null;
    const maxIdx = Math.max(0, (lesson?.sentences.length ?? 1) - 1);
    const hasValidSaved =
      Boolean(saved) &&
      (saved?.completedIndices?.length ?? 0) > 0 &&
      (saved?.completedIndices?.length ?? 0) < (lesson?.sentences.length ?? 0);

    if (hasValidSaved && saved) {
      const completedSet = new Set(
        (saved.completedIndices ?? []).filter((i) => i >= 0 && i <= maxIdx),
      );
      const clampedIdx = Math.min(maxIdx, Math.max(0, saved.index));
      const firstUnfinished = lesson
        ? lesson.sentences.findIndex((_, i) => !completedSet.has(i))
        : -1;
      const resumeIdx =
        completedSet.has(clampedIdx) && firstUnfinished >= 0 ? firstUnfinished : clampedIdx;
      setIndex(resumeIdx);
      setPlayMode(saved.playMode === 'full' ? 'full' : 'cloze');
      setCorrectCount(saved.correctCount ?? 0);
      setCombo(saved.combo ?? 0);
      setBestCombo(saved.bestCombo ?? 0);
      setCompletedIndices(completedSet);
    } else {
      setIndex(0);
      setCorrectCount(0);
      setCombo(0);
      setBestCombo(0);
      setCompletedIndices(new Set());
    }

    setTyped('');
    setClozeInputs({});
    setShowHint(false);
    setShowMeaningHint(false);
    setBlankMeanings([]);
    setLoadingBlankMeanings(false);
    setChecked(null);
    setIsFinished(false);
    setXpAwarded(0);
    setShadowResult(null);
    setYtReplayNonce(0);
    progressHydratedRef.current = true;
  }, [lesson?.id]);

  // Auto-save in-progress state whenever user finishes or navigates sentences
  useEffect(() => {
    if (!progressHydratedRef.current || !lesson || isFinished) return;
    if (completedIndices.size === 0) return;
    const total = lesson.sentences.length;
    if (completedIndices.size >= total) return;

    saveDictationProgress(lesson.id, {
      index,
      completedIndices: Array.from(completedIndices),
      correctCount,
      combo,
      bestCombo,
      playMode,
      updatedAt: Date.now(),
    });
  }, [bestCombo, combo, completedIndices, correctCount, index, isFinished, lesson, playMode]);

  // Reset shadow state when moving sentence
  useEffect(() => {
    recogRef.current?.stop();
    setShadowing(false);
    setShadowResult(null);
  }, [index]);

  // Focus full input automatically
  useEffect(() => {
    if (!isFinished && current && !checked && playMode === 'full' && lesson?.sourceType !== 'youtube_embed') {
      inputRef.current?.focus();
    }
  }, [index, isFinished, current, checked, playMode, lesson?.sourceType]);

  // Keyboard shortcuts: Ctrl+Space or Alt+R to replay audio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.code === 'Space') || (e.altKey && e.key.toLowerCase() === 'r')) {
        e.preventDefault();
        handlePlay(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlay]);

  if (!lesson || sentences.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <MimiMascot mood="listen" size={96} className="mx-auto" alt="Không tìm thấy bài nghe" />
        <h1 className="mt-4 font-heading text-2xl font-extrabold text-slate-900">
          Chưa tìm thấy bài nghe chép này
        </h1>
        <Link
          to="/pronunciation?tab=dictation"
          className="duo-btn-blue mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại Nghe &amp; Nói</span>
        </Link>
      </div>
    );
  }

  const sourceMeta = DICTATION_SOURCE_META[lesson.sourceType];
  const progressPct = isFinished
    ? 100
    : Math.round(((index + (checked ? 1 : 0)) / sentences.length) * 100);

  const builtAnswer =
    playMode === 'cloze'
      ? clozeTokens
          .map((tok, idx) => (tok.isBlank ? (clozeInputs[idx] ?? '').trim() : tok.raw))
          .join(' ')
      : typed;

  const canCheck =
    playMode === 'cloze'
      ? clozeTokens.some((tok, idx) => tok.isBlank && (clozeInputs[idx] ?? '').trim().length > 0)
      : typed.trim().length > 0;

  function evaluateCurrentAnswer(answerOverride?: string) {
    if (!current) return null;
    if (playMode === 'cloze') {
      const blankTokens = clozeTokens
        .map((tok, idx) => ({ tok, idx }))
        .filter((x) => x.tok.isBlank);
      if (blankTokens.length === 0) {
        return evaluateDictationSentence(current.textEn, answerOverride ?? builtAnswer);
      }
      const expectedBlanks = blankTokens.map((x) => x.tok.raw).join(' ');
      const typedBlanks =
        answerOverride !== undefined
          ? answerOverride
          : blankTokens.map((x) => (clozeInputs[x.idx] ?? '').trim() || '_').join(' ');
      return evaluateDictationSentence(expectedBlanks, typedBlanks);
    }
    return evaluateDictationSentence(current.textEn, answerOverride ?? builtAnswer);
  }

  async function handleToggleMeaningHint() {
    if (showMeaningHint) {
      setShowMeaningHint(false);
      return;
    }
    setShowMeaningHint(true);
    setShowHint(false);
    if (!current || playMode !== 'cloze') return;

    const blanks = clozeTokens.filter((tok) => tok.isBlank);
    if (blanks.length === 0) return;

    const cacheKey = `${current.id}::${blanks.map((b) => b.clean).join('|')}`;
    const cached = blankMeaningCacheRef.current.get(cacheKey);
    if (cached) {
      setBlankMeanings(cached);
      return;
    }

    setLoadingBlankMeanings(true);
    try {
      const resolved = await Promise.all(
        blanks.map(async (tok, idx) => {
          try {
            const res = await dictionaryAiApi.resolveWord({
              word: tok.clean,
              contextSentence: current.textEn.slice(0, 400),
              sourceContextType: 'dictionary',
              hasBlank: true,
            });
            return {
              label: `Ô ${idx + 1}`,
              meaning: res.entry?.vietnameseMeaning?.trim() || 'Chưa có nghĩa',
            };
          } catch {
            return {
              label: `Ô ${idx + 1}`,
              meaning: 'Chưa lấy được nghĩa',
            };
          }
        }),
      );
      blankMeaningCacheRef.current.set(cacheKey, resolved);
      setBlankMeanings(resolved);
    } finally {
      setLoadingBlankMeanings(false);
    }
  }

  function handleCheck() {
    if (!current || checked) return;
    const result = evaluateCurrentAnswer();
    if (!result) return;
    setChecked(result);
    setCompletedIndices((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    if (result.state === 'correct' || result.state === 'near') {
      setCorrectCount((prev) => prev + 1);
      setCombo((prev) => {
        const next = prev + 1;
        setBestCombo((best) => Math.max(best, next));
        return next;
      });
    } else {
      setCombo(0);
    }
  }

  function handleSkip() {
    if (!current || checked) return;
    const result = evaluateCurrentAnswer('');
    if (!result) return;
    setChecked(result);
    setCompletedIndices((prev) => {
      const next = new Set(prev);
      next.add(index);
      return next;
    });
    setCombo(0);
  }

  function handleStartShadowing() {
    if (!current) return;
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setShadowResult({ text: 'Trình duyệt chưa hỗ trợ thu âm giọng nói.', ratio: 0 });
      return;
    }
    if (shadowing) {
      recogRef.current?.stop();
      setShadowing(false);
      return;
    }
    try {
      const recog = new Ctor();
      recog.lang = accent;
      recog.interimResults = false;
      recog.maxAlternatives = 1;
      recogRef.current = recog;
      setShadowing(true);
      setShadowResult(null);

      recog.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
        const evalRes = evaluateDictationSentence(current.textEn, transcript);
        setShadowResult({ text: transcript, ratio: evalRes.ratio });
      };
      recog.onerror = () => {
        setShadowing(false);
      };
      recog.onend = () => {
        setShadowing(false);
      };
      recog.start();
    } catch {
      setShadowing(false);
    }
  }

  async function finishSession(finalCorrect: number, finalBestCombo: number) {
    setIsFinished(true);
    playSfx('complete');
    if (lesson) {
      clearDictationProgress(lesson.id);
    }
    const total = sentences.length;
    const bonusXp = finalBestCombo >= 3 ? 5 : 0;
    const earnedXp = Math.max(10, finalCorrect * 5 + 5 + bonusXp);
    setXpAwarded(earnedXp);
    try {
      await pronunciationApi.submitAttempt({
        mode: 'dictation',
        correctCount: finalCorrect,
        totalQuestions: total,
        outcomes: [],
      });
      void queryClient.invalidateQueries({ queryKey: ['stats', 'overview'] });
    } catch {
      // Keep completion UI visible even if network call fails
    }
  }

  function handleNext() {
    if (isLast) {
      void finishSession(correctCount, bestCombo);
      return;
    }
    setIndex((prev) => prev + 1);
    setTyped('');
    setClozeInputs({});
    setShowHint(false);
    setShowMeaningHint(false);
    setBlankMeanings([]);
    setLoadingBlankMeanings(false);
    setChecked(null);
  }

  function handleRestart() {
    if (lesson) {
      clearDictationProgress(lesson.id);
    }
    setIndex(0);
    setTyped('');
    setClozeInputs({});
    setShowHint(false);
    setShowMeaningHint(false);
    setBlankMeanings([]);
    setLoadingBlankMeanings(false);
    setChecked(null);
    setCorrectCount(0);
    setCombo(0);
    setBestCombo(0);
    setIsFinished(false);
    setXpAwarded(0);
    setShadowResult(null);
    setCompletedIndices(new Set());
  }

  function handleJumpToSentence(targetIdx: number) {
    setIndex(targetIdx);
    setTyped('');
    setClozeInputs({});
    setShowHint(false);
    setShowMeaningHint(false);
    setBlankMeanings([]);
    setLoadingBlankMeanings(false);
    setChecked(null);
    setIsFinished(false);
    if (lesson?.sourceType === 'youtube_embed') {
      setYtReplayNonce((n) => n + 1);
    }
  }

  const ytEmbedUrl = useMemo(() => {
    if (!lesson.youtubeId) return '';
    const params = new URLSearchParams({
      rel: '0',
      modestbranding: '1',
      cc_load_policy: '0',
    });
    if (current?.startSec !== undefined) params.set('start', String(Math.floor(current.startSec)));
    if (current?.endSec !== undefined && current.endSec > (current.startSec ?? 0)) {
      params.set('end', String(Math.ceil(current.endSec)));
    }
    if (ytReplayNonce > 0) params.set('autoplay', '1');
    return `https://www.youtube.com/embed/${lesson.youtubeId}?${params.toString()}`;
  }, [current?.endSec, current?.startSec, lesson.youtubeId, ytReplayNonce]);

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-white pb-28 sm:pb-36">
      <div className="mx-auto max-w-[1360px] space-y-5 px-4 pt-5 sm:px-6 lg:px-8">
        {/* Top Progress Header */}
        <div className="flex items-center gap-3">
          <Link
            to="/pronunciation?tab=dictation"
            className="duo-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold sm:px-4 sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Quay lại</span>
          </Link>

          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#1CB0F6] transition-all duration-300"
              style={{ width: `${Math.max(progressPct, 4)}%` }}
            />
          </div>

          {combo >= 2 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-extrabold text-[#EA580C]">
              <Flame className="h-3.5 w-3.5 fill-[#FF9600] text-[#FF9600]" />
              <span>×{combo}</span>
            </span>
          )}

          <span className="shrink-0 text-xs font-extrabold text-slate-600 sm:text-sm">
            {Math.min(index + 1, sentences.length)} / {sentences.length}
          </span>
        </div>

        {/* Meta + Mode + Accent strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${sourceMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${sourceMeta.dotClass}`} />
              <span>{sourceMeta.shortLabel}</span>
            </span>
            <CefrLevelBadge level={lesson.cefrLevel} size="sm" />
            {lesson.sourceUrl && (
              <a
                href={lesson.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0284C7] hover:underline"
              >
                <span>Nguồn</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isFinished && !checked && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPlayMode('cloze')}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    playMode === 'cloze'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Điền từ
                </button>
                <button
                  type="button"
                  onClick={() => setPlayMode('full')}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                    playMode === 'full'
                      ? 'bg-white text-[#0284C7] shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Gõ cả câu
                </button>
              </div>
            )}

            {lesson.sourceType !== 'youtube_embed' && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                {(['en-US', 'en-GB'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={accent === code}
                    onClick={() => setAccent(code)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                      accent === code
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {code === 'en-US' ? 'US' : 'UK'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Completion Screen */}
        {isFinished ? (
          <section className="duo-scene-pop rounded-3xl border-2 border-[#58CC02]/50 border-b-4 bg-[#F2FFE5]/60 p-8 text-center">
            <MimiMascot mood="trophy" size={110} className="mx-auto" alt="Hoàn thành bài nghe chép" />
            <h1 className="mt-4 font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Hoàn thành bài Nghe chép!
            </h1>
            <p className="mt-1.5 text-sm font-bold text-slate-600">{lesson.title}</p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <div className="rounded-2xl border-2 border-emerald-200 bg-white px-5 py-3">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Đúng / Gần đúng</p>
                <p className="font-heading text-2xl font-extrabold text-emerald-600">
                  {correctCount}/{sentences.length}
                </p>
              </div>
              <div className="rounded-2xl border-2 border-orange-200 bg-white px-5 py-3">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Chuỗi dài nhất</p>
                <p className="font-heading text-2xl font-extrabold text-orange-500">
                  🔥 {bestCombo}
                </p>
              </div>
              <div className="rounded-2xl border-2 border-amber-200 bg-white px-5 py-3">
                <p className="text-[11px] font-extrabold uppercase text-slate-400">Điểm thưởng</p>
                <p className="font-heading text-2xl font-extrabold text-amber-600">+{xpAwarded} XP</p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="duo-btn-orange inline-flex cursor-pointer items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Luyện lại bài này</span>
              </button>
              <Link
                to="/pronunciation?tab=dictation"
                className="duo-btn-blue inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
              >
                <span>Chọn bài khác</span>
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <section className="duo-scene-pop rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-7 lg:col-span-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
                  {lesson.title}
                </h1>
                <p className="mt-1 text-xs font-semibold text-slate-500 sm:text-sm">
                  {playMode === 'cloze'
                    ? 'Nghe và điền từ còn thiếu vào chỗ trống (phím tắt nghe lại: Alt+R).'
                    : 'Nghe kỹ cả câu rồi gõ lại (phím tắt nghe lại: Alt+R).'}
                </p>
              </div>
              <MimiMascot
                mood="listen"
                size={58}
                className="hidden shrink-0 sm:block"
                alt="Mèo Mimi đang lắng nghe"
              />
            </div>

            {/* Audio / Official YouTube Segment Player */}
            {lesson.sourceType === 'youtube_embed' && lesson.youtubeId ? (
              <div className="mt-4 space-y-2.5">
                <div
                  className={`overflow-hidden rounded-2xl border-2 border-slate-200 bg-black transition-all ${
                    compactVideo ? 'w-[240px] max-w-full' : 'w-full'
                  }`}
                >
                  <div className={compactVideo ? 'h-[200px] w-full' : 'aspect-video w-full'}>
                    <iframe
                      key={`${current?.id}-${ytReplayNonce}`}
                      src={ytEmbedUrl}
                      title={lesson.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlay(1)}
                    className="duo-btn-blue inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>
                      {current?.startSec !== undefined
                        ? `Phát lại đoạn ${formatSec(current.startSec)}${current.endSec ? ` – ${formatSec(current.endSec)}` : ''}`
                        : 'Phát lại video'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompactVideo((prev) => !prev)}
                    className="duo-btn-ghost inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
                  >
                    {compactVideo ? (
                      <>
                        <Maximize2 className="h-3.5 w-3.5" />
                        <span>Mở rộng video</span>
                      </>
                    ) : (
                      <>
                        <Minimize2 className="h-3.5 w-3.5" />
                        <span>Thu gọn video</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap items-center gap-2.5 rounded-2xl border-2 border-sky-100 bg-sky-50/70 p-4">
                <button
                  type="button"
                  onClick={() => handlePlay(1)}
                  className="duo-btn-blue inline-flex cursor-pointer items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold"
                >
                  <Volume2 className="h-4.5 w-4.5" />
                  <span>Nghe chuẩn (1.0×)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePlay(0.7)}
                  className="duo-btn-ghost inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
                >
                  <Volume2 className="h-4 w-4 text-[#0284C7]" />
                  <span>Nghe chậm (0.7×)</span>
                </button>
              </div>
            )}

            {/* Hint Row */}
            {!checked && current && (
              <div className="mt-4 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHint((prev) => {
                        const next = !prev;
                        if (next) setShowMeaningHint(false);
                        return next;
                      });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    <span>{showHint ? 'Ẩn gợi ý chữ' : 'Gợi ý chữ cái đầu'}</span>
                  </button>
                  {(playMode === 'cloze' || current.textVi) && (
                    <button
                      type="button"
                      onClick={() => void handleToggleMeaningHint()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-extrabold text-sky-800 transition hover:bg-sky-100"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>{showMeaningHint ? 'Ẩn nghĩa' : 'Gợi ý nghĩa từ cần điền'}</span>
                    </button>
                  )}
                </div>
                {showHint && (
                  <p className="inline-block rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-xs font-bold tracking-wide text-slate-700">
                    {playMode === 'cloze'
                      ? clozeTokens
                          .filter((tok) => tok.isBlank)
                          .map((tok) => buildDictationHint(tok.clean))
                          .join('  ·  ')
                      : buildDictationHint(current.textEn)}
                  </p>
                )}
                {showMeaningHint && (
                  playMode === 'cloze' ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-2 text-xs font-bold text-sky-900">
                      {loadingBlankMeanings ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0284C7]" />
                          <span>Đang lấy nghĩa từ cần điền...</span>
                        </span>
                      ) : blankMeanings.length > 0 ? (
                        blankMeanings.map((item) => (
                          <span
                            key={item.label}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-sky-900 shadow-xs"
                          >
                            <span className="text-[#0284C7]">{item.label}:</span>
                            <span>{item.meaning}</span>
                          </span>
                        ))
                      ) : (
                        <span>Chưa có nghĩa gợi ý cho từ cần điền.</span>
                      )}
                    </div>
                  ) : current.textVi ? (
                    <p className="rounded-xl border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-xs font-bold text-sky-900">
                      Nghĩa: {current.textVi}
                    </p>
                  ) : null
                )}
              </div>
            )}

            {/* Mode A: Fill-in-the-blank (Cloze) */}
            {playMode === 'cloze' && current && (() => {
              let blankSeq = 0;
              return (
                <div className="mt-4 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-3 text-base font-bold leading-relaxed text-slate-800 sm:text-lg">
                    {clozeTokens.map((tok, idx) => {
                      if (tok.isBlank) {
                        const myBlankIdx = blankSeq++;
                        if (checked) {
                          const wordResult = checked.words[myBlankIdx];
                          const statusClass =
                            wordResult?.status === 'correct'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : wordResult?.status === 'near'
                                ? 'border-amber-300 bg-amber-50 text-amber-700'
                                : 'border-rose-300 bg-rose-50 text-rose-600';
                          return (
                            <span
                              key={`blank-ans-${idx}`}
                              className={`inline-flex items-center rounded-xl border-2 px-2.5 py-0.5 font-extrabold ${statusClass}`}
                            >
                              <InteractiveSentenceLookup
                                text={tok.raw}
                                contextSentence={current.textEn}
                                sourceContextType="dictionary"
                                inline
                                triggerOnHover
                                wordClassName="border-current"
                              />
                            </span>
                          );
                        }
                        return (
                          <input
                            key={`blank-${idx}`}
                            type="text"
                            disabled={Boolean(checked)}
                            value={clozeInputs[idx] ?? ''}
                            onChange={(e) =>
                              setClozeInputs((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (!checked && canCheck) handleCheck();
                                else if (checked) handleNext();
                              }
                            }}
                            placeholder={'_'.repeat(Math.min(tok.clean.length, 6))}
                            style={{ width: `${Math.max(5.5, tok.clean.length + 2.2)}ch` }}
                            className="rounded-xl border-2 border-[#84D8FF] bg-white px-2.5 py-1 text-center font-extrabold text-[#0284C7] outline-none transition focus:border-[#0284C7] focus:ring-4 focus:ring-sky-100 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-600"
                          />
                        );
                      }
                      return (
                        <InteractiveSentenceLookup
                          key={`word-${idx}`}
                          text={tok.raw}
                          contextSentence={current.textEn}
                          sourceContextType="dictionary"
                          inline
                          triggerOnHover
                        />
                      );
                    })}
                  </div>
                  {checked && current.textVi && (
                    <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-900">
                      {current.textVi}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Mode B: Full Dictation Typing */}
            {playMode === 'full' && (
              <div className="mt-4">
                <label
                  htmlFor="dictation-input"
                  className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-slate-500"
                >
                  Câu bạn nghe được
                </label>
                <textarea
                  id="dictation-input"
                  ref={inputRef}
                  rows={3}
                  disabled={Boolean(checked)}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!checked && typed.trim()) handleCheck();
                      else if (checked) handleNext();
                    }
                  }}
                  placeholder="Gõ lại câu tiếng Anh bạn nghe được..."
                  className="w-full rounded-2xl border-2 border-slate-300 bg-slate-50/50 px-4 py-3 text-base font-bold text-slate-900 outline-none transition focus:border-[#1CB0F6] focus:bg-white focus:ring-4 focus:ring-sky-100 disabled:bg-slate-100 disabled:text-slate-700"
                />
              </div>
            )}

            {/* Feedback + Sound Tip + Meaning + Mini Shadowing */}
            {checked && current && (
              <div className="mt-5 space-y-3 rounded-2xl border-2 border-slate-200 bg-slate-50/80 p-4">
                {playMode === 'full' && (
                  <div>
                    <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                      Đáp án chuẩn (chấm từng từ)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {checked.words.map((w, idx) => (
                        <span
                          key={`${w.expectedRaw}-${idx}`}
                          className={`rounded-xl border px-2.5 py-1 text-sm font-extrabold ${
                            w.status === 'correct'
                              ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                              : w.status === 'near'
                                ? 'border-amber-200 bg-amber-100 text-amber-800'
                                : 'border-rose-200 bg-rose-100 text-rose-700'
                          }`}
                        >
                          <InteractiveSentenceLookup
                            text={w.expectedRaw}
                            contextSentence={current.textEn}
                            sourceContextType="dictionary"
                            inline
                            triggerOnHover
                            wordClassName="border-current"
                          />
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {current.tipVi && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-900">
                    💡 Cách đọc / Mẹo nghe: {current.tipVi}
                  </div>
                )}

                {playMode === 'full' && current.textVi && (
                  <p className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-900">
                    Nghĩa: {current.textVi}
                  </p>
                )}

                {/* Mini Shadowing step (Turn Listening into Speaking!) */}
                <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200 pt-3">
                  <button
                    type="button"
                    onClick={handleStartShadowing}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-extrabold transition ${
                      shadowing
                        ? 'border-rose-300 bg-rose-50 text-rose-700 animate-pulse'
                        : 'border-sky-200 bg-white text-[#0284C7] hover:bg-sky-50'
                    }`}
                  >
                    {shadowing ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    <span>{shadowing ? 'Đang nghe bạn đọc...' : 'Đọc nhại câu này (Shadowing)'}</span>
                  </button>

                  {shadowResult && (
                    <span
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                        shadowResult.ratio >= 0.7
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      Bạn đọc: &ldquo;{shadowResult.text}&rdquo; ({Math.round(shadowResult.ratio * 100)}%)
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Right: Parroto-style Script (Transcript) Sidebar */}
          <aside className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 lg:sticky lg:top-5 lg:col-span-4">
            <div className="mb-3 flex items-center justify-between gap-2 border-b-2 border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4.5 w-4.5 text-[#0284C7]" />
                <h2 className="font-heading text-base font-extrabold text-slate-900">
                  Bảng Script ({sentences.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRevealScript((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-extrabold text-slate-600 transition hover:border-sky-200 hover:bg-sky-50 hover:text-[#0284C7]"
              >
                {revealScript ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Ẩn</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Hiện</span>
                  </>
                )}
              </button>
            </div>

            <div className="sidebar-scroll max-h-[calc(100vh-14rem)] space-y-2 overflow-y-auto pr-1">
              {sentences.map((s, sIdx) => {
                const isActive = sIdx === index;
                const isDone = completedIndices.has(sIdx);
                const showText = revealScript || isDone;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleJumpToSentence(sIdx)}
                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-2xl border-2 p-3 text-left transition ${
                      isActive
                        ? 'border-[#84D8FF] bg-[#DDF4FF]/60'
                        : isDone
                          ? 'border-emerald-200/80 bg-emerald-50/40 hover:border-emerald-300'
                          : 'border-slate-100 bg-slate-50/50 hover:border-slate-200 hover:bg-white'
                    }`}
                  >
                    <span className="mt-0.5 flex shrink-0 flex-col items-center gap-1">
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                            isActive
                              ? 'bg-[#0284C7] text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {sIdx + 1}
                        </span>
                      )}
                      {s.startSec !== undefined && (
                        <span className="font-mono text-[10px] font-bold text-slate-400">
                          {formatSec(s.startSec)}
                        </span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-bold leading-relaxed ${
                          showText ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {showText
                          ? s.textEn
                          : `${'•••• '.repeat(Math.min(Math.max(3, s.textEn.split(/\s+/).length), 7)).trim()}`}
                      </p>
                      {showText && s.textVi && (
                        <p className="mt-0.5 text-[11px] font-medium text-slate-500">{s.textVi}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
          </div>
        )}
      </div>

      {/* Shared LexiTag bottom action dock */}
      {!isFinished && current && (
        <PracticeActionDock
          insideAppShell
          state={checked ? checked.state : 'idle'}
          title={
            checked
              ? checked.state === 'correct'
                ? combo >= 2
                  ? `Tuyệt vời! Chuỗi đúng ×${combo} 🔥`
                  : 'Chính xác tuyệt đối!'
                : checked.state === 'near'
                  ? `Gần đúng (${checked.matchedCount}/${checked.totalCount} từ)`
                  : `Đúng ${checked.matchedCount}/${checked.totalCount} từ — nghe lại nhé!`
              : playMode === 'cloze'
                ? 'Điền từ còn thiếu rồi bấm Kiểm tra đáp án.'
                : 'Gõ câu bạn nghe được rồi bấm Kiểm tra đáp án.'
          }
          isChecked={Boolean(checked)}
          onSkip={handleSkip}
          canCheck={canCheck}
          onCheck={handleCheck}
          isLastStep={isLast}
          onNext={handleNext}
          nextLabel={isLast ? 'Xem kết quả' : 'Câu tiếp theo'}
          onSubmit={handleNext}
          submitLabel="Xem kết quả"
        />
      )}
    </div>
  );
}
