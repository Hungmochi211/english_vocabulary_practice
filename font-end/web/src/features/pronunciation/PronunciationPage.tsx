import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Ear,
  Headphones,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useVocabularyAudio, type AccentCode } from '@/hooks/useVocabularyAudio';
import { MimiMascot } from '@/components/common/MimiMascot';
import {
  IPA_SOUNDS,
  MINIMAL_PAIRS,
  pronunciationProgressAdapter,
  type IpaCategory,
  type IpaSoundItem,
  type PronunciationProgressMap,
} from '@/features/pronunciation/ipaData';
import { pronunciationApi } from '@/services/api/pronunciation.api';
import { DictationTabView } from '@/features/pronunciation/DictationTabView';
import { getAllDictationLessons } from '@/features/pronunciation/dictationData';

type CategoryFilter = 'all' | IpaCategory;

export function PronunciationPage() {
  const { play } = useVocabularyAudio();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'dictation' ? 'dictation' : 'ipa';
  const [accent, setAccent] = useState<AccentCode>('en-US');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [localProgress] = useState<PronunciationProgressMap>(() =>
    pronunciationProgressAdapter.getAll(),
  );
  const [selectedSound, setSelectedSound] = useState<IpaSoundItem | null>(null);

  const progressQuery = useQuery({
    queryKey: ['pronunciation', 'progress'],
    queryFn: () => pronunciationApi.getProgress(),
  });

  const progress: PronunciationProgressMap = progressQuery.data?.progressMap ?? localProgress;

  const vowels = useMemo(() => IPA_SOUNDS.filter((s) => s.category === 'vowel'), []);
  const consonants = useMemo(() => IPA_SOUNDS.filter((s) => s.category === 'consonant'), []);
  const [dictationCount, setDictationCount] = useState<number>(() => getAllDictationLessons().length);
  const masteredCount = useMemo(
    () => IPA_SOUNDS.filter((s) => (progress[s.id] ?? 0) >= 100).length,
    [progress],
  );
  const overallPct = Math.round(
    IPA_SOUNDS.reduce((sum, s) => sum + (progress[s.id] ?? 0), 0) / Math.max(1, IPA_SOUNDS.length),
  );

  function speak(word: string, rate: 1 | 0.7 = 1) {
    void play({ word, rate, accent });
  }

  function handleOpenSound(sound: IpaSoundItem) {
    setSelectedSound(sound);
    speak(sound.exampleWord, 1);
  }

  function renderSoundSection(
    title: string,
    subtitle: string,
    items: IpaSoundItem[],
    tone: 'sky' | 'violet',
  ) {
    const badgeBg =
      tone === 'sky'
        ? 'bg-[#DDF4FF] text-[#0284C7] border-[#84D8FF]'
        : 'bg-purple-50 text-[#7E22CE] border-purple-200';
    const countBg =
      tone === 'sky' ? 'bg-sky-100 text-[#0284C7]' : 'bg-purple-100 text-[#7E22CE]';

    return (
      <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-heading text-xl font-extrabold text-slate-900">{title}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${countBg}`}>
                {items.length} âm
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">{subtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((sound) => {
            const pct = progress[sound.id] ?? 0;
            const isMastered = pct >= 100;
            return (
              <div
                key={sound.id}
                onClick={() => handleOpenSound(sound)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenSound(sound);
                  }
                }}
                className={`group flex cursor-pointer flex-col rounded-2xl border-2 p-3.5 transition hover:-translate-y-0.5 hover:shadow-xs ${
                  isMastered
                    ? 'border-[#58CC02]/50 bg-[#F2FFE5]/70 hover:border-[#58CC02]'
                    : 'border-slate-200/80 bg-slate-50/50 hover:border-[#1CB0F6] hover:bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl border font-heading text-xl font-extrabold ${badgeBg}`}
                    >
                      {sound.symbol}
                    </div>
                    {isMastered && (
                      <span
                        title="Đã thành thạo"
                        className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-xs"
                      >
                        <CheckCircle2 className="h-4 w-4 text-[#58CC02]" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="block truncate font-heading text-sm font-extrabold text-slate-900">
                      {sound.exampleWord}
                    </strong>
                    <p className="truncate font-mono text-[11px] font-semibold text-slate-500">
                      {sound.exampleIpa}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Nghe mẫu ${sound.exampleWord}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      speak(sound.exampleWord, 1);
                    }}
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1899D6] transition hover:border-[#1CB0F6] hover:bg-sky-50"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isMastered ? 'bg-[#58CC02]' : 'bg-[#1CB0F6]'
                      }`}
                      style={{ width: `${Math.max(pct, 0)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-extrabold text-slate-500">{pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] w-full bg-white pb-12">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* LexiTag Cohesive Header Banner with Integrated Mode Switcher */}
        <header
          className={`flex flex-col justify-between gap-5 rounded-3xl border-2 border-b-[6px] p-6 text-white shadow-md transition-colors duration-300 lg:flex-row lg:items-center lg:px-8 ${
            activeTab === 'dictation'
              ? 'border-[#047857] bg-gradient-to-r from-[#10B981] via-[#059669] to-[#0284C7]'
              : 'border-[#0284C7] bg-gradient-to-r from-[#0EA5E9] via-[#0284C7] to-[#4F46E5]'
          }`}
        >
          <div className="flex items-center gap-4">
            <div className="duo-hero-float shrink-0 rounded-2xl bg-white/95 p-2 shadow-inner">
              <MimiMascot
                mood="listen"
                size={86}
                alt={
                  activeTab === 'dictation'
                    ? 'Mèo Mimi luyện nghe chép chính tả'
                    : 'Mèo Mimi luyện phát âm IPA'
                }
              />
            </div>
            <div>
              <span className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[11px] bg-white px-3 text-xs font-extrabold text-[#223054] shadow-xs">
                {activeTab === 'dictation' ? (
                  <>
                    <Headphones className="h-4 w-4 text-[#059669]" />
                    <span>{dictationCount} bài nghe • LexiTag gốc · Nguồn mở · YouTube</span>
                  </>
                ) : (
                  <>
                    <Ear className="h-4 w-4 text-[#0284C7]" />
                    <span>
                      {masteredCount}/{IPA_SOUNDS.length} âm thành thạo • {overallPct}% tổng tiến độ
                    </span>
                  </>
                )}
              </span>
              <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {activeTab === 'dictation' ? 'Nghe chép chính tả' : 'Phát âm chuẩn IPA'}
              </h1>
              <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                {activeTab === 'dictation'
                  ? 'Luyện nghe sâu từng câu, chấm xanh/đỏ tức thì và chạm từ để tra nghĩa nhanh.'
                  : 'Học khẩu hình từng âm theo chuẩn giọng US/UK và luyện phân biệt cặp âm dễ nhầm.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-start gap-3 lg:flex-nowrap lg:justify-end">
            {/* Left column: US/UK toggle aligned on Row 1 next to the mode switcher */}
            {activeTab === 'ipa' && (
              <div className="inline-flex rounded-2xl bg-white/20 p-1 backdrop-blur-xs">
                {(['en-US', 'en-GB'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={accent === code}
                    onClick={() => setAccent(code)}
                    className={`cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      accent === code
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-white hover:bg-white/15'
                    }`}
                  >
                    {code === 'en-US' ? 'Giọng US' : 'Giọng UK'}
                  </button>
                ))}
              </div>
            )}

            {/* Right column: Mode Switcher (Row 1) + equal-width parallel CTA (Row 2) */}
            <div className="flex flex-col items-stretch gap-2.5">
              <div
                role="tablist"
                aria-label="Chuyển chế độ Nghe & Nói"
                className="inline-flex rounded-2xl bg-white/20 p-1 backdrop-blur-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'ipa'}
                  onClick={() => setSearchParams({})}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    activeTab === 'ipa'
                      ? 'bg-white text-[#0284C7] shadow-xs'
                      : 'text-white hover:bg-white/15'
                  }`}
                >
                  <Ear className="h-3.5 w-3.5" />
                  <span>Phát âm &amp; Nói</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'dictation'}
                  onClick={() => setSearchParams({ tab: 'dictation' })}
                  className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    activeTab === 'dictation'
                      ? 'bg-white text-[#059669] shadow-xs'
                      : 'text-white hover:bg-white/15'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>Nghe chép</span>
                </button>
              </div>

              {activeTab === 'dictation' ? (
                <Link
                  to="/pronunciation/dictation"
                  className="duo-btn-orange inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
                >
                  <Headphones className="h-4 w-4" />
                  <span>Bắt đầu nghe ngay</span>
                </Link>
              ) : (
                <Link
                  to="/pronunciation/practice"
                  className="duo-btn-orange inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
                >
                  <Ear className="h-4 w-4" />
                  <span>Luyện nghe cặp âm</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        {activeTab === 'dictation' ? (
          <DictationTabView onLessonsCountChange={setDictationCount} />
        ) : (
          <>
        {/* Category Filter Tabs */}
        <div className="flex items-center justify-between gap-3">
          <div className="sidebar-scroll flex max-w-full flex-nowrap gap-1.5 overflow-x-auto rounded-2xl border-2 border-slate-100 bg-slate-50/80 p-1.5">
            {(
              [
                { id: 'all', label: `Tất cả (${IPA_SOUNDS.length})` },
                { id: 'vowel', label: `Nguyên âm (${vowels.length})` },
                { id: 'consonant', label: `Phụ âm (${consonants.length})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold transition sm:px-4 ${
                    active
                      ? 'bg-white text-[#0284C7] shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Structured LexiTag Sound Cards */}
          <div className="space-y-6 lg:col-span-8">
            {(filter === 'all' || filter === 'vowel') &&
              renderSoundSection(
                'Nguyên âm',
                'Các âm đơn & đôi quyết định độ mở miệng và trường độ khi nói tiếng Anh.',
                vowels,
                'sky',
              )}

            {(filter === 'all' || filter === 'consonant') &&
              renderSoundSection(
                'Phụ âm',
                'Chú ý các âm bật hơi, rung dây thanh và âm cuối người Việt dễ nuốt.',
                consonants,
                'violet',
              )}
          </div>

          {/* Right: Dedicated Minimal Pairs Practice Column */}
          <aside className="space-y-5 lg:col-span-4">
            <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 lg:sticky lg:top-20">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-[#EA580C]">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-heading text-base font-extrabold text-slate-900">
                    Cặp âm dễ nhầm
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    Bấm từ để nghe hoặc mở trang luyện tập
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {MINIMAL_PAIRS.map((pair) => (
                  <div
                    key={pair.id}
                    className="rounded-2xl border-2 border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#0284C7]">
                        {pair.title}
                      </span>
                      <Link
                        to={`/pronunciation/practice?pair=${encodeURIComponent(pair.id)}`}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#EA580C] hover:underline"
                      >
                        <span>Luyện nghe</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => speak(pair.wordA, 1)}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-extrabold text-slate-800 hover:border-[#1CB0F6]"
                      >
                        <span>{pair.wordA}</span>
                        <Volume2 className="h-3.5 w-3.5 text-[#1CB0F6]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => speak(pair.wordB, 1)}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-extrabold text-slate-800 hover:border-[#1CB0F6]"
                      >
                        <span>{pair.wordB}</span>
                        <Volume2 className="h-3.5 w-3.5 text-[#1CB0F6]" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <Link
                to="/pronunciation/practice"
                className="duo-btn-blue mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
              >
                <Ear className="h-4.5 w-4.5" />
                <span>Mở trang luyện nghe (5 câu)</span>
              </Link>
            </section>
          </aside>
        </div>
          </>
        )}
      </div>

      {/* Sound Detail Modal */}
      {selectedSound && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết âm ${selectedSound.symbol}`}
        >
          <div className="duo-scene-pop flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl">
            {/* Fixed Header */}
            <div className="flex shrink-0 items-start justify-between gap-4 border-b-2 border-slate-100 px-6 pt-5 pb-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[#1CB0F6] bg-[#DDF4FF] font-heading text-3xl font-extrabold text-[#1899D6]">
                  {selectedSound.symbol}
                </div>
                <div>
                  <h2 className="font-heading text-xl font-extrabold text-slate-900">
                    /{selectedSound.symbol}/ — {selectedSound.exampleWord}
                  </h2>
                  <p className="font-mono text-sm font-bold text-slate-500">
                    {selectedSound.exampleIpa} • Tiến độ: {progress[selectedSound.id] ?? 0}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng chi tiết âm"
                onClick={() => setSelectedSound(null)}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => speak(selectedSound.exampleWord, 1)}
                  className="duo-btn-blue inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Nghe chuẩn 1.0×</span>
                </button>
                <button
                  type="button"
                  onClick={() => speak(selectedSound.exampleWord, 0.7)}
                  className="duo-btn-ghost inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <Volume2 className="h-4 w-4" />
                  <span>Nghe chậm 0.7×</span>
                </button>
              </div>

              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5">
                  <strong className="block text-xs font-extrabold uppercase tracking-wide text-[#0284C7]">
                    Mẹo đặt khẩu hình
                  </strong>
                  <p className="mt-1 text-sm font-medium text-slate-800">{selectedSound.tipVi}</p>
                </div>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
                  <strong className="block text-xs font-extrabold uppercase tracking-wide text-[#B45309]">
                    Lỗi người Việt hay mắc
                  </strong>
                  <p className="mt-1 text-sm font-medium text-slate-800">
                    {selectedSound.commonMistakeVi}
                  </p>
                </div>
              </div>

              <div className="mt-5">
                <h3 className="mb-2.5 text-sm font-extrabold text-slate-800">Từ ví dụ</h3>
                <div className="space-y-2">
                  {selectedSound.words.map((w) => (
                    <div
                      key={w.word}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <strong className="font-heading text-sm font-extrabold text-slate-900">
                          {w.word}
                        </strong>
                        <span className="ml-2 font-mono text-xs text-slate-500">{w.ipa}</span>
                        <span className="ml-2 text-xs font-medium text-slate-600">• {w.meaning}</span>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => speak(w.word, 1)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-extrabold text-[#1899D6] hover:bg-sky-50"
                        >
                          1.0×
                        </button>
                        <button
                          type="button"
                          onClick={() => speak(w.word, 0.7)}
                          className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-extrabold text-slate-600 hover:bg-slate-100"
                        >
                          0.7×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t-2 border-slate-100 bg-white px-6 py-4">
              <Link
                to={`/dictionary?q=${encodeURIComponent(selectedSound.exampleWord)}`}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1899D6] hover:underline"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Xem trong Tra từ</span>
              </Link>

              <Link
                to="/pronunciation/practice"
                onClick={() => setSelectedSound(null)}
                className="duo-btn-orange inline-flex items-center gap-1.5 rounded-2xl px-5 py-2.5 text-sm font-extrabold"
              >
                <Ear className="h-4 w-4" />
                <span>Luyện nghe để tăng tiến độ</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
