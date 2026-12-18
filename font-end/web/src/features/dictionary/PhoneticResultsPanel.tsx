import { ArrowLeft, Bookmark, BookmarkCheck, Sparkles, Zap } from 'lucide-react';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import { EmptyState, ErrorRetryBox, Skeleton } from '@/components/common/CommonUi';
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
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  medium: {
    label: 'Gần âm vừa',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-700',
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
      className="space-y-4 rounded-2xl border border-violet-200 bg-gradient-to-b from-violet-50/50 via-white to-white p-4 shadow-2xs sm:p-5"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-violet-100 pb-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1 text-xs font-bold text-white shadow-2xs">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Tìm kiếm nâng cao (Âm Việt hóa)</span>
          </span>
          <span className="text-sm font-semibold text-slate-700">
            Từ khóa: <strong className="text-violet-800">&ldquo;{query}&rdquo;</strong>
          </span>
          {result?.cached && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              <Zap className="h-3 w-3" />
              <span>Tức thì (Cache)</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {result?.quota && (
            <span
              data-testid="phonetic-quota-badge"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600"
            >
              Còn {result.quota.dailyRemaining}/{result.quota.dailyLimit} lượt AI hôm nay
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại tìm kiếm thường</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          <p className="text-xs font-semibold text-violet-700">
            AI đang phân tích âm đọc &ldquo;{query}&rdquo; và đối chiếu kho Oxford 3000...
          </p>
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : errorMessage ? (
        <ErrorRetryBox message={errorMessage} onRetry={onRetry} />
      ) : !result || result.results.length === 0 ? (
        <EmptyState
          title="Không tìm thấy từ tiếng Anh tương ứng với âm đọc này"
          description="Thử nhập âm đọc rõ hơn (vd: 'vi zít', 'đì sai', 'in vai rờ mần') hoặc quay lại tìm kiếm thường."
        />
      ) : (
        <div className="space-y-4">
          {result.results.map((candidate) => {
            const simMeta = SIMILARITY_BADGE[candidate.phoneticSimilarity] ?? SIMILARITY_BADGE.medium;
            const isTop = candidate.rank === 1;
            const primaryEntry = candidate.entries[0];

            return (
              <article
                key={`${candidate.rank}-${candidate.word}`}
                data-testid="phonetic-result-card"
                className={`rounded-2xl border p-4 transition ${
                  isTop
                    ? 'border-violet-300 bg-white ring-1 ring-violet-200/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-extrabold ${
                          isTop
                            ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        #{candidate.rank}
                      </span>
                      <h2 className="font-heading text-xl font-extrabold text-slate-900">
                        {candidate.word}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${simMeta.className}`}
                      >
                        {simMeta.label}
                      </span>
                      {candidate.inOxford3000 ? (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          Oxford 3000
                        </span>
                      ) : (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                          Ngoài kho Oxford 3000
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-violet-700">
                      {candidate.pronunciationHint}
                    </p>
                  </div>

                  {primaryEntry && (
                    <AudioPlayerControls
                      word={candidate.word}
                      audioUrl={primaryEntry.audioUrl}
                    />
                  )}
                </div>

                {/* Multi-POS separated entries */}
                <div className="mt-3.5 space-y-2.5 border-t border-slate-100 pt-3">
                  {candidate.entries.map((entry, idx) => {
                    const vocabItem = toVocabularyItem(candidate, entry);
                    const isBookmarked =
                      entry.vocabularyId !== null && savedIdSet.has(entry.vocabularyId);

                    return (
                      <div
                        key={`${candidate.word}-${entry.partOfSpeech}-${entry.vocabularyId ?? idx}`}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white">
                              {entry.partOfSpeech}
                            </span>
                            {entry.cefrLevel && (
                              <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                                {entry.cefrLevel}
                              </span>
                            )}
                            {entry.phonetic && (
                              <span className="font-mono text-xs text-slate-600">
                                {entry.phonetic}
                              </span>
                            )}
                            <span className="text-sm font-bold text-slate-900">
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
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                isBookmarked
                                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {isBookmarked ? (
                                <BookmarkCheck className="h-3.5 w-3.5 text-amber-500" />
                              ) : (
                                <Bookmark className="h-3.5 w-3.5" />
                              )}
                              <span>{isBookmarked ? 'Đã lưu' : 'Lưu từ'}</span>
                            </button>
                          )}
                        </div>

                        {entry.dbExample && (
                          <div className="mt-2 rounded-lg bg-white px-3 py-2 text-xs">
                            <p className="font-medium text-slate-800">
                              {highlightWordInExample(entry.dbExample.en, candidate.word).map(
                                (part, i) =>
                                  part.highlight ? (
                                    <mark
                                      key={i}
                                      className="rounded bg-violet-100 px-1 font-bold text-violet-900"
                                    >
                                      {part.text}
                                    </mark>
                                  ) : (
                                    <span key={i}>{part.text}</span>
                                  ),
                              )}
                            </p>
                            <p className="mt-0.5 text-slate-500">{entry.dbExample.vi}</p>
                          </div>
                        )}

                        {entry.aiExamples.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {entry.aiExamples.map((ex, exIdx) => (
                              <div
                                key={exIdx}
                                className="rounded-lg border border-violet-100 bg-violet-50/40 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                                    Ví dụ AI
                                  </span>
                                  <span className="font-medium text-slate-800">{ex.en}</span>
                                </div>
                                <p className="mt-0.5 text-slate-500">{ex.vi}</p>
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
