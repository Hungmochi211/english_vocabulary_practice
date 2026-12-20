import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Clock, ExternalLink, Headphones, Loader2, Play, Plus, Search, Sparkles, Tag, Trash2, X } from 'lucide-react';
import { CefrLevelBadge } from '@/components/common/VocabBadges';
import { TactileSelect } from '@/components/common/TactileSelect';
import { useToast } from '@/components/common/CommonUi';
import { pronunciationApi, type YouTubeSearchVideoItem } from '@/services/api/pronunciation.api';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import type { CefrLevel } from '@/types/models';
import {
  DICTATION_SOURCE_META,
  clearDictationProgress,
  extractYouTubeId,
  formatSec,
  getAllDictationLessons,
  loadCustomDictationLessons,
  loadDictationProgressMap,
  parseTranscriptInput,
  saveCustomDictationLessons,
  type DictationLesson,
  type DictationSourceType,
} from '@/features/pronunciation/dictationData';

type SourceFilter = 'all' | DictationSourceType;

const AI_TOPIC_SUGGESTIONS = [
  'Giao tiếp quán cà phê',
  'Phỏng vấn xin việc',
  'Du lịch sân bay',
  'Họp nhóm công sở',
  'Hỏi đường & Mua sắm',
  'Sức khỏe & Thể thao',
];

const YOUTUBE_SEARCH_CHIPS = [
  'daily conversation',
  'travel vlog',
  'job interview',
  'BBC Learning English',
  'VOA Learning English',
  'TED-Ed',
];

function slugToEnglishQuery(slug: string): string {
  return slug.replace(/[_-]+/g, ' ').trim();
}

