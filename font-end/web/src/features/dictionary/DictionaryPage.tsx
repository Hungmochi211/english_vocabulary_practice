import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  BookmarkCheck,
  Copy,
  Search,
} from 'lucide-react';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { aiChatApi } from '@/services/api/aiChat.api';
import { ApiError } from '@/services/api/httpClient';
import {
  SAVED_WORDS_EVENT,
  savedWordKey,
  savedWordsAdapter,
} from '@/services/adapters/savedWords.adapter';
import {
  computeSpellingSuggestions,
  highlightWordInExample,
  matchesVietnameseOrEnglish,
} from '@/utils/fuzzySearch';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { EmptyState, ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { CustomSelect } from '@/components/common/CustomSelect';
import { DuoSparkleIcon } from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';
import { PhoneticResultsPanel } from '@/features/dictionary/PhoneticResultsPanel';
import type {
  CefrLevel,
  PhoneticLookupResult,
  SavedWordRecord,
  VocabularyItem,
} from '@/types/models';

const CEFR_FILTERS: Array<{ value: CefrLevel | ''; label: string }> = [
  { value: '', label: 'Tất cả' },
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
];

const SOURCE_FILTERS: Array<{ value: 'all' | 'oxford_3000' | 'ai_extension'; label: string }> = [
  { value: 'all', label: 'Tất cả nguồn' },
  { value: 'oxford_3000', label: 'Oxford 3000' },
  { value: 'ai_extension', label: 'Mở rộng AI' },
];

const POS_OPTIONS = [
  { value: '', label: 'Mọi loại từ' },
  { value: 'n', label: 'Danh từ (n)' },
  { value: 'v', label: 'Động từ (v)' },
  { value: 'adj', label: 'Tính từ (adj)' },
  { value: 'adv', label: 'Trạng từ (adv)' },
  { value: 'prep', label: 'Giới từ (prep)' },
];

export function DictionaryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const { showToast } = useToast();

  const [queryText, setQueryText] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const lastUrlQRef = useRef(initialQuery);
  const [selectedLevel, setSelectedLevel] = useState<CefrLevel | ''>('');
  const [selectedSource, setSelectedSource] = useState<'all' | 'oxford_3000' | 'ai_extension'>('all');
  const [selectedPos, setSelectedPos] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(null);
  const [onlySaved, setOnlySaved] = useState(false);
  const [limit, setLimit] = useState(20);
  const [selectedWordKey, setSelectedWordKey] = useState<string | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedWordRecord[]>(() =>
    savedWordsAdapter.list(),
  );

  // 003-ai-chatbot (US1B): Advanced Vietnamese Phonetic Search state
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [showAdvancedTooltip, setShowAdvancedTooltip] = useState(false);
  const [advancedActive, setAdvancedActive] = useState(false);
  const [advancedQuery, setAdvancedQuery] = useState('');
  const [advancedLoading, setAdvancedLoading] = useState(false);
  const [advancedError, setAdvancedError] = useState<string | null>(null);
  const [advancedResult, setAdvancedResult] = useState<PhoneticLookupResult | null>(null);

  useEffect(() => {
    const urlQ = searchParams.get('q') ?? '';
    if (urlQ !== lastUrlQRef.current) {
      lastUrlQRef.current = urlQ;
      setQueryText(urlQ);
      setDebouncedQuery(urlQ);
    }
  }, [searchParams]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(queryText);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [queryText]);

  useEffect(() => {
    const syncSaved = () => setSavedRecords(savedWordsAdapter.list());
    window.addEventListener(SAVED_WORDS_EVENT, syncSaved);
    void savedWordsAdapter.syncFromServer();
    return () => window.removeEventListener(SAVED_WORDS_EVENT, syncSaved);
  }, []);

  const topicsQuery = useQuery({
    queryKey: ['topics'],
    queryFn: () => vocabularyApi.listTopics(),
    staleTime: 10 * 60_000,
  });

  const baselineQuery = useQuery({
    queryKey: ['vocabularies', 'baseline'],
    queryFn: () => vocabularyApi.searchVocabularies({ limit: 50 }),
    staleTime: 5 * 60_000,
  });

  const hasActiveCriteria =
    onlySaved ||
    queryText.trim().length > 0 ||
    debouncedQuery.trim().length > 0 ||
    Boolean(selectedLevel) ||
    selectedSource !== 'all' ||
    Boolean(selectedPos) ||
    selectedTopicId !== null;

  const searchQuery = useQuery({
    queryKey: [
      'vocabularies',
      'search',
      debouncedQuery,
      selectedLevel,
      selectedSource,
      selectedPos,
      selectedTopicId,
      limit,
    ],
    queryFn: () =>
      vocabularyApi.searchVocabularies({
        q: debouncedQuery,
        level: selectedLevel,
        source: selectedSource,
        partOfSpeech: selectedPos,
        topicId: selectedTopicId,
        page: 1,
        limit,
      }),
    enabled: hasActiveCriteria && !onlySaved,
  });

  const savedIdSet = useMemo(
    () => new Set(savedRecords.map((item) => item.vocabularyId)),
    [savedRecords],
  );

  const savedKeySet = useMemo(
    () => new Set(savedRecords.map((item) => savedWordKey(item.sourceType, item.vocabularyId))),
    [savedRecords],
  );

  const displayedItems = useMemo<VocabularyItem[]>(() => {
    const rawItems = searchQuery.data?.items ?? [];
    if (!onlySaved) return rawItems;

    const knownByKey = new Map<string, VocabularyItem>();
    for (const item of baselineQuery.data?.items ?? []) {
      knownByKey.set(savedWordKey(item.sourceType, item.id), item);
    }
    for (const item of rawItems) {
      knownByKey.set(savedWordKey(item.sourceType, item.id), item);
    }

    const savedAsVocab: VocabularyItem[] = savedRecords.map((rec) => {
      const recSource = rec.sourceType ?? 'oxford_3000';
      const enriched = knownByKey.get(savedWordKey(recSource, rec.vocabularyId));
      if (enriched) return enriched;
      return {
        id: rec.vocabularyId,
        word: rec.word,
        cefrLevel: rec.cefrLevel,
        estimatedCefr: rec.estimatedCefr ?? rec.cefrLevel,
        partOfSpeech: rec.partOfSpeech,
        phonetic: rec.phonetic,
        vietnameseMeaning: rec.vietnameseMeaning,
        exampleEn: '',
        exampleVi: '',
        topicId: 0,
        audioUrl: null,
        sourceType: recSource,
      };
    });

    return savedAsVocab.filter((item) => {
      if (selectedSource !== 'all' && (item.sourceType ?? 'oxford_3000') !== selectedSource) {
        return false;
      }
      if (selectedLevel && item.cefrLevel !== selectedLevel) return false;
      if (selectedPos) {
        const posList = item.partOfSpeech
          .toLowerCase()
          .replace(/\./g, '')
          .split(',')
          .map((p) => p.trim());
        if (!posList.includes(selectedPos.toLowerCase())) return false;
      }
      if (selectedTopicId && item.topicId !== selectedTopicId) return false;
      return matchesVietnameseOrEnglish(item.word, item.vietnameseMeaning, debouncedQuery);
    });
  }, [
    baselineQuery.data?.items,
    debouncedQuery,
    onlySaved,
    savedRecords,
    searchQuery.data?.items,
    selectedLevel,
    selectedPos,
    selectedSource,
    selectedTopicId,
  ]);

  const selectedVocab = useMemo<VocabularyItem | null>(() => {
    if (displayedItems.length === 0) return null;
    if (selectedWordKey !== null) {
      const found = displayedItems.find(
        (item) => savedWordKey(item.sourceType, item.id) === selectedWordKey,
      );
      if (found) return found;
    }
    return displayedItems[0];
  }, [displayedItems, selectedWordKey]);

  const spellingSuggestions = useMemo(() => {
    if (displayedItems.length > 0 || !queryText.trim() || !debouncedQuery.trim()) return [];
    const pool = (baselineQuery.data?.items ?? []).map((item) => item.word);
    return computeSpellingSuggestions(debouncedQuery, pool, 4);
  }, [baselineQuery.data?.items, debouncedQuery, displayedItems.length, queryText]);

  const relatedWords = useMemo(() => {
    if (!selectedVocab) return [];
    return (baselineQuery.data?.items ?? [])
      .filter((item) => item.topicId === selectedVocab.topicId && item.id !== selectedVocab.id)
      .slice(0, 4);
  }, [baselineQuery.data?.items, selectedVocab]);

  function handleQueryChange(nextVal: string) {
    setQueryText(nextVal);
    const trimmed = nextVal.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setAdvancedActive(false);
      setAdvancedError(null);
      setAdvancedResult(null);
    } else if (advancedActive) {
      setAdvancedActive(false);
      setAdvancedError(null);
    }
    lastUrlQRef.current = trimmed ? nextVal : '';
    if (trimmed) {
      setSearchParams({ q: nextVal }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }

  async function handleRunAdvancedSearch(rawTarget?: string) {
    const target = (rawTarget ?? queryText).trim();
    if (!target) {
      searchInputRef.current?.focus();
      return;
    }

    setAdvancedActive(true);
    setAdvancedQuery(target);
    setAdvancedLoading(true);
    setAdvancedError(null);

    try {
      const data = await aiChatApi.phoneticLookup(target);
      setAdvancedResult(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setAdvancedError(err.message);
      } else {
        setAdvancedError('Trợ lý Tìm kiếm nâng cao đang tạm thời bận. Vui lòng thử lại sau ít phút.');
      }
      setAdvancedResult(null);
    } finally {
      setAdvancedLoading(false);
    }
  }

  function handleToggleBookmark(item: VocabularyItem) {
    const { saved, items } = savedWordsAdapter.toggle(item);
    setSavedRecords(items);
    showToast(
      saved ? `Đã lưu "${item.word}" vào Sổ từ đã lưu.` : `Đã bỏ lưu "${item.word}".`,
      saved ? 'success' : 'info',
    );
  }

  async function handleCopyWord(word: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(word);
      }
      showToast(`Đã sao chép "${word}"`, 'success');
    } catch {
      showToast('Không thể sao chép từ lúc này.', 'error');
    }
  }

  const totalCount = searchQuery.data?.total ?? displayedItems.length;
  const hasMore = !onlySaved && displayedItems.length < totalCount;

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Vibrant Duolingo Green Dictionary Banner */}
        <header className="flex flex-col justify-between gap-5 rounded-3xl border-2 border-[#46A302] border-b-[6px] bg-gradient-to-r from-[#58CC02] to-[#46A302] p-6 text-white shadow-md sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-4">
            <div className="duo-hero-float shrink-0 rounded-2xl bg-white/95 p-2 shadow-inner">
              <MimiMascot mood="dictionary" size={82} alt="Mèo Mimi tra từ điển" />
            </div>
            <div>
              <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Từ điển Oxford 3000
              </h1>
              <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                Tra từ Anh – Việt hoặc gõ theo âm đọc.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !onlySaved;
              setOnlySaved(next);
              if (next) {
                handleQueryChange('');
                setSelectedLevel('');
                setSelectedPos('');
                setSelectedTopicId(null);
              }
            }}
            aria-pressed={onlySaved}
            className={`inline-flex shrink-0 items-center gap-2 self-start rounded-2xl px-5 py-3 text-sm font-extrabold sm:self-auto ${
              onlySaved ? 'duo-btn-orange' : 'duo-btn-white !text-[#46A302]'
            }`}
          >
            <Bookmark className="h-4.5 w-4.5 fill-current/20" />
            <span>Sổ từ đã lưu ({savedRecords.length})</span>
          </button>
        </header>

        {/* Search & Multi-Criteria Filters */}
        <section className="space-y-4 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5">
          <div className="flex items-center gap-2.5 rounded-2xl border-2 border-slate-200 bg-slate-50 py-2 pr-2 pl-4 transition focus-within:border-[#1CB0F6] focus-within:bg-white focus-within:ring-4 focus-within:ring-sky-100">
            <Search className="h-5 w-5 shrink-0 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              aria-label="Tìm kiếm từ điển"
              value={queryText}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Nhập từ tiếng Anh, nghĩa Việt hoặc âm đọc..."
              className="w-full min-w-0 bg-transparent py-1 text-base font-semibold text-slate-900 outline-none placeholder:text-slate-400"
            />

            {/* Full Animated Lookup Agent Button (US1B — FR-009) */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-testid="advanced-search-trigger"
                aria-label="Tìm kiếm nâng cao"
                aria-describedby={showAdvancedTooltip ? 'advanced-search-tooltip' : undefined}
                onMouseEnter={() => setShowAdvancedTooltip(true)}
                onMouseLeave={() => setShowAdvancedTooltip(false)}
                onFocus={() => setShowAdvancedTooltip(true)}
                onBlur={() => setShowAdvancedTooltip(false)}
                onClick={() => void handleRunAdvancedSearch()}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl transition-transform duration-100 hover:-translate-y-0.5 active:translate-y-0.5 active:scale-95 focus:ring-2 focus:ring-[#CE82FF] focus:ring-offset-1 focus:outline-none"
              >
                <img
                  src="/icons/ui/agent-motion.svg?v=2"
                  width={44}
                  height={44}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className="h-11 w-11 select-none object-contain"
                />
              </button>

              {showAdvancedTooltip && (
                <div
                  id="advanced-search-tooltip"
                  role="tooltip"
                  className="pointer-events-none absolute right-0 bottom-full z-30 mb-2 w-56 rounded-2xl border-2 border-[#CE82FF] bg-slate-900 px-3.5 py-2.5 text-left text-xs text-white shadow-xl"
                >
                  <p className="font-extrabold text-[#CE82FF]">Tìm kiếm nâng cao</p>
                  <p className="mt-0.5 text-xs text-slate-200">
                    Đoán từ từ âm đọc tiếng Việt (vd: &ldquo;vi zít&rdquo;).
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Auto-expanding inline helper row when normal search returns 0 results (US1B-AS2) */}
          {!onlySaved &&
            !advancedActive &&
            !searchQuery.isLoading &&
            !searchQuery.isFetching &&
            !searchQuery.isError &&
            queryText.trim().length > 0 &&
            debouncedQuery.trim().length > 0 &&
            displayedItems.length === 0 && (
              <div
                data-testid="advanced-search-fallback-row"
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#CE82FF]/50 bg-purple-50/60 px-4 py-2.5"
              >
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                  <DuoSparkleIcon size={20} className="shrink-0" />
                  <span>
                    Không thấy{' '}
                    <strong className="font-extrabold text-slate-900">&ldquo;{debouncedQuery.trim()}&rdquo;</strong>?
                    Thử <strong>Tìm kiếm nâng cao</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Thử Tìm kiếm nâng cao"
                  title="Thử Tìm kiếm nâng cao"
                  onClick={() => void handleRunAdvancedSearch(debouncedQuery)}
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform duration-100 hover:scale-110 active:scale-95"
                >
                  <img
                    src="/icons/ui/agent.svg"
                    width={36}
                    height={36}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-9 w-9 select-none object-contain"
                  />
                </button>
              </div>
            )}

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo trình độ">
              {CEFR_FILTERS.map((opt) => {
                const active = selectedLevel === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setSelectedLevel(opt.value)}
                    aria-pressed={active}
                    className={`rounded-xl px-4 py-2 text-sm font-extrabold ${
                      active ? 'duo-btn-orange' : 'duo-btn-ghost'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

          <div className="flex flex-wrap items-center gap-2">
            <CustomSelect
              ariaLabel="Lọc theo nguồn từ điển"
              value={selectedSource}
              onChange={(val) =>
                setSelectedSource(val as 'all' | 'oxford_3000' | 'ai_extension')
              }
              options={SOURCE_FILTERS}
              align="right"
            />

            <CustomSelect
              ariaLabel="Lọc theo loại từ"
              value={selectedPos}
              onChange={(val) => setSelectedPos(val)}
              options={POS_OPTIONS}
              align="right"
            />

            <CustomSelect
              ariaLabel="Lọc theo chủ đề từ điển"
              value={selectedTopicId ? String(selectedTopicId) : ''}
              onChange={(val) => setSelectedTopicId(val ? Number(val) : null)}
              options={[
                { value: '', label: 'Tất cả chủ đề' },
                ...(topicsQuery.data ?? []).map((topic) => ({
                  value: String(topic.id),
                  label: topic.name,
                })),
              ]}
              align="right"
            />
          </div>
        </div>
      </section>

      {/* Advanced AI Phonetic Search Results OR Normal Split View */}
      {advancedActive ? (
        <PhoneticResultsPanel
          query={advancedQuery}
          loading={advancedLoading}
          errorMessage={advancedError}
          result={advancedResult}
          savedIdSet={savedIdSet}
          onToggleBookmark={handleToggleBookmark}
          onRetry={() => void handleRunAdvancedSearch(advancedQuery)}
          onClose={() => {
            setAdvancedActive(false);
            setAdvancedError(null);
          }}
        />
      ) : !hasActiveCriteria ? null : searchQuery.isError ? (
        <ErrorRetryBox
          message="Không thể tải dữ liệu từ điển lúc này. Vui lòng thử lại."
          onRetry={() => void searchQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Results List */}
          <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between px-1 text-sm font-bold text-slate-500">
              <span>{displayedItems.length} kết quả hiển thị</span>
              {onlySaved && <span className="text-[#D97706]">Đang xem Sổ từ đã lưu</span>}
            </div>

            {searchQuery.isLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-2xl" />
                ))}
              </div>
            ) : displayedItems.length === 0 ? (
              <div className="space-y-4">
                {spellingSuggestions.length > 0 && (
                  <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-4">
                    <p className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
                      <DuoSparkleIcon size={18} />
                      <span>Có phải bạn muốn tìm:</span>
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {spellingSuggestions.map((word) => (
                        <button
                          key={word}
                          type="button"
                          onClick={() => handleQueryChange(word)}
                          className="duo-btn-ghost rounded-xl px-3.5 py-1.5 text-sm font-extrabold"
                        >
                          {word}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <EmptyState
                  bare
                  title="Không tìm thấy từ vựng phù hợp"
                  description="Thử từ khóa khác, tìm tiếng Việt không dấu hoặc đặt lại bộ lọc Trình độ/Loại từ."
                />
              </div>
            ) : (
              <div className="max-h-[620px] space-y-2.5 overflow-y-auto pr-1">
                {displayedItems.map((item) => {
                  const itemKey = savedWordKey(item.sourceType, item.id);
                  const isSelected =
                    selectedVocab !== null &&
                    savedWordKey(selectedVocab.sourceType, selectedVocab.id) === itemKey;
                  const isBookmarked = savedKeySet.has(itemKey);
                  const isAiExt = item.sourceType === 'ai_extension';
                  return (
                    <div
                      key={itemKey}
                      className={`flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-b-[3px] pr-3 transition ${
                        isSelected
                          ? 'border-[#1CB0F6] bg-[#DDF4FF]/70'
                          : 'border-[#E5E5E5] bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedWordKey(itemKey)}
                        className="min-w-0 flex-1 cursor-pointer p-3.5 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-heading text-base font-extrabold text-slate-900">
                            {item.word}
                          </strong>
                          <span className="rounded-lg bg-[#FF9600]/15 px-2 py-0.5 text-[11px] font-extrabold text-[#D97706]">
                            {item.estimatedCefr || item.cefrLevel}
                          </span>
                          <span className="text-xs font-bold text-slate-500">
                            ({item.partOfSpeech})
                          </span>
                          {isAiExt && (
                            <span className="rounded-lg bg-purple-100 px-2 py-0.5 text-[10px] font-extrabold text-[#7C3AED]">
                              Mở rộng AI
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-slate-600">
                          {item.vietnameseMeaning}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(item)}
                        aria-label={isBookmarked ? 'Bỏ đánh dấu từ này' : 'Đánh dấu lưu nhanh'}
                        aria-pressed={isBookmarked}
                        title={isBookmarked ? 'Bỏ lưu khỏi Sổ từ' : 'Lưu vào Sổ từ'}
                        className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 transition ${
                          isBookmarked
                            ? 'border-[#FFC800] bg-amber-50 text-[#FF9600] hover:bg-amber-100'
                            : 'border-transparent text-slate-400 hover:border-amber-200 hover:bg-amber-50 hover:text-[#FF9600]'
                        }`}
                      >
                        {isBookmarked ? (
                          <BookmarkCheck className="h-4.5 w-4.5 fill-amber-400/30 text-[#FF9600]" />
                        ) : (
                          <Bookmark className="h-4.5 w-4.5" />
                        )}
                      </button>
                    </div>
                  );
                })}

                {hasMore && (
                  <button
                    type="button"
                    onClick={() => setLimit((prev) => prev + 20)}
                    className="duo-btn-ghost w-full rounded-2xl py-3 text-sm font-extrabold"
                  >
                    Tải thêm kết quả
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Right Sticky Detail Panel */}
          <section className="lg:col-span-7">
            {selectedVocab ? (
              <article
                key={savedWordKey(selectedVocab.sourceType, selectedVocab.id)}
                className="duo-scene-pop sticky top-6 space-y-6 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:p-8"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-100 pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-xl bg-[#FF9600] px-3 py-1 text-xs font-extrabold text-white">
                        {selectedVocab.estimatedCefr || selectedVocab.cefrLevel}
                      </span>
                      {selectedVocab.sourceType === 'ai_extension' ? (
                        <span className="rounded-xl border-2 border-purple-200 bg-purple-50 px-3 py-0.5 text-xs font-extrabold text-[#7C3AED]">
                          Mở rộng AI
                          {selectedVocab.verificationStatus === 'verified'
                            ? ' · Đã kiểm duyệt'
                            : ' · Chờ kiểm duyệt'}
                        </span>
                      ) : (
                        <span className="rounded-xl border-2 border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-extrabold text-emerald-700">
                          Oxford 3000
                        </span>
                      )}
                      {selectedVocab.partOfSpeech
                        .split(',')
                        .map((pos) => pos.trim())
                        .filter(Boolean)
                        .map((pos) => (
                          <span
                            key={pos}
                            className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-0.5 text-xs font-extrabold text-slate-700"
                          >
                            {pos}
                          </span>
                        ))}
                      {selectedVocab.topicName && (
                        <span className="rounded-xl bg-sky-50 px-3 py-1 text-xs font-extrabold text-[#0284C7]">
                          {selectedVocab.topicName}
                        </span>
                      )}
                    </div>

                    <h2 className="mt-3 font-heading text-4xl font-extrabold tracking-tight text-slate-900">
                      {selectedVocab.word}
                    </h2>
                    <p className="mt-1 font-mono text-base font-medium text-slate-500">
                      {selectedVocab.phonetic}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleBookmark(selectedVocab)}
                      className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold ${
                        savedKeySet.has(savedWordKey(selectedVocab.sourceType, selectedVocab.id))
                          ? 'duo-btn-orange'
                          : 'duo-btn-ghost'
                      }`}
                    >
                      {savedKeySet.has(savedWordKey(selectedVocab.sourceType, selectedVocab.id)) ? (
                        <>
                          <BookmarkCheck className="h-4.5 w-4.5" />
                          <span>Đã lưu trong Sổ từ</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-4.5 w-4.5" />
                          <span>Lưu vào Sổ từ</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyWord(selectedVocab.word)}
                      className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
                    >
                      <Copy className="h-4 w-4" />
                      <span>Sao chép</span>
                    </button>
                  </div>
                </div>

                {/* Audio Controls */}
                <AudioPlayerControls
                  word={selectedVocab.word}
                  audioUrl={selectedVocab.audioUrl}
                />

                {/* Meaning & Highlighted Example */}
                <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/50 p-6">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                    Nghĩa tiếng Việt
                  </p>
                  <p className="mt-1.5 font-heading text-2xl font-extrabold text-slate-900">
                    {selectedVocab.vietnameseMeaning}
                  </p>

                  <div className="mt-5 border-t-2 border-amber-200/70 pt-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Câu ví dụ song ngữ
                    </p>
                    <p className="mt-1.5 text-base font-semibold leading-relaxed text-slate-900">
                      {highlightWordInExample(selectedVocab.exampleEn, selectedVocab.word).map(
                        (token, idx) =>
                          token.highlight ? (
                            <mark
                              key={idx}
                              className="rounded-md bg-amber-200/90 px-1.5 py-0.5 font-extrabold text-amber-950"
                            >
                              {token.text}
                            </mark>
                          ) : (
                            <span key={idx}>{token.text}</span>
                          ),
                      )}
                    </p>
                    <p className="mt-1.5 text-sm font-medium text-slate-600">{selectedVocab.exampleVi}</p>
                  </div>
                </div>

                {/* Related words in same topic */}
                {relatedWords.length > 0 && (
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Từ cùng chủ đề ({selectedVocab.topicName})
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {relatedWords.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelectedWordKey(savedWordKey(rel.sourceType, rel.id))}
                          className="duo-btn-ghost rounded-xl px-3.5 py-2 text-xs font-extrabold"
                        >
                          {rel.word} — {rel.vietnameseMeaning}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ) : (
              <EmptyState
                title="Chọn một từ để xem chi tiết"
                description="Nghĩa tiếng Việt, phiên âm IPA, phát âm US/UK và câu ví dụ song ngữ sẽ hiển thị tại đây."
              />
            )}
          </section>
        </div>
      )}
      </div>
    </div>
  );
}
