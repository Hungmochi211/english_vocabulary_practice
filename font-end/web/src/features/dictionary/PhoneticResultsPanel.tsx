import { ArrowLeft, Bookmark, BookmarkCheck } from 'lucide-react';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { EmptyState, ErrorRetryBox } from '@/components/common/CommonUi';
import { DuoBoltIcon } from '@/components/common/DuoIcons';
import { highlightWordInExample } from '@/utils/fuzzySearch';
import type {
  PhoneticCandidateGroup,
  PhoneticLookupResult,
  PhoneticSimilarityLevel,
  PhoneticWordEntry,
  VocabularyItem,
} from '@/types/models';

interface PhoneticResultsPanelProps {
  query: string;
  loading: boolean;
  errorMessage: string | null;
  result: PhoneticLookupResult | null;
  savedIdSet: Set<number>;
  onToggleBookmark: (item: VocabularyItem) => void;
  onRetry: () => void;
  onClose: () => void;
}

const SIMILARITY_BADGE: Record<
  PhoneticSimilarityLevel,
  { label: string; className: string }
> = {
  high: {
    label: 'Gần âm nhất',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  },
  medium: {
    label: 'Gần âm vừa',
    className: 'border-sky-300 bg-sky-50 text-[#0284C7]',
  },
  low: {
    label: 'Liên quan âm',
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  },
};

function toVocabularyItem(
  candidate: PhoneticCandidateGroup,
  entry: PhoneticWordEntry,
): VocabularyItem | null {
  if (!entry.vocabularyId) return null;
  return {
    id: entry.vocabularyId,
    word: candidate.word,
    cefrLevel: entry.cefrLevel ?? 'A1',
    partOfSpeech: entry.partOfSpeech,
    phonetic: entry.phonetic,
    vietnameseMeaning: entry.vietnameseMeaning,
    exampleEn: entry.dbExample?.en ?? entry.aiExamples[0]?.en ?? '',
    exampleVi: entry.dbExample?.vi ?? entry.aiExamples[0]?.vi ?? '',
    topicId: 0,
    audioUrl: entry.audioUrl,
  };
}

