import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, X } from 'lucide-react';
import { adminApi } from '@/services/api/admin.api';
import { vocabularyApi } from '@/services/api/vocabulary.api';
import { ApiError } from '@/services/api/httpClient';
import {
  ConfirmModal,
  EmptyState,
  ErrorRetryBox,
  Skeleton,
  useToast,
} from '@/components/common/CommonUi';
import { CefrLevelBadge, PartOfSpeechBadge } from '@/components/common/VocabBadges';
import type { AdminLessonPayload, AdminLessonRow, CefrLevel } from '@/types/models';

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];

export function AdminLessonsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<CefrLevel | ''>('');
  const [topicId, setTopicId] = useState<number | null>(null);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<AdminLessonRow | null>(null);
  const [form, setForm] = useState<AdminLessonPayload>({
    topicId: 1,
    cefrLevel: 'A1',
    title: '',
    orderIndex: undefined,
  });

  const [deletingLesson, setDeletingLesson] = useState<AdminLessonRow | null>(null);
  const [managingLesson, setManagingLesson] = useState<AdminLessonRow | null>(null);
  const [vocabSearch, setVocabSearch] = useState('');

  const topicsQuery = useQuery({
    queryKey: ['topics'],
    queryFn: () => vocabularyApi.listTopics(),
  });

  const lessonsQuery = useQuery({
    queryKey: ['admin', 'lessons', search, level, topicId, page],
    queryFn: () =>
      adminApi.listLessons({
        q: search,
        level,
        topicId,
        page,
        limit: 15,
      }),
  });

  const lessonDetailQuery = useQuery({
    queryKey: ['lessons', 'detail', managingLesson?.id],
    queryFn: () => vocabularyApi.getLessonDetail(managingLesson!.id),
    enabled: Boolean(managingLesson),
  });

  const candidateVocabQuery = useQuery({
    queryKey: ['admin', 'vocab-picker', vocabSearch, managingLesson?.cefrLevel, managingLesson?.topicId],
    queryFn: () =>
      adminApi.listVocabularies({
        q: vocabSearch,
        level: vocabSearch.trim() ? '' : managingLesson?.cefrLevel,
        topicId: vocabSearch.trim() ? null : managingLesson?.topicId,
        page: 1,
        limit: 12,
      }),
    enabled: Boolean(managingLesson),
  });

  const saveLessonMutation = useMutation({
    mutationFn: async () => {
      const payload: AdminLessonPayload = {
        topicId: form.topicId,
        cefrLevel: form.cefrLevel,
        title: form.title.trim(),
        ...(form.orderIndex ? { orderIndex: form.orderIndex } : {}),
      };
      if (editingLesson) {
        return adminApi.updateLesson(editingLesson.id, payload);
      }
      return adminApi.createLesson(payload);
    },
    onSuccess: () => {
      showToast(editingLesson ? 'Đã cập nhật bài học' : 'Đã tạo bài học mới', 'success');
      setModalOpen(false);
      setEditingLesson(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Không thể lưu bài học.', 'error');
    },
  });

  const deleteLessonMutation = useMutation({
    mutationFn: (id: number) => adminApi.deleteLesson(id),
    onSuccess: () => {
      showToast(`Đã xóa bài "${deletingLesson?.title ?? ''}"`, 'success');
      setDeletingLesson(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Không thể xóa bài học.', 'error');
    },
  });

  const addVocabMutation = useMutation({
    mutationFn: ({ lessonId, vocabularyId }: { lessonId: number; vocabularyId: number }) =>
      adminApi.addVocabularyToLesson(lessonId, vocabularyId),
    onSuccess: () => {
      showToast('Đã thêm từ vào bài học', 'success');
      void queryClient.invalidateQueries({ queryKey: ['lessons', 'detail', managingLesson?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Không thể thêm từ vào bài học.', 'error');
    },
  });

  const removeVocabMutation = useMutation({
    mutationFn: ({ lessonId, vocabularyId }: { lessonId: number; vocabularyId: number }) =>
      adminApi.removeVocabularyFromLesson(lessonId, vocabularyId),
    onSuccess: () => {
      showToast('Đã gỡ từ khỏi bài học', 'success');
      void queryClient.invalidateQueries({ queryKey: ['lessons', 'detail', managingLesson?.id] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Không thể gỡ từ khỏi bài học.', 'error');
    },
  });

  function openCreateModal() {
    setEditingLesson(null);
    setForm({
      topicId: topicsQuery.data?.[0]?.id ?? 1,
      cefrLevel: 'A1',
      title: '',
      orderIndex: undefined,
    });
    setModalOpen(true);
  }

  function openEditModal(lesson: AdminLessonRow) {
    setEditingLesson(lesson);
    setForm({
      topicId: lesson.topicId,
      cefrLevel: lesson.cefrLevel,
      title: lesson.title,
      orderIndex: lesson.orderIndex,
    });
    setModalOpen(true);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    saveLessonMutation.mutate();
  }

  const topics = topicsQuery.data ?? [];
  const items = lessonsQuery.data?.items ?? [];
  const total = lessonsQuery.data?.total ?? 0;
  const totalPages = lessonsQuery.data?.totalPages ?? 1;
  const currentLessonVocabs = lessonDetailQuery.data?.vocabularies ?? [];
  const currentLessonVocabIds = new Set(currentLessonVocabs.map((v) => v.id));

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          {embedded ? (
            <h2 className="flex items-center gap-2 font-heading text-lg font-extrabold text-slate-900">
              <img
                src="/icons/admin-actions/icons/lessons.svg"
                alt=""
                aria-hidden="true"
                className="h-6 w-6 shrink-0 select-none"
                draggable={false}
              />
              <span>Danh sách Bài học ({total} bài)</span>
            </h2>
          ) : (
            <h1 className="flex items-center gap-2 font-heading text-2xl font-extrabold text-slate-900">
              <img
                src="/icons/admin-actions/icons/lessons.svg"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 shrink-0 select-none"
                draggable={false}
              />
              <span>Quản lý Bài học</span>
            </h1>
          )}
          <p className="mt-1 text-xs font-medium text-slate-500">
            Tạo mới, đổi tên, sắp xếp thứ tự và thêm/gỡ từ bên trong từng bài học ({total} bài).
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="duo-btn-orange inline-flex cursor-pointer items-center gap-2 self-start rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo bài học mới</span>
        </button>
      </header>

      {/* Filter Bar */}
      <section className="grid grid-cols-1 gap-3 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4 md:grid-cols-12">
        <div className="flex items-center gap-2 rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2 focus-within:border-[#1CB0F6] focus-within:bg-white md:col-span-5">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên bài học hoặc chủ đề..."
            aria-label="Tìm kiếm bài học"
            className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>

        <select
          value={level}
          onChange={(e) => {
            setLevel(e.target.value as CefrLevel | '');
            setPage(1);
          }}
          aria-label="Lọc bài học theo cấp độ"
          className="rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:border-[#1CB0F6] focus:bg-white md:col-span-2"
        >
          <option value="">Tất cả cấp độ</option>
          {CEFR_LEVELS.map((lv) => (
            <option key={lv} value={lv}>
              {lv}
            </option>
          ))}
        </select>

        <select
          value={topicId ?? ''}
          onChange={(e) => {
            setTopicId(e.target.value ? Number(e.target.value) : null);
            setPage(1);
          }}
          aria-label="Lọc bài học theo chủ đề"
          className="rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:border-[#1CB0F6] focus:bg-white md:col-span-5"
        >
          <option value="">Tất cả chủ đề</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </section>

      {/* Lessons Table */}
      {lessonsQuery.isError ? (
        <ErrorRetryBox
          message="Không thể tải danh sách bài học."
          onRetry={() => void lessonsQuery.refetch()}
        />
      ) : lessonsQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không có bài học phù hợp"
          description="Thử đổi bộ lọc hoặc tạo bài học mới."
        />
      ) : (
        <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-slate-200 bg-slate-100 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                <tr>
                  <th className="px-5 py-3.5">Bài học</th>
                  <th className="px-5 py-3.5">Cấp độ</th>
                  <th className="px-5 py-3.5">Chủ đề</th>
                  <th className="px-5 py-3.5">Số từ</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((lesson) => (
                  <tr key={lesson.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-heading font-extrabold text-slate-900">{lesson.title}</p>
                      <p className="text-xs text-slate-400">
                        ID #{lesson.id} · Thứ tự #{lesson.orderIndex}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <CefrLevelBadge level={lesson.cefrLevel} variant="mini" size="sm" />
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                      {lesson.topicName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-700">
                        {lesson.wordCount} từ
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setManagingLesson(lesson);
                            setVocabSearch('');
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-100/75 px-3 py-1.5 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-200/80"
                        >
                          <img
                            src="/icons/admin-actions/icons/words.svg"
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 select-none"
                            draggable={false}
                          />
                          <span>Từ trong bài</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(lesson)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-100/75 px-3 py-1.5 text-xs font-extrabold text-sky-900 transition hover:bg-sky-200/80"
                        >
                          <img
                            src="/icons/admin-actions/icons/edit.svg"
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 select-none"
                            draggable={false}
                          />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingLesson(lesson)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-100/75 px-3 py-1.5 text-xs font-extrabold text-rose-900 transition hover:bg-rose-200/80"
                        >
                          <img
                            src="/icons/admin-actions/icons/delete.svg"
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 select-none"
                            draggable={false}
                          />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold text-slate-600">
            <span>
              Trang {page} / {totalPages} ({total} bài học)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                Trang sau
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Create / Edit Lesson Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-200 bg-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/admin-actions/icons/lessons.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 select-none"
                  draggable={false}
                />
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  {editingLesson ? `Chỉnh sửa bài #${editingLesson.id}` : 'Tạo bài học mới'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setModalOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-b-[3px] border-[#D96500] bg-[#FF8C24] text-white shadow-xs transition hover:brightness-105 active:translate-y-px active:border-b-0"
              >
                <X className="h-5 w-5" strokeWidth={3.2} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-700">Tiêu đề bài học *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="vd: Lesson 1: Thời gian trong ngày (A1)"
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Cấp độ *</label>
                  <select
                    value={form.cefrLevel}
                    onChange={(e) => setForm((f) => ({ ...f, cefrLevel: e.target.value as CefrLevel }))}
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  >
                    {CEFR_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Thứ tự bài (tùy chọn)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.orderIndex ?? ''}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        orderIndex: e.target.value ? Number(e.target.value) : undefined,
                      }))
                    }
                    placeholder="Tự động tăng"
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">Chủ đề *</label>
                <select
                  value={form.topicId}
                  onChange={(e) => setForm((f) => ({ ...f, topicId: Number(e.target.value) }))}
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#1CB0F6] focus:bg-white"
                >
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2.5 border-t-2 border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="cursor-pointer rounded-2xl border border-slate-300 border-b-2 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saveLessonMutation.isPending}
                  className="duo-btn-orange cursor-pointer rounded-2xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-60"
                >
                  {saveLessonMutation.isPending ? 'Đang lưu...' : editingLesson ? 'Lưu thay đổi' : 'Tạo bài học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Words Inside Lesson Modal */}
      {managingLesson && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-200 bg-slate-100 px-6 py-4">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/admin-actions/icons/words.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 select-none"
                  draggable={false}
                />
                <div>
                  <h2 className="font-heading text-lg font-extrabold text-slate-900">
                    Từ vựng trong: {managingLesson.title}
                  </h2>
                  <p className="text-xs font-medium text-slate-600">
                    Hiện có {currentLessonVocabs.length} từ trong bài — thêm hoặc gỡ từ sẽ tự cập nhật số từ của bài học.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setManagingLesson(null)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-b-[3px] border-[#D96500] bg-[#FF8C24] text-white shadow-xs transition hover:brightness-105 active:translate-y-px active:border-b-0"
              >
                <X className="h-5 w-5" strokeWidth={3.2} />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-6 md:grid-cols-2">
              {/* Left: Current words in lesson */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Danh sách từ hiện tại ({currentLessonVocabs.length})
                </h3>
                {lessonDetailQuery.isLoading ? (
                  <Skeleton className="h-40 w-full rounded-2xl" />
                ) : currentLessonVocabs.length === 0 ? (
                  <p className="rounded-2xl border-2 border-dashed border-slate-200 p-4 text-xs font-medium text-slate-500">
                    Bài học chưa có từ nào. Chọn từ ở cột bên phải để thêm vào.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {currentLessonVocabs.map((v, idx) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#E5E5E5] bg-slate-50/70 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-extrabold text-slate-400">{idx + 1}.</span>
                            <strong className="text-sm font-extrabold text-slate-900">{v.word}</strong>
                            <PartOfSpeechBadge pos={v.partOfSpeech} variant="mini" size="sm" />
                          </div>
                          <p className="truncate text-xs font-medium text-slate-600">{v.vietnameseMeaning}</p>
                        </div>
                        <button
                          type="button"
                          disabled={removeVocabMutation.isPending}
                          onClick={() =>
                            removeVocabMutation.mutate({
                              lessonId: managingLesson.id,
                              vocabularyId: v.id,
                            })
                          }
                          className="shrink-0 cursor-pointer rounded-xl border border-rose-400 border-b-2 bg-white px-3 py-1 text-xs font-extrabold text-rose-800 hover:bg-rose-50"
                        >
                          Gỡ
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Search & Add word to lesson */}
              <div className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Tìm &amp; Thêm từ vào bài
                </h3>
                <div className="flex items-center gap-2 rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2 focus-within:border-[#1CB0F6] focus-within:bg-white">
                  <Search className="h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={vocabSearch}
                    onChange={(e) => setVocabSearch(e.target.value)}
                    placeholder="Gõ từ cần thêm (để trống = gợi ý cùng chủ đề)..."
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>

                <div className="space-y-2">
                  {(candidateVocabQuery.data?.items ?? []).map((cand) => {
                    const alreadyIn = currentLessonVocabIds.has(cand.id);
                    return (
                      <div
                        key={cand.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#E5E5E5] bg-white px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <strong className="text-sm font-extrabold text-slate-900">
                              {cand.word}
                            </strong>
                            <CefrLevelBadge level={cand.cefrLevel} variant="mini" size="sm" />
                            <PartOfSpeechBadge pos={cand.partOfSpeech} variant="mini" size="sm" />
                          </div>
                          <p className="truncate text-xs font-medium text-slate-600">
                            {cand.vietnameseMeaning}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn || addVocabMutation.isPending}
                          onClick={() =>
                            addVocabMutation.mutate({
                              lessonId: managingLesson.id,
                              vocabularyId: cand.id,
                            })
                          }
                          className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                            alreadyIn
                              ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500'
                              : 'duo-btn-orange cursor-pointer'
                          }`}
                        >
                          {alreadyIn ? 'Đã có' : '+ Thêm'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingLesson)}
        title={`Xóa bài học "${deletingLesson?.title ?? ''}"?`}
        description="Bài học và danh sách liên kết từ trong bài sẽ bị xóa (kho từ điển vẫn được giữ nguyên)."
        confirmLabel="Xác nhận xóa"
        danger
        loading={deleteLessonMutation.isPending}
        onCancel={() => setDeletingLesson(null)}
        onConfirm={() => {
          if (deletingLesson) deleteLessonMutation.mutate(deletingLesson.id);
        }}
      />
    </div>
  );
}
