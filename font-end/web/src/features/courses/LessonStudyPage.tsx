import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { learningApi } from '@/services/api/learning.api';
import { AudioPlayerControls } from '@/components/common/AudioPlayerControls';
import {
  DuoCheckCircleIcon,
  DuoLockIcon,
  DuoPlayIcon,
} from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';
import { CefrLevelBadge, PartOfSpeechBadge } from '@/components/common/VocabBadges';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { ErrorRetryBox, Skeleton, useToast } from '@/components/common/CommonUi';
import { ApiError } from '@/services/api/httpClient';
import { historyAdapter } from '@/services/adapters/history.adapter';
import { notificationsAdapter } from '@/services/adapters/notifications.adapter';
import { playSfx } from '@/services/audio/soundEffects';

function HighlightedSentence({ sentence, word }: { sentence: string; word: string }) {
  if (!word.trim()) return <>{sentence}</>;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = sentence.split(regex);
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === word.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded-md bg-amber-200/80 px-1.5 py-0.5 font-extrabold text-amber-950"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  );
}

export function LessonStudyPage() {
  const { lessonId: rawLessonId } = useParams();
  const lessonId = Number(rawLessonId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [openedIds, setOpenedIds] = useState<number[]>([]);
  const completedRecordedRef = useRef(false);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
    setOpenedIds([]);
    completedRecordedRef.current = false;
  }, [lessonId]);

  const detailQuery = useQuery({
    queryKey: ['lessons', 'detail', lessonId],
    queryFn: () => vocabularyApi.getLessonDetail(lessonId),
    enabled: Number.isFinite(lessonId) && lessonId > 0,
  });

  const progressListQuery = useQuery({
    queryKey: ['learning', 'lessons', '', null],
    queryFn: () => learningApi.listLessons(),
    enabled: Number.isFinite(lessonId) && lessonId > 0,
  });

  const serverLessonProgress = useMemo(
    () => progressListQuery.data?.find((item) => item.lessonId === lessonId) ?? null,
    [lessonId, progressListQuery.data],
  );

  useEffect(() => {
    if (serverLessonProgress?.acquisitionCompleted) {
      completedRecordedRef.current = true;
    }
  }, [serverLessonProgress?.acquisitionCompleted]);

  useEffect(() => {
    if (detailQuery.data?.openedVocabularyIds) {
      setOpenedIds(detailQuery.data.openedVocabularyIds);
    }
  }, [detailQuery.data]);

  const openCardMutation = useMutation({
    mutationFn: (vocabularyId: number) => learningApi.openCard(lessonId, vocabularyId),
    onSuccess: (updatedLesson, vocabularyId) => {
      setOpenedIds((prev) => (prev.includes(vocabularyId) ? prev : [...prev, vocabularyId]));
      void queryClient.invalidateQueries({ queryKey: ['learning', 'lessons'] });
      if (
        updatedLesson.acquisitionCompleted &&
        !completedRecordedRef.current &&
        !serverLessonProgress?.acquisitionCompleted
      ) {
        completedRecordedRef.current = true;
        playSfx('xp');
        showToast('Bạn đã mở đủ 100% thẻ từ! Sẵn sàng làm bài thực hành nhé.', 'success');
        historyAdapter.record({
          type: 'study',
          title: `Bước 1: ${detailQuery.data?.title ?? `Bài #${lessonId}`}`,
          correct: updatedLesson.openedCount,
          total: updatedLesson.wordCount,
          accuracy: 100,
          xp: 15,
          duration: '01:00',
          words: (detailQuery.data?.vocabularies ?? []).map((v) => ({
            vocabularyId: v.id,
            word: v.word,
            phonetic: v.phonetic,
            meaning: v.vietnameseMeaning,
            ok: true,
          })),
        });
        notificationsAdapter.push({
          title: 'Hoàn tất Học thẻ',
          body: `Bạn đã mở đủ 100% thẻ của bài "${detailQuery.data?.title ?? `#${lessonId}`}". Sẵn sàng Thực hành!`,
          icon: 'book',
          tone: 'blue',
          targetRoute: `/courses/${lessonId}/practice`,
        });
      }
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Không thể ghi nhận trạng thái mở thẻ lúc này.';
      showToast(msg, 'error');
    },
  });

  const vocabularies = detailQuery.data?.vocabularies ?? [];
  const currentVocab = vocabularies[currentIndex];
  const wordCount = detailQuery.data?.wordCount ?? vocabularies.length;
  const openedCount = Math.min(
    wordCount,
    Math.max(openedIds.length, serverLessonProgress?.openedCount ?? 0),
  );
  const acquisitionCompleted =
    Boolean(serverLessonProgress?.acquisitionCompleted) ||
    (wordCount > 0 && openedCount >= wordCount);
  const remainingCards = Math.max(0, wordCount - openedCount);

  function handleFlipCard() {
    if (!currentVocab) return;
    playSfx('flip');
    const nextFlipped = !isFlipped;
    setIsFlipped(nextFlipped);
    if (nextFlipped && !openedIds.includes(currentVocab.id)) {
      openCardMutation.mutate(currentVocab.id);
    }
  }

  function handleSelectIndex(nextIndex: number) {
    if (nextIndex < 0 || nextIndex >= vocabularies.length) return;
    setCurrentIndex(nextIndex);
    setIsFlipped(false);
  }

  useKeyboardShortcuts({
    onSpace: handleFlipCard,
    enabled: Boolean(currentVocab),
  });

  if (detailQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <Skeleton className="h-10 w-72 rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-3xl" />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6">
        <ErrorRetryBox
          message="Không thể tải nội dung thẻ từ vựng cho bài học này."
          onRetry={() => void detailQuery.refetch()}
        />
      </div>
    );
  }

  const progressPercent = wordCount > 0 ? Math.round((openedCount / wordCount) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      {/* Top Duolingo Lesson Progress Bar */}
      <div className="flex items-center gap-4">
        <Link
          to="/courses"
          className="duo-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Lộ trình</span>
        </Link>

        <div className="flex-1">
          <div className="h-4 overflow-hidden rounded-full bg-[#E5E5E5]">
            <div
              className={`duo-progress-bar h-full rounded-full transition-all duration-300 ${
                acquisitionCompleted ? 'bg-[#58CC02]' : 'bg-[#FF9600]'
              }`}
              style={{ width: `${Math.max(progressPercent, 4)}%` }}
            />
          </div>
        </div>

        <div className="inline-flex shrink-0 items-center gap-2 rounded-2xl border-2 border-amber-200 bg-amber-50 px-3.5 py-1.5">
          <span className="text-xs font-extrabold uppercase text-amber-700">Đã mở</span>
          <strong
            data-testid="study-progress"
            className="font-heading text-base font-extrabold text-[#D97706]"
          >
            {openedCount} / {wordCount}
          </strong>
        </div>
      </div>

      {/* Friendly Title + Companion Mimi */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-slate-200 bg-white px-6 py-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF9600]">
            Học thẻ từ vựng · Thẻ {currentIndex + 1} / {vocabularies.length}
          </p>
          <h1 className="mt-0.5 truncate font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {detailQuery.data.title.replace(/^lesson\s+(\d+)\s*[:–—-]?\s*/i, (_, n: string) => `Bài ${n}: `).replace(/:\s*$/, '')}
          </h1>
        </div>
        <div className="duo-hero-float shrink-0">
          <MimiMascot
            mood={acquisitionCompleted ? 'cheer' : isFlipped ? 'read' : 'flashcard'}
            size={68}
            alt="Mèo Mimi cùng bạn học thẻ từ"
          />
        </div>
      </div>

      {/* Main Tactile Duolingo Flashcard */}
      {currentVocab && (
        <section
          key={currentVocab.id}
          className="duo-scene-pop rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:p-9"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CefrLevelBadge level={currentVocab.cefrLevel} variant="icon" size="md" />
              <PartOfSpeechBadge pos={currentVocab.partOfSpeech} variant="icon" size="md" />
              {currentVocab.otherForms && currentVocab.otherForms.length > 0 && (
                <span className="rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700">
                  +{currentVocab.otherForms.length} loại từ khác
                </span>
              )}
            </div>

            {openedIds.includes(currentVocab.id) ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-extrabold text-emerald-700">
                <DuoCheckCircleIcon size={18} />
                <span>Đã học thẻ này</span>
              </span>
            ) : (
              <span className="text-sm font-bold text-slate-400">
                Nhấn Lật thẻ hoặc phím Space
              </span>
            )}
          </div>

          <div className="my-8 text-center sm:my-10">
            <h2 className="font-heading text-5xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
              {currentVocab.word}
            </h2>
            <p className="mt-3 font-mono text-lg font-medium text-slate-500 sm:text-xl">
              {currentVocab.phonetic}
            </p>

            {/* 2-Speed Audio Controls */}
            <AudioPlayerControls
              word={currentVocab.word}
              audioUrl={currentVocab.audioUrl}
              align="center"
              className="mt-6"
            />
          </div>

          {/* Card Back / Meaning */}
          {isFlipped ? (
            <div className="duo-scene-pop rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-6 text-left">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                Nghĩa tiếng Việt
              </p>
              <p className="mt-1.5 font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {currentVocab.vietnameseMeaning}
              </p>

              <div className="mt-5 border-t-2 border-amber-200/70 pt-4">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Ví dụ trong câu
                </p>
                <p className="mt-1.5 text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">
                  <HighlightedSentence sentence={currentVocab.exampleEn} word={currentVocab.word} />
                </p>
                <p className="mt-1 text-sm font-medium text-slate-600 sm:text-base">
                  {currentVocab.exampleVi}
                </p>
              </div>

              {currentVocab.otherForms && currentVocab.otherForms.length > 0 && (
                <div
                  data-testid="other-forms-section"
                  className="mt-5 border-t-2 border-amber-200/70 pt-4"
                >
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                    Loại từ khác
                  </p>
                  <div className="mt-2.5 space-y-2.5">
                    {currentVocab.otherForms.map((form) => (
                      <div
                        key={form.id}
                        className="rounded-xl border border-amber-200/90 bg-white/85 px-4 py-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <PartOfSpeechBadge pos={form.partOfSpeech} variant="mini" size="sm" />
                          <span className="font-heading text-base font-extrabold text-slate-900">
                            {form.vietnameseMeaning}
                          </span>
                          {form.phonetic && form.phonetic !== currentVocab.phonetic && (
                            <span className="font-mono text-xs text-slate-500">
                              {form.phonetic}
                            </span>
                          )}
                        </div>
                        {form.exampleEn && (
                          <p className="mt-1.5 text-sm font-semibold text-slate-800">
                            <HighlightedSentence sentence={form.exampleEn} word={currentVocab.word} />
                          </p>
                        )}
                        {form.exampleVi && (
                          <p className="mt-0.5 text-xs font-medium text-slate-600">
                            {form.exampleVi}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-7 text-center text-base font-medium text-slate-500">
              Lật thẻ để xem nghĩa tiếng Việt và câu ví dụ song ngữ.
            </div>
          )}

          {/* Flip & Prev/Next Controls */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleSelectIndex(currentIndex - 1)}
              disabled={currentIndex === 0}
              className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
              <span>Thẻ trước</span>
            </button>

            <button
              type="button"
              data-no-click-sfx
              onClick={handleFlipCard}
              className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base font-extrabold"
            >
              <RotateCcw className="h-5 w-5" />
              <span>{isFlipped ? 'Úp thẻ lại' : 'Lật thẻ / Xem nghĩa'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectIndex(currentIndex + 1)}
              disabled={currentIndex >= vocabularies.length - 1}
              className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Thẻ tiếp theo</span>
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
          </div>
        </section>
      )}

      {/* Ready for Practice Footer */}
      <section className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-slate-200 border-b-4 bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
            {acquisitionCompleted ? 'Sẵn sàng thực hành rồi!' : 'Mở hết thẻ để vào Thực hành'}
          </h3>
          <p className="mt-1 text-sm font-medium text-slate-600">
            {acquisitionCompleted
              ? 'Bạn đã xem đủ toàn bộ thẻ từ. Làm bài thực hành để mở khóa bài tiếp theo nhé!'
              : `Còn ${remainingCards} thẻ nữa. Mở hết các thẻ để bắt đầu bài thực hành.`}
          </p>
        </div>

        <button
          type="button"
          disabled={!acquisitionCompleted}
          onClick={() => navigate(`/courses/${lessonId}/practice`)}
          className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-extrabold ${
            acquisitionCompleted
              ? 'duo-btn-green'
              : 'cursor-not-allowed border-2 border-slate-200 bg-slate-100 text-slate-400'
          }`}
        >
          {acquisitionCompleted ? <DuoPlayIcon size={20} /> : <DuoLockIcon size={18} />}
          <span>Chuyển sang Thực hành</span>
        </button>
      </section>
    </div>
  );
}
