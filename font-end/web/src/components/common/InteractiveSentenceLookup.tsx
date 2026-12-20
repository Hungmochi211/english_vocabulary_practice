import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Loader2, RefreshCw, Search, Sparkles, Volume2 } from 'lucide-react';
import {
  dictionaryAiApi,
  type ExtendedVocabContextType,
  type ResolveWordResponse,
} from '@/services/api/dictionaryAi.api';
import { ApiError } from '@/services/api/httpClient';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';

interface SentenceToken {
  kind: 'word' | 'blank' | 'punct' | 'space';
  text: string;
  lookupWord?: string;
}

const resolvedWordMemoryCache = new Map<string, ResolveWordResponse>();

export function clearInteractiveLookupCache(): void {
  resolvedWordMemoryCache.clear();
}

function tokenizeSentence(template: string, preserveSpaces = false): SentenceToken[] {
  const parts = template.split(/(_____)/g);
  const tokens: SentenceToken[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part === '_____') {
      tokens.push({ kind: 'blank', text: '_____' });
      continue;
    }

    if (preserveSpaces) {
      const segments = part.split(/(\s+)/);
      for (const seg of segments) {
        if (!seg) continue;
        if (/^\s+$/.test(seg)) {
          tokens.push({ kind: 'space', text: seg });
          continue;
        }
        const match = seg.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'’\-]*)([^A-Za-z]*)$/);
        if (!match) {
          tokens.push({ kind: 'punct', text: seg });
          continue;
        }
        const [, lead, core, trail] = match;
        if (lead) tokens.push({ kind: 'punct', text: lead });
        tokens.push({
          kind: 'word',
          text: core,
          lookupWord: core.replace(/[’‘]/g, "'").toLowerCase(),
        });
        if (trail) tokens.push({ kind: 'punct', text: trail });
      }
      continue;
    }

    const rawWords = part.trim().split(/\s+/).filter(Boolean);
    for (const raw of rawWords) {
      const match = raw.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'’\-]*)([^A-Za-z]*)$/);
      if (!match) {
        tokens.push({ kind: 'punct', text: raw });
        continue;
      }
      const [, lead, core, trail] = match;
      if (lead) tokens.push({ kind: 'punct', text: lead });
      tokens.push({
        kind: 'word',
        text: core + (trail || ''),
        lookupWord: core.replace(/[’‘]/g, "'").toLowerCase(),
      });
    }
  }

  return tokens;
}

function buildCacheKey(
  lookupWord: string,
  sourceContextType: ExtendedVocabContextType,
  hasBlank: boolean,
): string {
  return `${lookupWord}::${sourceContextType}::${hasBlank ? 'b' : 'f'}`;
}

export interface InteractiveSentenceLookupProps {
  text: string;
  sourceContextType: ExtendedVocabContextType;
  hintTopicId?: number;
  hasBlank?: boolean;
  inline?: boolean;
  /** When true, hovering over a word opens the translation tooltip (in addition to clicking). */
  triggerOnHover?: boolean;
  /** Optional full sentence sent to AI lookup when rendering a single word inline. */
  contextSentence?: string;
  className?: string;
  wordClassName?: string;
  renderBlank?: (index: number) => ReactNode;
  onQuotaUpdate?: (remaining: number, limit: number) => void;
}