export function PhoneticResultsPanel({
  query,
  loading,
  errorMessage,
  result,
  savedIdSet,
  onToggleBookmark,
  onRetry,
  onClose,
}: PhoneticResultsPanelProps) {
  return (
    <section
      aria-label="Kết quả Tìm kiếm nâng cao theo âm đọc"
      className="duo-scene-pop space-y-5 rounded-3xl border-2 border-[#CE82FF]/70 border-b-4 bg-white p-5 sm:p-7"
    >
      {/* Top Header Strip */}
      <div className="flex flex-col justify-between gap-3 border-b-2 border-slate-100 pb-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[34px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#CE82FF] to-[#8B5CF6] px-3 py-1 text-xs font-extrabold text-white shadow-xs">
            <img
              src="/icons/ui/agent.svg"
              width={20}
              height={20}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="h-5 w-5 shrink-0 select-none object-contain"
            />
            <span>Tìm kiếm nâng cao</span>
          </span>
          <strong className="font-heading text-base font-extrabold text-[#7C3AED]">
            &ldquo;{query}&rdquo;
          </strong>
          {result?.cached && (
            <span className="inline-flex items-center gap-1 rounded-xl border-2 border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-700">
              <DuoBoltIcon size={14} />
              <span>Tức thì (Cache)</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {result?.quota && (
            <span
              data-testid="phonetic-quota-badge"
              className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-700"
            >
              Còn {result.quota.dailyRemaining}/{result.quota.dailyLimit} lượt
            </span>
          )}
          <button
            type="button"
            aria-label="Quay lại tìm kiếm thường"
            onClick={onClose}
            className="duo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div
          aria-busy="true"
          className="flex flex-col items-center justify-center gap-6 rounded-2xl px-5 py-9 text-center sm:flex-row sm:gap-12 sm:text-left"
          style={{
            background: 'radial-gradient(ellipse at 42% 100%, #f4f2ff, transparent 76%)',
          }}
        >
          <div className="relative isolate h-44 w-44 shrink-0 sm:h-52 sm:w-52">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[5%_1%_1%] -z-10 rounded-full bg-[#ece9ff]"
            />
            <img
              src="/mascot/study/mimi-search.svg?v=2"
              width={208}
              height={208}
              alt="Mimi soi từ điển"
              draggable={false}
              className="h-full w-full select-none object-contain"
            />
          </div>

          <div role="status" aria-atomic="true" className="w-full max-w-[395px]">
            <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[#6542d5]">
              <span>Mimi đang tra từ</span>
              <i className="duo-jump-dot ml-0.5" aria-hidden="true" />
              <i className="duo-jump-dot duo-jump-dot-2" aria-hidden="true" />
              <i className="duo-jump-dot duo-jump-dot-3" aria-hidden="true" />
            </div>
            <h2 className="mt-1 font-heading text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              &ldquo;{query}&rdquo;
            </h2>
            <p className="mt-1.5 text-sm font-semibold text-slate-500">
              Đang tìm cách viết và nghĩa phù hợp.
            </p>
            <div className="duo-scan-track mx-auto mt-5 max-w-[320px] sm:mx-0" aria-hidden="true" />
          </div>
        </div>
      ) : errorMessage ? (
        <ErrorRetryBox message={errorMessage} onRetry={onRetry} />
      ) : !result || result.results.length === 0 ? (
        <EmptyState
          title="Không tìm thấy từ tiếng Anh tương ứng với âm đọc này"
          description="Thử nhập âm đọc rõ hơn (vd: 'vi zít', 'đì sai', 'in vai rờ mần') hoặc quay lại tìm kiếm thường."
        />
      ) : (
        <div className="space-y-5">
          {result.results.map((candidate) => {
            const simMeta = SIMILARITY_BADGE[candidate.phoneticSimilarity] ?? SIMILARITY_BADGE.medium;
            const isTop = candidate.rank === 1;
            const primaryEntry = candidate.entries[0];

            return (
              <article
                key={`${candidate.rank}-${candidate.word}`}
                data-testid="phonetic-result-card"
                className={`rounded-3xl border-2 border-b-4 bg-white p-5 transition sm:p-6 ${
                  isTop
                    ? 'border-[#CE82FF] ring-2 ring-[#CE82FF]/20'
                    : 'border-[#E5E5E5]'
                }`}
              >
                {/* Candidate Header: Rank + Word + Badges + Audio */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-xl px-2.5 py-1 font-heading text-xs font-extrabold ${
                          isTop
                            ? 'bg-[#FF9600] text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        #{candidate.rank}
                      </span>
                      <h2 className="font-heading text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                        {candidate.word}
                      </h2>
                      <span
                        className={`rounded-xl border-2 px-2.5 py-0.5 text-xs font-extrabold ${simMeta.className}`}
                      >
                        {simMeta.label}
                      </span>
                      {candidate.inOxford3000 ? (
                        <span className="rounded-xl bg-[#DDF4FF] px-2.5 py-0.5 text-xs font-extrabold text-[#0284C7]">
                          Oxford 3000
                        </span>
                      ) : (
                        <span className="rounded-xl border-2 border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-extrabold text-amber-800">
                          Ngoài kho Oxford 3000
                        </span>
                      )}
                    </div>

                    {candidate.pronunciationHint && (
                      <p className="rounded-xl border border-purple-200/80 bg-purple-50/60 px-3.5 py-2 text-sm font-semibold text-[#6D28D9]">
                        {candidate.pronunciationHint}
                      </p>
                    )}
                  </div>

                  {primaryEntry && (
                    <div className="shrink-0">
                      <AudioPlayerControls
                        word={candidate.word}
                        audioUrl={primaryEntry.audioUrl}
                      />
                    </div>
                  )}
                </div>

                {/* Multi-POS separated entries */}
                <div className="mt-5 space-y-3 border-t-2 border-slate-100 pt-4">
                  {candidate.entries.map((entry, idx) => {
                    const vocabItem = toVocabularyItem(candidate, entry);
                    const isBookmarked =
                      entry.vocabularyId !== null && savedIdSet.has(entry.vocabularyId);

                    return (
                      <div
                        key={`${candidate.word}-${entry.partOfSpeech}-${entry.vocabularyId ?? idx}`}
                        className="space-y-3 rounded-2xl border-2 border-slate-100 bg-slate-50/70 p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-xl bg-slate-900 px-2.5 py-1 text-xs font-extrabold text-white">
                              {entry.partOfSpeech}
                            </span>
                            {entry.cefrLevel && (
                              <span className="rounded-xl bg-[#FF9600] px-2.5 py-1 text-xs font-extrabold text-white">
                                {entry.cefrLevel}
                              </span>
                            )}
                            {entry.phonetic && (
                              <span className="font-mono text-sm font-semibold text-slate-500">
                                {entry.phonetic}
                              </span>
                            )}
                            <span className="font-heading text-lg font-extrabold text-slate-900">
                              {entry.vietnameseMeaning}
                            </span>
                          </div>

                          {vocabItem && (
                            <button
                              type="button"
                              onClick={() => onToggleBookmark(vocabItem)}
                              aria-label={
                                isBookmarked
                                  ? `Bỏ lưu ${candidate.word} (${entry.partOfSpeech})`
                                  : `Lưu ${candidate.word} (${entry.partOfSpeech}) vào Sổ từ`
                              }
                              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                                isBookmarked ? 'duo-btn-orange' : 'duo-btn-ghost'
                              }`}
                            >
                              {isBookmarked ? (
                                <BookmarkCheck className="h-4 w-4" />
                              ) : (
                                <Bookmark className="h-4 w-4" />
                              )}
                              <span>{isBookmarked ? 'Đã lưu' : 'Lưu từ'}</span>
                            </button>
                          )}
                        </div>

                        {entry.dbExample && (
                          <div className="rounded-2xl border-2 border-amber-200/70 bg-amber-50/40 px-4 py-3 text-sm">
                            <p className="font-semibold text-slate-900">
                              {highlightWordInExample(entry.dbExample.en, candidate.word).map(
                                (part, i) =>
                                  part.highlight ? (
                                    <mark
                                      key={i}
                                      className="rounded-md bg-amber-200/90 px-1.5 py-0.5 font-extrabold text-amber-950"
                                    >
                                      {part.text}
                                    </mark>
                                  ) : (
                                    <span key={i}>{part.text}</span>
                                  ),
                              )}
                            </p>
                            <p className="mt-1 text-xs font-medium text-slate-600">
                              {entry.dbExample.vi}
                            </p>
                          </div>
                        )}

                        {entry.aiExamples.length > 0 && (
                          <div className="space-y-2">
                            {entry.aiExamples.map((ex, exIdx) => (
                              <div
                                key={exIdx}
                                className="rounded-2xl border-2 border-[#CE82FF]/35 bg-white px-4 py-3 text-sm"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-lg bg-[#A855F7] px-2 py-0.5 text-[11px] font-extrabold text-white">
                                    Ví dụ AI
                                  </span>
                                  <span className="font-semibold text-slate-900">{ex.en}</span>
                                </div>
                                <p className="mt-1 text-xs font-medium text-slate-600">{ex.vi}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
