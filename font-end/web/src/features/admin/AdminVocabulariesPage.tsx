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
import type { AdminVocabularyPayload, CefrLevel, VocabularyItem } from '@/types/models';

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];
const POS_OPTIONS = [
  'n.',
  'v.',
  'adj.',
  'adv.',
  'prep.',
  'conj.',
  'pron.',
  'det.',
  'modal v.',
  'number',
  'exclam.',
  'article.',
  'indefinite article.',
  'infinitive marker',
];

const EMPTY_FORM: AdminVocabularyPayload = {
  word: '',
  cefrLevel: 'A1',
  partOfSpeech: 'n.',
  phonetic: '',
  vietnameseMeaning: '',
  exampleEn: '',
  exampleVi: '',
  topicId: 1,
  audioUrl: '',
};

export function AdminVocabulariesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<CefrLevel | ''>('');
  const [topicId, setTopicId] = useState<number | null>(null);
  const [partOfSpeech, setPartOfSpeech] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VocabularyItem | null>(null);
  const [form, setForm] = useState<AdminVocabularyPayload>(EMPTY_FORM);
  const [deletingItem, setDeletingItem] = useState<VocabularyItem | null>(null);

  const topicsQuery = useQuery({
    queryKey: ['topics'],
    queryFn: () => vocabularyApi.listTopics(),
  });

  const vocabQuery = useQuery({
    queryKey: ['admin', 'vocabularies', search, level, topicId, partOfSpeech, page],
    queryFn: () =>
      adminApi.listVocabularies({
        q: search,
        level,
        topicId,
        partOfSpeech,
        page,
        limit: 15,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: AdminVocabularyPayload = {
        ...form,
        word: form.word.trim(),
        phonetic: form.phonetic.trim(),
        vietnameseMeaning: form.vietnameseMeaning.trim(),
        exampleEn: form.exampleEn.trim(),
        exampleVi: form.exampleVi.trim(),
        audioUrl: form.audioUrl?.trim() ? form.audioUrl.trim() : null,
      };
      if (editingItem) {
        return adminApi.updateVocabulary(editingItem.id, payload);
      }
      return adminApi.createVocabulary(payload);
    },
    onSuccess: () => {
      showToast(
        editingItem ? `Đã cập nhật từ "${form.word}"` : `Đã thêm từ mới "${form.word}"`,
        'success',
      );
      setModalOpen(false);
      setEditingItem(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'vocabularies'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiError ? err.message : 'Không thể lưu từ vựng. Vui lòng kiểm tra lại dữ liệu.',
        'error',
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.deleteVocabulary(id),
    onSuccess: () => {
      showToast(`Đã xóa từ "${deletingItem?.word ?? ''}"`, 'success');
      setDeletingItem(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'vocabularies'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'lessons'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Không thể xóa từ vựng.', 'error');
    },
  });

  function openCreateModal() {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM,
      topicId: topicsQuery.data?.[0]?.id ?? 1,
    });
    setModalOpen(true);
  }

  function openEditModal(item: VocabularyItem) {
    setEditingItem(item);
    setForm({
      word: item.word,
      cefrLevel: item.cefrLevel,
      partOfSpeech: item.partOfSpeech,
      phonetic: item.phonetic,
      vietnameseMeaning: item.vietnameseMeaning,
      exampleEn: item.exampleEn,
      exampleVi: item.exampleVi,
      topicId: item.topicId,
      audioUrl: item.audioUrl ?? '',
    });
    setModalOpen(true);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  const topics = topicsQuery.data ?? [];
  const items = vocabQuery.data?.items ?? [];
  const total = vocabQuery.data?.total ?? 0;
  const totalPages = vocabQuery.data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:flex-row sm:items-center">
        <div>
          {embedded ? (
            <h2 className="flex items-center gap-2 font-heading text-lg font-extrabold text-slate-900">
              <img
                src="/icons/admin-actions/icons/words.svg"
                alt=""
                aria-hidden="true"
                className="h-6 w-6 shrink-0 select-none"
                draggable={false}
              />
              <span>Kho Từ vựng ({total.toLocaleString('vi-VN')} từ)</span>
            </h2>
          ) : (
            <h1 className="flex items-center gap-2 font-heading text-2xl font-extrabold text-slate-900">
              <img
                src="/icons/admin-actions/icons/words.svg"
                alt=""
                aria-hidden="true"
                className="h-7 w-7 shrink-0 select-none"
                draggable={false}
              />
              <span>Quản lý Từ vựng</span>
            </h1>
          )}
          <p className="mt-1 text-xs font-medium text-slate-500">
            Tìm nhanh, thêm mới, chỉnh sửa hoặc xóa từ vựng ({total.toLocaleString('vi-VN')} từ đang hiển thị).
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="duo-btn-orange inline-flex cursor-pointer items-center gap-2 self-start rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Thêm từ vựng</span>
        </button>
      </header>

      {/* Filter Bar */}
      <section className="grid grid-cols-1 gap-3 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4 md:grid-cols-12">
        <div className="flex items-center gap-2 rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2 focus-within:border-[#1CB0F6] focus-within:bg-white md:col-span-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm từ tiếng Anh hoặc nghĩa Việt..."
            aria-label="Tìm kiếm từ vựng"
            className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>

        <select
          value={level}
          onChange={(e) => {
            setLevel(e.target.value as CefrLevel | '');
            setPage(1);
          }}
          aria-label="Lọc theo cấp độ"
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
          aria-label="Lọc theo chủ đề"
          className="rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:border-[#1CB0F6] focus:bg-white md:col-span-4"
        >
          <option value="">Tất cả chủ đề</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          value={partOfSpeech}
          onChange={(e) => {
            setPartOfSpeech(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo loại từ"
          className="rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:border-[#1CB0F6] focus:bg-white md:col-span-2"
        >
          <option value="">Tất cả loại từ</option>
          {POS_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </section>

      {/* Table */}
      {vocabQuery.isError ? (
        <ErrorRetryBox
          message="Không thể tải danh sách từ vựng."
          onRetry={() => void vocabQuery.refetch()}
        />
      ) : vocabQuery.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy từ vựng"
          description="Thử đổi bộ lọc hoặc bấm Thêm từ vựng để tạo mới."
        />
      ) : (
        <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-slate-200 bg-slate-100 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                <tr>
                  <th className="px-5 py-3.5">Từ vựng / Phiên âm</th>
                  <th className="px-5 py-3.5">Cấp độ &amp; Loại từ</th>
                  <th className="px-5 py-3.5">Nghĩa &amp; Ví dụ</th>
                  <th className="px-5 py-3.5">Chủ đề</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 align-top">
                      <p className="font-heading text-base font-extrabold text-slate-900">
                        {item.word}
                      </p>
                      <p className="font-mono text-xs text-slate-500">{item.phonetic}</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CefrLevelBadge level={item.cefrLevel} variant="mini" size="sm" />
                        <PartOfSpeechBadge pos={item.partOfSpeech} variant="mini" size="sm" />
                      </div>
                    </td>
                    <td className="max-w-md px-4 py-3 align-top">
                      <p className="font-bold text-slate-900">{item.vietnameseMeaning}</p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-600">{item.exampleEn}</p>
                    </td>
                    <td className="px-4 py-3 align-top text-xs font-semibold text-slate-700">
                      {item.topicName || `#${item.topicId}`}
                    </td>
                    <td className="px-4 py-3 align-top text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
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
                          onClick={() => setDeletingItem(item)}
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
              Trang {page} / {totalPages} ({total.toLocaleString('vi-VN')} từ)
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-200 bg-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/admin-actions/icons/words.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 select-none"
                  draggable={false}
                />
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  {editingItem ? `Chỉnh sửa từ: ${editingItem.word}` : 'Thêm từ vựng mới'}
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

            <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Từ tiếng Anh *</label>
                  <input
                    required
                    value={form.word}
                    onChange={(e) => setForm((f) => ({ ...f, word: e.target.value }))}
                    placeholder="vd: morning"
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>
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
                  <label className="block text-xs font-extrabold text-slate-700">Loại từ *</label>
                  <select
                    value={form.partOfSpeech}
                    onChange={(e) => setForm((f) => ({ ...f, partOfSpeech: e.target.value }))}
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  >
                    {POS_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Phiên âm *</label>
                  <input
                    required
                    value={form.phonetic}
                    onChange={(e) => setForm((f) => ({ ...f, phonetic: e.target.value }))}
                    placeholder="vd: /ˈmɔːrnɪŋ/"
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  />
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
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">Nghĩa tiếng Việt *</label>
                <input
                  required
                  value={form.vietnameseMeaning}
                  onChange={(e) => setForm((f) => ({ ...f, vietnameseMeaning: e.target.value }))}
                  placeholder="vd: buổi sáng"
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">Câu ví dụ tiếng Anh *</label>
                <textarea
                  required
                  rows={2}
                  value={form.exampleEn}
                  onChange={(e) => setForm((f) => ({ ...f, exampleEn: e.target.value }))}
                  placeholder="vd: I usually wake up early in the morning."
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">Dịch nghĩa câu ví dụ *</label>
                <textarea
                  required
                  rows={2}
                  value={form.exampleVi}
                  onChange={(e) => setForm((f) => ({ ...f, exampleVi: e.target.value }))}
                  placeholder="vd: Tôi thường thức dậy sớm vào buổi sáng."
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Link âm thanh phát âm (.mp3, tùy chọn)
                </label>
                <input
                  type="url"
                  value={form.audioUrl ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, audioUrl: e.target.value }))}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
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
                  disabled={saveMutation.isPending}
                  className="duo-btn-orange cursor-pointer rounded-2xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-60"
                >
                  {saveMutation.isPending ? 'Đang lưu...' : editingItem ? 'Lưu thay đổi' : 'Tạo từ vựng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deletingItem)}
        title={`Xóa từ "${deletingItem?.word ?? ''}"?`}
        description="Từ vựng sẽ bị xóa khỏi kho từ điển và tự động gỡ khỏi mọi bài học liên quan. Hành động này được ghi vào Nhật ký Kiểm toán."
        confirmLabel="Xác nhận xóa"
        danger
        loading={deleteMutation.isPending}
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) deleteMutation.mutate(deletingItem.id);
        }}
      />
    </div>
  );
}