export function InteractiveSentenceLookup({
  text,
  sourceContextType,
  hintTopicId,
  hasBlank = false,
  inline = false,
  triggerOnHover = false,
  contextSentence,
  className = '',
  wordClassName = '',
  renderBlank,
  onQuotaUpdate,
}: InteractiveSentenceLookupProps) {
  const navigate = useNavigate();
  const { play } = useVocabularyAudio();
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeTokenIdx, setActiveTokenIdx] = useState<number | null>(null);
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [resultMap, setResultMap] = useState<Record<string, ResolveWordResponse>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});
  const [savedIds, setSavedIds] = useState<Set<number>>(() => new Set());
  const [savingId, setSavingId] = useState<number | null>(null);
  const savedLoadedRef = useRef(false);

  const tokens = useMemo(() => tokenizeSentence(text, inline), [text, inline]);

  useEffect(() => {
    setActiveTokenIdx(null);
  }, [text]);

  useEffect(() => {
    return () => {
      if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    };
  }, []);

  async function ensureSavedLoaded() {
    if (savedLoadedRef.current) return;
    savedLoadedRef.current = true;
    try {
      const list = await vocabularyApi.listSavedWords();
      setSavedIds(new Set(list.map((item) => item.vocabularyId)));
    } catch {
      savedLoadedRef.current = false;
    }
  }

  async function handleToggleSave(vocabularyId: number) {
    if (savingId === vocabularyId) return;
    setSavingId(vocabularyId);
    const alreadySaved = savedIds.has(vocabularyId);
    try {
      if (alreadySaved) {
        await vocabularyApi.unsaveWord(vocabularyId);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(vocabularyId);
          return next;
        });
      } else {
        await vocabularyApi.saveWord(vocabularyId);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.add(vocabularyId);
          return next;
        });
      }
    } catch {
      // Keep previous state on network error
    } finally {
      setSavingId(null);
    }
  }

  useEffect(() => {
    if (activeTokenIdx === null) return undefined;
    const handleDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveTokenIdx(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, [activeTokenIdx]);

  async function resolveToken(lookupWord: string, forceRetry = false) {
    const cacheKey = buildCacheKey(lookupWord, sourceContextType, hasBlank);
    if (!forceRetry) {
      const cached = resolvedWordMemoryCache.get(cacheKey);
      if (cached) {
        // Show existing extended badge when reading from client cache after initial creation
        const displayCopy: ResolveWordResponse =
          cached.resolution === 'created_by_ai'
            ? { ...cached, resolution: 'extended_hit', cached: true }
            : { ...cached, cached: true };
        setResultMap((prev) => ({ ...prev, [cacheKey]: displayCopy }));
        setErrorMap((prev) => {
          const next = { ...prev };
          delete next[cacheKey];
          return next;
        });
        return;
      }
    }

    setLoadingMap((prev) => ({ ...prev, [cacheKey]: true }));
    setErrorMap((prev) => {
      const next = { ...prev };
      delete next[cacheKey];
      return next;
    });

    try {
      const res = await dictionaryAiApi.resolveWord({
        word: lookupWord,
        contextSentence: (contextSentence || text).slice(0, 400),
        sourceContextType,
        ...(hintTopicId ? { hintTopicId } : {}),
        hasBlank,
      });

      if (res.quota) {
        onQuotaUpdate?.(res.quota.dailyRemaining, res.quota.dailyLimit);
      }

      setResultMap((prev) => ({ ...prev, [cacheKey]: res }));
      if (res.resolution !== 'ai_unavailable') {
        resolvedWordMemoryCache.set(cacheKey, res);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Không thể tra cứu từ lúc này. Chạm loa để nghe hoặc thử lại.';
      setErrorMap((prev) => ({ ...prev, [cacheKey]: msg }));
    } finally {
      setLoadingMap((prev) => ({ ...prev, [cacheKey]: false }));
    }
  }

  function handleWordClick(idx: number, lookupWord: string) {
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    if (activeTokenIdx === idx) {
      setActiveTokenIdx(null);
      return;
    }
    setActiveTokenIdx(idx);
    void ensureSavedLoaded();
    void resolveToken(lookupWord, false);
  }

  function handleWordHoverEnter(idx: number, lookupWord: string) {
    if (!triggerOnHover) return;
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    hoverOpenTimerRef.current = setTimeout(() => {
      setActiveTokenIdx(idx);
      void ensureSavedLoaded();
      void resolveToken(lookupWord, false);
    }, 180);
  }

  function handleWordHoverLeave() {
    if (!triggerOnHover) return;
    if (hoverOpenTimerRef.current) clearTimeout(hoverOpenTimerRef.current);
    if (hoverCloseTimerRef.current) clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = setTimeout(() => {
      setActiveTokenIdx(null);
    }, 220);
  }

  const defaultWrapperClass = inline
    ? 'inline'
    : 'flex flex-wrap items-baseline gap-x-2 gap-y-3';

  return (
    <span ref={containerRef} className={`${defaultWrapperClass} ${className}`}>
      {tokens.map((tok, idx) => {
        // Keep trailing punctuation attached to the preceding blank slot (prevents orphan period lines)
        if (idx > 0 && tok.kind === 'punct' && tokens[idx - 1].kind === 'blank') {
          return null;
        }

        if (tok.kind === 'blank') {
          const nextTok = tokens[idx + 1];
          const trailingPunct = nextTok?.kind === 'punct' ? nextTok.text : null;
          const blankNode = renderBlank ? (
            renderBlank(idx)
          ) : (
            <span className="mx-1 inline-block rounded border border-dashed border-slate-400 px-2 text-sm text-slate-500">
              _____
            </span>
          );
          if (trailingPunct) {
            return (
              <span key={`blank-${idx}`} className="inline-flex flex-nowrap items-baseline gap-1">
                {blankNode}
                <span>{trailingPunct}</span>
              </span>
            );
          }
          return <span key={`blank-${idx}`}>{blankNode}</span>;
        }

        if (tok.kind === 'space') {
          return <span key={`s-${idx}`}>{tok.text}</span>;
        }

        if (tok.kind === 'punct' || !tok.lookupWord) {
          return <span key={`p-${idx}`}>{tok.text}</span>;
        }

        const cacheKey = buildCacheKey(tok.lookupWord, sourceContextType, hasBlank);
        const isOpen = activeTokenIdx === idx;
        const isLoading = Boolean(loadingMap[cacheKey]);
        const result = resultMap[cacheKey];
        const errorMsg = errorMap[cacheKey];
        const entry = result?.entry ?? null;
        const spokenWord = entry?.word ?? tok.lookupWord;

        const isCreatedNow = result?.resolution === 'created_by_ai';
        const isAiExtension = entry?.sourceType === 'ai_extension';
        const cefrDisplay = entry?.estimatedCefr || entry?.cefrLevel || null;

        return (
          <span
            key={`w-${idx}`}
            onMouseEnter={() => handleWordHoverEnter(idx, tok.lookupWord!)}
            onMouseLeave={handleWordHoverLeave}
            className={inline ? 'relative inline' : 'relative inline-flex flex-col items-center'}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleWordClick(idx, tok.lookupWord!);
              }}
              className={`pos-dotted-word cursor-pointer rounded-sm pb-0.5 transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58CC02] ${
                isOpen
                  ? 'border-[#2B6C00] font-extrabold text-[#2B6C00]'
                  : 'border-[#6F7B64]/70 hover:border-[#2B6C00] hover:text-[#2B6C00]'
              } ${wordClassName}`}
            >
              {tok.text}
            </button>

            {isOpen && (
              <span
                role="tooltip"
                onClick={(e) => e.stopPropagation()}
                className="pos-tooltip-pop absolute bottom-full left-1/2 z-40 mb-2.5 block min-w-[235px] max-w-[310px] rounded-2xl border border-white/10 bg-[#232A1F] px-3.5 py-3 text-left text-[#ECF4E0] shadow-2xl"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2 text-xs font-semibold text-[#ECF4E0]/90">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A855F7]" />
                    <span>Đang tra &amp; phân loại từ...</span>
                  </span>
                ) : errorMsg ? (
                  <span className="block space-y-2">
                    <span className="block text-xs font-semibold text-amber-200">{errorMsg}</span>
                    <span className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void resolveToken(tok.lookupWord!, true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Thử lại</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Nghe phát âm ${spokenWord}`}
                        onClick={() =>
                          void play({ word: spokenWord, rate: 1, accent: 'en-US' })
                        }
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-white/10 text-[#ECF4E0] hover:bg-white/20"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </span>
                ) : entry ? (
                  <span className="block space-y-1.5">
                    {/* Header badge row */}
                    <span className="flex flex-wrap items-center justify-between gap-1.5">
                      {isCreatedNow ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/25 px-2 py-0.5 text-[10px] font-extrabold text-purple-200">
                          <Sparkles className="h-3 w-3" />
                          <span>Đã thêm vào Từ điển AI</span>
                        </span>
                      ) : isAiExtension ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-extrabold text-purple-200">
                          <Sparkles className="h-3 w-3" />
                          <span>Mở rộng AI</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                          Oxford 3000
                        </span>
                      )}

                      {cefrDisplay && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-200">
                          {cefrDisplay}
                        </span>
                      )}
                    </span>

                    {/* Word + meaning + audio button */}
                    <span className="flex items-start justify-between gap-2">
                      <span className="block min-w-0">
                        {result?.aliasFrom && result.aliasFrom !== entry.word && (
                          <span className="block text-[10px] font-semibold text-[#ECF4E0]/65">
                            {result.aliasFrom} → {entry.word}
                          </span>
                        )}
                        <span className="block text-sm font-extrabold leading-snug text-[#7CEB33]">
                          {entry.vietnameseMeaning}
                        </span>
                        <span className="mt-0.5 block font-mono text-[11px] text-[#ECF4E0]/80">
                          {[entry.phonetic, entry.partOfSpeech].filter(Boolean).join(' · ')}
                        </span>
                        {(entry.topicNameVi || entry.topicName) && (
                          <span className="mt-0.5 block text-[10px] font-semibold text-sky-200/90">
                            Chủ đề: {entry.topicNameVi || entry.topicName}
                          </span>
                        )}
                      </span>

                      <button
                        type="button"
                        aria-label={`Nghe phát âm ${entry.word}`}
                        onClick={() =>
                          void play({
                            word: entry.word,
                            audioUrl: entry.audioUrl,
                            rate: 1,
                            accent: 'en-US',
                          })
                        }
                        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-[#ECF4E0] hover:bg-white/20"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </span>

                    {result?.contextualNoteVi && (
                      <span className="block text-[10px] font-medium leading-snug text-[#ECF4E0]/75">
                        {result.contextualNoteVi}
                      </span>
                    )}

                    {/* Action footer */}
                    <span className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 pt-1.5">
                      <button
                        type="button"
                        disabled={savingId === entry.id}
                        onClick={() => void handleToggleSave(entry.id)}
                        className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition disabled:opacity-60 ${
                          savedIds.has(entry.id)
                            ? 'bg-emerald-500/25 text-emerald-200 hover:bg-emerald-500/35'
                            : 'bg-amber-400/20 text-amber-200 hover:bg-amber-400/30'
                        }`}
                      >
                        <Bookmark
                          className={`h-3 w-3 ${savedIds.has(entry.id) ? 'fill-current' : ''}`}
                        />
                        <span>{savedIds.has(entry.id) ? 'Đã lưu' : 'Lưu sổ tay'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/dictionary?q=${encodeURIComponent(entry.word)}`)
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-[#ECF4E0] hover:bg-white/20"
                      >
                        <Search className="h-3 w-3" />
                        <span>Từ điển</span>
                      </button>
                    </span>
                  </span>
                ) : result?.resolution === 'skipped' ? (
                  <span className="flex items-start justify-between gap-2">
                    <span className="block">
                      <span className="inline-block rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                        Không thêm vào từ điển
                      </span>
                      <span className="mt-1 block text-xs font-semibold text-[#ECF4E0]/90">
                        {result.contextualNoteVi || 'Từ này thuộc nhóm tên riêng hoặc viết tắt.'}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Nghe phát âm ${spokenWord}`}
                      onClick={() =>
                        void play({ word: spokenWord, rate: 1, accent: 'en-US' })
                      }
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-[#ECF4E0] hover:bg-white/20"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ) : (
                  <span className="flex items-start justify-between gap-2">
                    <span className="block space-y-1.5">
                      <span className="block text-xs font-semibold text-amber-200">
                        {result?.contextualNoteVi ||
                          'Trợ lý AI tạm thời bận. Chạm loa để nghe phát âm.'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void resolveToken(tok.lookupWord!, true)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Thử lại</span>
                      </button>
                    </span>
                    <button
                      type="button"
                      aria-label={`Nghe phát âm ${spokenWord}`}
                      onClick={() =>
                        void play({ word: spokenWord, rate: 1, accent: 'en-US' })
                      }
                      className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-[#ECF4E0] hover:bg-white/20"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