export function DictationTabView() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [lessons, setLessons] = useState<DictationLesson[]>(() => getAllDictationLessons());
  const progressMap = useMemo(() => loadDictationProgressMap(), [lessons]);
  const [modalOpen, setModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);

  // Load all real project topics dynamically from DB
  const { data: projectTopics = [] } = useQuery({
    queryKey: ['topics'],
    queryFn: vocabularyApi.listTopics,
    staleTime: 5 * 60_000,
  });

  const topicOptions = useMemo(() => {
    const names = projectTopics.map((t) => t.name).filter(Boolean);
    return names.length > 0 ? names : AI_TOPIC_SUGGESTIONS;
  }, [projectTopics]);

  // YouTube Video Finder state
  const [ytSearchQuery, setYtSearchQuery] = useState('daily life');
  const [ytSearchTopic, setYtSearchTopic] = useState('Đời sống & Thói quen hàng ngày');
  const [ytSearchLevel, setYtSearchLevel] = useState<'A1' | 'A2' | 'B1' | 'B2' | 'C1'>('A2');
  const [ytSearchDuration, setYtSearchDuration] = useState<'short' | 'medium'>('short');
  const [ytSearching, setYtSearching] = useState(false);
  const [ytResults, setYtResults] = useState<YouTubeSearchVideoItem[]>([]);
  const [ytSearchNotice, setYtSearchNotice] = useState<string | null>(null);
  const [ytDirectSearchUrl, setYtDirectSearchUrl] = useState<string | null>(null);
  const [importingVideoId, setImportingVideoId] = useState<string | null>(null);

  // Add custom YouTube lesson form state
  const [ytUrl, setYtUrl] = useState('');
  const [title, setTitle] = useState('');
  const [ytTopic, setYtTopic] = useState('Đời sống & Thói quen hàng ngày');
  const [linesText, setLinesText] = useState('');
  const [importingYt, setImportingYt] = useState(false);
  const [showManualTranscript, setShowManualTranscript] = useState(false);
  const [ytNotice, setYtNotice] = useState<string | null>(null);

  // AI lesson generator form state
  const [aiTopic, setAiTopic] = useState('Đời sống & Thói quen hàng ngày');
  const [aiLevel, setAiLevel] = useState<CefrLevel>('A2');
  const [aiCount, setAiCount] = useState(4);
  const [generatingAi, setGeneratingAi] = useState(false);

  const parsedPreviewCount = useMemo(
    () => parseTranscriptInput(linesText, 'preview').length,
    [linesText],
  );

  const filtered = useMemo(
    () =>
      lessons.filter((item) => {
        if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) return false;
        if (topicFilter !== 'all' && item.topicLabel !== topicFilter) return false;
        return true;
      }),
    [lessons, sourceFilter, topicFilter],
  );

  function handleDeleteCustom(id: string) {
    clearDictationProgress(id);
    const nextCustom = loadCustomDictationLessons().filter((l) => l.id !== id);
    saveCustomDictationLessons(nextCustom);
    setLessons(getAllDictationLessons());
    showToast('Đã xóa bài YouTube tự thêm.', 'success');
  }

  async function handleAddYouTubeLesson(e: FormEvent) {
    e.preventDefault();
    const ytId = extractYouTubeId(ytUrl);
    if (!ytId) {
      setYtNotice('Link YouTube chưa hợp lệ. Hãy dán link dạng youtube.com/watch?v=... hoặc youtu.be/...');
      return;
    }

    setImportingYt(true);
    setYtNotice(null);
    try {
      const res = await pronunciationApi.importYouTubeDictation({
        url: ytUrl.trim(),
        title: title.trim() || undefined,
        rawTranscript: linesText.trim() || undefined,
      });

      if (res.status === 'no_captions') {
        setShowManualTranscript(true);
        setYtNotice(
          res.message ||
            'Video này chưa có phụ đề tiếng Anh công khai. Bạn dán nhanh file .srt / .vtt hoặc transcript bên dưới để AI tự chia câu & chấm CEFR nhé!',
        );
        return;
      }

      if (res.status !== 'ok' || !res.lesson || res.lesson.sentences.length === 0) {
        // If user pasted SRT/VTT manually and AI failed, fall back to local parser so they aren't blocked
        if (linesText.trim()) {
          const fallbackSentences = parseTranscriptInput(linesText, `yt-${ytId}`);
          if (fallbackSentences.length > 0) {
            const fallbackLesson: DictationLesson = {
              id: `custom-yt-${Date.now()}`,
              title: title.trim() || 'Bài nghe YouTube tự thêm',
              description: 'Phát trực tiếp qua trình phát YouTube chính thức (không lưu trữ video).',
              cefrLevel: 'B1',
              topicLabel: ytTopic || 'Đời sống & Thói quen hàng ngày',
              sourceType: 'youtube_embed',
              sourceLabel: 'YouTube (tự dán transcript)',
              sourceUrl: `https://www.youtube.com/watch?v=${ytId}`,
              youtubeId: ytId,
              estimatedMinutes: Math.max(2, Math.ceil(fallbackSentences.length * 0.8)),
              isCustom: true,
              sentences: fallbackSentences,
            };
            saveCustomDictationLessons([fallbackLesson, ...loadCustomDictationLessons()]);
            setLessons(getAllDictationLessons());
            setModalOpen(false);
            setYtUrl('');
            setTitle('');
            setLinesText('');
            setShowManualTranscript(false);
            showToast(`Đã tách ${fallbackSentences.length} câu từ transcript (tạm gán B1).`, 'success');
            navigate(`/pronunciation/dictation?lesson=${encodeURIComponent(fallbackLesson.id)}`);
            return;
          }
        }
        setYtNotice(res.message || 'Chưa phân tích được video này. Bạn thử lại hoặc dán phụ đề bên dưới.');
        return;
      }

      const newLesson: DictationLesson = {
        id: `custom-yt-${Date.now()}`,
        title: res.lesson.title,
        description: res.lesson.description,
        cefrLevel: res.lesson.cefrLevel,
        cefrReasonVi: res.lesson.cefrReasonVi,
        topicLabel: ytTopic || 'Đời sống & Thói quen hàng ngày',
        sourceType: 'youtube_embed',
        sourceLabel:
          res.captionSource === 'youtube_auto'
            ? 'YouTube (phụ đề tự động · AI chia câu)'
            : 'YouTube (transcript · AI chia câu)',
        sourceUrl: `https://www.youtube.com/watch?v=${ytId}`,
        youtubeId: ytId,
        estimatedMinutes: Math.max(2, Math.ceil(res.lesson.sentences.length * 0.8)),
        isCustom: true,
        sentences: res.lesson.sentences,
      };

      saveCustomDictationLessons([newLesson, ...loadCustomDictationLessons()]);
      setLessons(getAllDictationLessons());
      setSourceFilter('all');
      setYtUrl('');
      setTitle('');
      setLinesText('');
      setShowManualTranscript(false);
      setYtNotice(null);
      setModalOpen(false);
      showToast(
        `AI đã chia ${newLesson.sentences.length} câu • Đánh giá trình độ ${newLesson.cefrLevel}!`,
        'success',
      );
      navigate(`/pronunciation/dictation?lesson=${encodeURIComponent(newLesson.id)}`);
    } catch {
      setShowManualTranscript(true);
      setYtNotice('Chưa kết nối được AI lúc này. Bạn có thể dán trực tiếp transcript/SRT bên dưới.');
    } finally {
      setImportingYt(false);
    }
  }

  async function handleGenerateAiLesson(e: FormEvent) {
    e.preventDefault();
    if (!aiTopic.trim()) {
      showToast('Hãy nhập hoặc chọn một chủ đề nhé.', 'error');
      return;
    }
    setGeneratingAi(true);
    try {
      const res = await pronunciationApi.generateDictation({
        topic: aiTopic.trim(),
        cefrLevel: aiLevel,
        count: aiCount,
      });
      if (!res.lesson || res.lesson.sentences.length === 0) {
        showToast('AI tạm bận, bạn thử lại sau vài giây hoặc chọn bài có sẵn nhé.', 'error');
        return;
      }
      const newLesson: DictationLesson = {
        id: `ai-dict-${Date.now()}`,
        title: res.lesson.title,
        description: res.lesson.description,
        cefrLevel: res.lesson.cefrLevel,
        topicLabel: res.lesson.topicLabel,
        sourceType: 'lexitag_original',
        sourceLabel: 'AI biên soạn riêng cho bạn',
        estimatedMinutes: Math.max(2, Math.ceil(res.lesson.sentences.length * 0.7)),
        isCustom: true,
        sentences: res.lesson.sentences,
      };
      const nextCustom = [newLesson, ...loadCustomDictationLessons()];
      saveCustomDictationLessons(nextCustom);
      setLessons(getAllDictationLessons());
      setAiModalOpen(false);
      showToast(`AI đã tạo xong bài "${newLesson.title}" (${newLesson.sentences.length} câu)!`, 'success');
      navigate(`/pronunciation/dictation?lesson=${encodeURIComponent(newLesson.id)}`);
    } catch {
      showToast('Chưa gọi được AI lúc này. Bạn thử lại sau nhé.', 'error');
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleSearchYouTube(e?: FormEvent) {
    e?.preventDefault();
    setYtSearching(true);
    setYtSearchNotice(null);
    try {
      const res = await pronunciationApi.searchYouTubeVideos({
        query: ytSearchQuery.trim() || 'english conversation',
        cefrLevel: ytSearchLevel,
        duration: ytSearchDuration,
      });
      setYtResults(res.videos);
      setYtDirectSearchUrl(res.directSearchUrl);
      if (res.status !== 'ok') {
        setYtSearchNotice(res.message || 'Chưa tải được danh sách video.');
      } else if (res.videos.length === 0) {
        setYtSearchNotice('Không tìm thấy video phù hợp có phụ đề. Bạn thử đổi từ khóa ngắn hơn nhé.');
      }
    } catch {
      setYtSearchNotice('Không kết nối được backend tìm video. Bạn thử lại sau nhé.');
    } finally {
      setYtSearching(false);
    }
  }

  async function handleImportFoundVideo(video: YouTubeSearchVideoItem) {
    setImportingVideoId(video.videoId);
    try {
      const res = await pronunciationApi.importYouTubeDictation({
        url: video.url,
        title: video.title,
      });
      if (res.status === 'ok' && res.lesson && res.lesson.sentences.length > 0) {
        const newLesson: DictationLesson = {
          id: `custom-yt-${Date.now()}`,
          title: res.lesson.title,
          description: res.lesson.description,
          cefrLevel: res.lesson.cefrLevel,
          cefrReasonVi: res.lesson.cefrReasonVi,
          topicLabel: ytSearchTopic || 'Đời sống & Thói quen hàng ngày',
          sourceType: 'youtube_embed',
          sourceLabel: `${video.channelTitle} · AI chia câu`,
          sourceUrl: video.url,
          youtubeId: video.videoId,
          estimatedMinutes: Math.max(2, Math.ceil(res.lesson.sentences.length * 0.8)),
          isCustom: true,
          sentences: res.lesson.sentences,
        };
        saveCustomDictationLessons([newLesson, ...loadCustomDictationLessons()]);
        setLessons(getAllDictationLessons());
        setSearchModalOpen(false);
        showToast(
          `Đã tạo "${newLesson.title}" (${newLesson.sentences.length} câu • ${newLesson.cefrLevel})!`,
          'success',
        );
        navigate(`/pronunciation/dictation?lesson=${encodeURIComponent(newLesson.id)}`);
        return;
      }
      // Fallback: open manual import modal pre-filled with this video
      setSearchModalOpen(false);
      setYtUrl(video.url);
      setTitle(video.title);
      setShowManualTranscript(true);
      setYtNotice(
        res.message ||
          'Video này chưa lấy được phụ đề tự động. Bạn dán nhanh transcript/SRT bên dưới nhé!',
      );
      setModalOpen(true);
    } catch {
      showToast('Chưa nhập được video lúc này, bạn thử lại sau nhé.', 'error');
    } finally {
      setImportingVideoId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-extrabold text-slate-900">
            Kho bài nghe chép ({filtered.length})
          </h2>
          <p className="text-xs font-medium text-slate-500">
            Chọn nguồn bài bên dưới để lọc nhanh theo bản quyền &amp; giọng đọc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TactileSelect
            size="sm"
            align="left"
            ariaLabel="Lọc theo chủ đề"
            value={topicFilter}
            onChange={setTopicFilter}
            options={[
              { value: 'all', label: 'Tất cả chủ đề' },
              ...topicOptions.map((name) => ({
                value: name,
                label: `${name} (${lessons.filter((l) => l.topicLabel === name).length})`,
              })),
            ]}
            className="min-w-[200px]"
          />

          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="duo-btn-green inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>Tạo bài bằng AI</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchModalOpen(true);
              if (ytResults.length === 0 && !ytSearchNotice) {
                void handleSearchYouTube();
              }
            }}
            className="duo-btn-blue inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
          >
            <Search className="h-4 w-4" />
            <span>Tìm video YouTube</span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="duo-btn-orange inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Dán link YouTube</span>
          </button>
        </div>
      </div>

      {/* Unified Source Filter + Copyright Legend Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setSourceFilter('all')}
          className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 p-3.5 text-left transition ${
            sourceFilter === 'all'
              ? 'border-[#1CB0F6] bg-[#DDF4FF]/55 shadow-xs'
              : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/70'
          }`}
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900">Tất cả nguồn</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-600">
              {lessons.length}
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-relaxed text-slate-500">
            Hiển thị toàn bộ bài gốc, nguồn mở và YouTube cá nhân.
          </p>
        </button>

        {(['lexitag_original', 'open_license', 'youtube_embed'] as const).map((src) => {
          const meta = DICTATION_SOURCE_META[src];
          const count = lessons.filter((l) => l.sourceType === src).length;
          const active = sourceFilter === src;
          const activeStyle =
            src === 'lexitag_original'
              ? 'border-emerald-400 bg-emerald-50/70 shadow-xs'
              : src === 'open_license'
                ? 'border-sky-400 bg-sky-50/70 shadow-xs'
                : 'border-violet-400 bg-violet-50/70 shadow-xs';
          return (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`flex cursor-pointer flex-col items-start rounded-2xl border-2 p-3.5 text-left transition ${
                active
                  ? activeStyle
                  : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                  <span className="truncate">{meta.shortLabel}</span>
                </span>
                <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-extrabold text-slate-600 ring-1 ring-slate-200/70">
                  {count}
                </span>
              </div>
              <p
                title={meta.description}
                className="mt-1 line-clamp-2 text-[11px] font-medium leading-relaxed text-slate-500"
              >
                {meta.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Lesson Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-10 text-center">
          <Headphones className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 font-heading text-base font-extrabold text-slate-700">
            Chưa có bài YouTube nhúng nào
          </p>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Bấm &ldquo;Tự thêm link YouTube&rdquo; để dán video yêu thích và luyện nghe chép riêng nhé.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="duo-btn-blue mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
          >
            <Plus className="h-4 w-4" />
            <span>Thêm bài YouTube đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((lesson) => {
            const meta = DICTATION_SOURCE_META[lesson.sourceType];
            const saved = progressMap[lesson.id];
            const doneCount = saved?.completedIndices?.length ?? 0;
            const totalCount = lesson.sentences.length;
            const inProgress = doneCount > 0 && doneCount < totalCount;
            const pct = inProgress ? Math.round((doneCount / Math.max(1, totalCount)) * 100) : 0;
            return (
              <article
                key={lesson.id}
                className="flex flex-col justify-between rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#84D8FF]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${meta.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                      <span>{meta.label}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <CefrLevelBadge level={lesson.cefrLevel} size="sm" />
                      {lesson.isCustom && (
                        <button
                          type="button"
                          aria-label={`Xóa bài ${lesson.title}`}
                          onClick={() => handleDeleteCustom(lesson.id)}
                          className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3
                    title={lesson.title}
                    className="mt-3 line-clamp-2 font-heading text-lg font-extrabold text-slate-900"
                  >
                    {lesson.title}
                  </h3>
                  <p
                    title={lesson.description}
                    className="mt-1 line-clamp-2 text-xs font-medium leading-relaxed text-slate-600"
                  >
                    {lesson.description}
                  </p>

                  {lesson.topicLabel && (
                    <span className="mt-2 inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      <Tag className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{lesson.topicLabel}</span>
                    </span>
                  )}

                  {lesson.sourceLabel && (
                    <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                      <span className="truncate">Nguồn: {lesson.sourceLabel}</span>
                      {lesson.sourceUrl && (
                        <a
                          href={lesson.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center text-[#0284C7] hover:underline"
                          aria-label={`Mở nguồn gốc của ${lesson.title}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-1">
                  <div
                    className={`flex items-center justify-between text-[11px] font-extrabold ${
                      inProgress ? 'text-[#0284C7]' : 'text-slate-400'
                    }`}
                  >
                    <span>{inProgress ? 'Đang học dở' : 'Chưa bắt đầu'}</span>
                    <span>
                      {doneCount}/{totalCount} câu ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        inProgress
                          ? 'bg-gradient-to-r from-[#58CC02] to-[#1CB0F6]'
                          : 'bg-slate-200'
                      }`}
                      style={{ width: inProgress ? `${Math.max(pct, 6)}%` : '0%' }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-3 border-t-2 border-slate-100 pt-3.5">
                  <div className="flex items-center gap-3 text-xs font-extrabold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Headphones className="h-3.5 w-3.5 text-[#0284C7]" />
                      {lesson.sentences.length} câu
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#FF9600]" />
                      {(() => {
                        const lastEnd = lesson.sentences.reduce(
                          (max, s) => (typeof s.endSec === 'number' && s.endSec > max ? s.endSec : max),
                          0,
                        );
                        return lastEnd > 0 ? formatSec(lastEnd) : `~${lesson.estimatedMinutes} phút`;
                      })()}
                    </span>
                  </div>
                  <Link
                    to={`/pronunciation/dictation?lesson=${encodeURIComponent(lesson.id)}`}
                    className={`${inProgress ? 'duo-btn-green' : 'duo-btn-blue'} inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{inProgress ? 'Nghe tiếp' : 'Luyện nghe'}</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add Custom YouTube Lesson Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Tự thêm bài nghe YouTube"
        >
          <form
            onSubmit={(e) => void handleAddYouTubeLesson(e)}
            className="duo-scene-pop flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-100 bg-gradient-to-r from-violet-50 to-sky-50 px-6 py-4">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Nhập video YouTube bằng AI
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Chỉ cần dán link — AI tự lấy phụ đề, chia câu hợp lý &amp; chấm trình độ CEFR.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                disabled={importingYt}
                onClick={() => {
                  setModalOpen(false);
                  setYtNotice(null);
                }}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="sidebar-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1 block text-xs font-extrabold text-slate-700">
                  Link video YouTube
                </label>
                <input
                  type="text"
                  required
                  value={ytUrl}
                  onChange={(e) => {
                    setYtUrl(e.target.value);
                    setYtNotice(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-[#8B5CF6] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-extrabold text-slate-700">
                  Tên bài luyện <span className="font-medium text-slate-400">(không bắt buộc — AI tự lấy từ video)</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Để trống để tự động lấy tiêu đề video"
                  className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-[#8B5CF6] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-extrabold text-slate-700">
                  Chủ đề bài học
                </label>
                <TactileSelect
                  ariaLabel="Chủ đề bài học"
                  value={ytTopic}
                  onChange={setYtTopic}
                  options={topicOptions.map((name) => ({ value: name, label: name }))}
                />
              </div>

              {ytNotice && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold leading-relaxed text-amber-900">
                  {ytNotice}
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={() => setShowManualTranscript((prev) => !prev)}
                  className="cursor-pointer text-xs font-extrabold text-[#0284C7] hover:underline"
                >
                  {showManualTranscript
                    ? '▾ Ẩn ô dán phụ đề SRT / VTT thủ công'
                    : '▸ Hoặc tự dán phụ đề SRT / VTT / transcript (nếu video không có caption)'}
                </button>

                {showManualTranscript && (
                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="block text-xs font-extrabold text-slate-700">
                        Transcript / Phụ đề SRT, VTT hoặc câu thường
                      </label>
                      {parsedPreviewCount > 0 && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                          Nhận diện {parsedPreviewCount} câu
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={5}
                      value={linesText}
                      onChange={(e) => setLinesText(e.target.value)}
                      placeholder={'Hỗ trợ 3 kiểu:\n1) SRT/VTT: 00:00:05,000 --> 00:00:08,200\n   I want to see the ocean.\n2) Mốc thời gian: [0:12] Hello there! | Xin chào!\n3) Câu thường: Everything will be fine.'}
                      className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-xs font-medium outline-none focus:border-[#1CB0F6] focus:bg-white sm:text-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t-2 border-slate-100 px-6 py-4">
              <button
                type="button"
                disabled={importingYt}
                onClick={() => {
                  setModalOpen(false);
                  setYtNotice(null);
                }}
                className="duo-btn-ghost cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-extrabold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={importingYt}
                className="duo-btn-green inline-flex cursor-pointer items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold disabled:opacity-60"
              >
                {importingYt ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang lấy phụ đề &amp; phân tích...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {linesText.trim() ? 'AI chia câu & chấm CEFR' : 'Tự lấy phụ đề & chấm CEFR'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI Dictation Generator Modal */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo bài nghe bằng AI"
        >
          <form
            onSubmit={(e) => void handleGenerateAiLesson(e)}
            className="duo-scene-pop flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b-2 border-slate-100 bg-gradient-to-r from-emerald-50 to-sky-50 px-6 py-4">
              <div>
                <h2 className="flex items-center gap-2 font-heading text-lg font-extrabold text-slate-900">
                  <Sparkles className="h-5 w-5 text-emerald-600" />
                  <span>Tạo bài nghe chép bằng AI</span>
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Tự biên soạn từng câu kèm nghĩa tiếng Việt &amp; mẹo nối âm.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                disabled={generatingAi}
                onClick={() => setAiModalOpen(false)}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="sidebar-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  Chủ đề bài nghe
                </label>
                <input
                  type="text"
                  required
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="VD: Đặt phòng khách sạn, Trò chuyện với bạn mới..."
                  className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-[#10B981] focus:bg-white"
                />
                <div className="sidebar-scroll mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {topicOptions.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setAiTopic(chip)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                        aiTopic === chip
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-slate-700">
                    Cấp độ CEFR
                  </label>
                  <TactileSelect
                    ariaLabel="Cấp độ CEFR"
                    value={aiLevel}
                    onChange={(val) => setAiLevel(val as CefrLevel)}
                    options={[
                      { value: 'A1', label: 'A1' },
                      { value: 'A2', label: 'A2' },
                      { value: 'B1', label: 'B1' },
                      { value: 'B2', label: 'B2' },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-extrabold text-slate-700">
                    Số câu
                  </label>
                  <TactileSelect
                    ariaLabel="Số câu"
                    value={aiCount}
                    onChange={setAiCount}
                    options={[
                      { value: 3, label: '3 câu' },
                      { value: 4, label: '4 câu' },
                      { value: 5, label: '5 câu' },
                      { value: 6, label: '6 câu' },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t-2 border-slate-100 px-6 py-4">
              <button
                type="button"
                disabled={generatingAi}
                onClick={() => setAiModalOpen(false)}
                className="duo-btn-ghost cursor-pointer rounded-2xl px-4 py-2.5 text-sm font-extrabold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={generatingAi}
                className="duo-btn-green inline-flex cursor-pointer items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold disabled:opacity-60"
              >
                {generatingAi ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>AI đang soạn...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Tạo &amp; Luyện ngay</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* YouTube Video Finder Modal (YouTube Data API v3) */}
      {searchModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Tìm video tiếng Anh trên YouTube"
        >
          <div className="duo-scene-pop flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-100 bg-gradient-to-r from-sky-50 to-violet-50 px-6 py-4">
              <div>
                <h2 className="flex items-center gap-2 font-heading text-lg font-extrabold text-slate-900">
                  <Search className="h-5 w-5 text-[#0284C7]" />
                  <span>Tìm video tiếng Anh có phụ đề</span>
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Tự lọc video có phụ đề tiếng Anh &amp; cho phép nhúng — bấm 1 chạm để AI chia câu.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setSearchModalOpen(false)}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSearchYouTube(e)}
              className="space-y-3 border-b-2 border-slate-100 px-6 py-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={ytSearchQuery}
                  onChange={(e) => setYtSearchQuery(e.target.value)}
                  placeholder="VD: ordering coffee, TED-Ed, BBC Learning English..."
                  className="flex-1 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={ytSearching}
                  className="duo-btn-blue inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-5 py-2.5 text-sm font-extrabold disabled:opacity-60"
                >
                  {ytSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  <span>Tìm kiếm</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="sidebar-scroll flex max-h-24 flex-1 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {projectTopics.length > 0
                    ? projectTopics.map((topic) => {
                        const engQuery = slugToEnglishQuery(topic.slug);
                        const active = ytSearchTopic === topic.name;
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => {
                              setYtSearchTopic(topic.name);
                              setYtSearchQuery(engQuery);
                            }}
                            className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                              active
                                ? 'border-sky-300 bg-sky-50 text-[#0284C7]'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-sky-200'
                            }`}
                          >
                            {topic.name}
                          </button>
                        );
                      })
                    : YOUTUBE_SEARCH_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setYtSearchQuery(chip)}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                            ytSearchQuery === chip
                              ? 'border-sky-300 bg-sky-50 text-[#0284C7]'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-sky-200'
                          }`}
                        >
                          {chip}
                        </button>
                      ))}
                </div>

                <div className="flex items-center gap-2">
                  <TactileSelect
                    size="sm"
                    ariaLabel="Trình độ tìm kiếm"
                    value={ytSearchLevel}
                    onChange={setYtSearchLevel}
                    options={[
                      { value: 'A1', label: 'A1' },
                      { value: 'A2', label: 'A2' },
                      { value: 'B1', label: 'B1' },
                      { value: 'B2', label: 'B2' },
                      { value: 'C1', label: 'C1' },
                    ]}
                    className="min-w-[78px]"
                  />
                  <TactileSelect
                    size="sm"
                    align="right"
                    ariaLabel="Độ dài video"
                    value={ytSearchDuration}
                    onChange={setYtSearchDuration}
                    options={[
                      { value: 'short', label: 'Ngắn (<4 phút)' },
                      { value: 'medium', label: 'Vừa (4–20 phút)' },
                    ]}
                    className="min-w-[140px]"
                  />
                </div>
              </div>
            </form>

            <div className="sidebar-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-4">
              {ytSearchNotice && (
                <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs font-bold leading-relaxed text-amber-900">
                  <p>{ytSearchNotice}</p>
                  {ytDirectSearchUrl && (
                    <a
                      href={ytDirectSearchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#0284C7] shadow-xs hover:bg-sky-50"
                    >
                      <span>Mở tìm kiếm YouTube đã lọc phụ đề</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}

              {ytSearching ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm font-bold text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin text-[#0284C7]" />
                  <span>Đang tìm video có phụ đề tiếng Anh...</span>
                </div>
              ) : (
                ytResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {ytResults.map((video) => {
                      const isImporting = importingVideoId === video.videoId;
                      return (
                        <div
                          key={video.videoId}
                          className="flex flex-col overflow-hidden rounded-2xl border-2 border-slate-200 bg-white transition hover:border-[#84D8FF]"
                        >
                          {video.thumbnailUrl && (
                            <img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              className="aspect-video w-full object-cover"
                            />
                          )}
                          <div className="flex flex-1 flex-col justify-between p-3">
                            <div>
                              <h3 className="line-clamp-2 text-xs font-extrabold text-slate-900">
                                {video.title}
                              </h3>
                              <p className="mt-1 truncate text-[11px] font-semibold text-slate-500">
                                {video.channelTitle}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(importingVideoId)}
                              onClick={() => void handleImportFoundVideo(video)}
                              className="duo-btn-green mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold disabled:opacity-60"
                            >
                              {isImporting ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>Đang tạo bài...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles className="h-3.5 w-3.5" />
                                  <span>Luyện video này</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
