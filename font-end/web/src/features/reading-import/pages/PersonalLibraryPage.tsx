import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpenCheck,
  Bot,
  Check,
  Edit3,
  Loader2,
  Plus,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { readingImportApi } from '../api/readingImportApi';
import { LibraryFilterBar } from '../components/LibraryFilterBar';
import { ExportDropdown } from '../components/ExportDropdown';
import {
  VALID_POS_OPTIONS,
  type ExportFormat,
  type LibraryQueryFilters,
  type PersonalVocabularyRow,
  type ReadingImportSetSummary,
  type ReviewStatus,
} from '../types/readingImport.types';

const STATUS_BADGE: Record<ReviewStatus, { label: string; cls: string }> = {
  new: { label: 'Chưa học', cls: 'bg-slate-100 text-slate-700' },
  due: { label: 'Cần ôn', cls: 'bg-amber-100 text-amber-800' },
  learning: { label: 'Đang học', cls: 'bg-sky-100 text-sky-800' },
  mastered: { label: 'Đã thuộc', cls: 'bg-emerald-100 text-emerald-800' },
};

export function PersonalLibraryPage() {
  const [searchParams] = useSearchParams();
  const initialSetId = searchParams.get('importSetId')
    ? Number(searchParams.get('importSetId'))
    : undefined;

  const [filters, setFilters] = useState<LibraryQueryFilters>({
    importSetId: initialSetId,
    page: 1,
    limit: 20,
  });

  const [sets, setSets] = useState<ReadingImportSetSummary[]>([]);
  const [rows, setRows] = useState<PersonalVocabularyRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Full inline edit vocab state (with cascading metadata sync)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editWord, setEditWord] = useState('');
  const [editPos, setEditPos] = useState('n.');
  const [editPhonetic, setEditPhonetic] = useState('');
  const [editMeaning, setEditMeaning] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editContext, setEditContext] = useState('');
  const [syncingEdit, setSyncingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Manual Add Vocabulary modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addWord, setAddWord] = useState('');
  const [addPos, setAddPos] = useState('n.');
  const [addPhonetic, setAddPhonetic] = useState('');
  const [addMeaning, setAddMeaning] = useState('');
  const [addNote, setAddNote] = useState('');
  const [addContext, setAddContext] = useState('');
  const [addImportSetId, setAddImportSetId] = useState<string>('');
  const [lookingUpAdd, setLookingUpAdd] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Rename set state
  const [renamingSetId, setRenamingSetId] = useState<number | null>(null);
  const [renameTitle, setRenameTitle] = useState('');

  // Delete set confirm dialog state (Option A: default delete exclusive words)
  const [deletingSet, setDeletingSet] = useState<ReadingImportSetSummary | null>(null);
  const [deleteExclusiveWords, setDeleteExclusiveWords] = useState(true);
  const [submittingDeleteSet, setSubmittingDeleteSet] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [setList, vocabPage] = await Promise.all([
        readingImportApi.listImportSets(),
        readingImportApi.listPersonalVocabularies(filters),
      ]);
      setSets(setList);
      setRows(vocabPage.items);
      setTotal(vocabPage.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải thư viện từ vựng cá nhân.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function startEditVocab(row: PersonalVocabularyRow) {
    setEditingId(row.id);
    setEditWord(row.word);
    setEditPos(row.partOfSpeech);
    setEditPhonetic(row.phonetic ?? '');
    setEditMeaning(row.vietnameseMeaning);
    setEditNote(row.userNote ?? '');
    setEditContext(row.latestContextSentence ?? '');
  }

  async function handleSyncEditingRow() {
    if (!editWord.trim() || syncingEdit) return;
    setSyncingEdit(true);
    setError(null);
    try {
      const res = await readingImportApi.lookupVocabulary({
        word: editWord.trim(),
        partOfSpeech: editPos,
        contextSentence: editContext.trim() || null,
        userNote: editNote.trim() || null,
      });
      setEditWord(res.word);
      setEditPos(res.partOfSpeech);
      setEditPhonetic(res.phonetic);
      if (res.vietnameseMeaning) {
        setEditMeaning(res.vietnameseMeaning);
      }
      if (!editContext.trim() && res.contextSentence) {
        setEditContext(res.contextSentence);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đồng bộ thông tin từ vựng.');
    } finally {
      setSyncingEdit(false);
    }
  }

  async function saveEditVocab(row: PersonalVocabularyRow) {
    if (savingEdit) return;
    setSavingEdit(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        vietnameseMeaning: editMeaning.trim(),
        userNote: editNote.trim() ? editNote.trim() : null,
      };
      if (editWord.trim().toLowerCase() !== row.word.toLowerCase()) {
        payload.word = editWord.trim();
        payload.autoSyncMetadata = true;
      }
      if (editPos !== row.partOfSpeech) {
        payload.partOfSpeech = editPos;
        payload.autoSyncMetadata = true;
      }
      if (editPhonetic.trim() !== (row.phonetic ?? '').trim()) {
        payload.phonetic = editPhonetic.trim();
      }
      if (editContext.trim() !== (row.latestContextSentence ?? '').trim()) {
        payload.latestContextSentence = editContext.trim() ? editContext.trim() : null;
      }

      const updated = await readingImportApi.updatePersonalVocabulary(row.id, payload);
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật từ vựng.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleLookupManualAdd() {
    if (!addWord.trim() || lookingUpAdd) return;
    setLookingUpAdd(true);
    setAddError(null);
    try {
      const res = await readingImportApi.lookupVocabulary({
        word: addWord.trim(),
        partOfSpeech: addPos,
        contextSentence: addContext.trim() || null,
        userNote: addNote.trim() || null,
      });
      setAddWord(res.word);
      setAddPos(res.partOfSpeech);
      setAddPhonetic(res.phonetic);
      if (res.vietnameseMeaning) setAddMeaning(res.vietnameseMeaning);
      if (!addContext.trim() && res.contextSentence) setAddContext(res.contextSentence);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Không thể tra cứu từ này.');
    } finally {
      setLookingUpAdd(false);
    }
  }

  async function handleCreateManualVocab(e: React.FormEvent) {
    e.preventDefault();
    if (!addWord.trim() || !addMeaning.trim() || savingAdd) {
      setAddError('Vui lòng nhập đầy đủ Từ tiếng Anh và Nghĩa tiếng Việt.');
      return;
    }
    setSavingAdd(true);
    setAddError(null);
    try {
      await readingImportApi.createManualVocabulary({
        word: addWord.trim(),
        partOfSpeech: addPos,
        phonetic: addPhonetic.trim(),
        vietnameseMeaning: addMeaning.trim(),
        userNote: addNote.trim() ? addNote.trim() : null,
        contextSentence: addContext.trim() ? addContext.trim() : null,
        importSetId: addImportSetId ? Number(addImportSetId) : null,
      });
      setShowAddModal(false);
      setAddWord('');
      setAddPos('n.');
      setAddPhonetic('');
      setAddMeaning('');
      setAddNote('');
      setAddContext('');
      setAddImportSetId('');
      await loadData();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Không thể thêm từ thủ công.');
    } finally {
      setSavingAdd(false);
    }
  }

  async function handleDeleteVocab(id: number) {
    try {
      await readingImportApi.deletePersonalVocabulary(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa từ vựng.');
    }
  }

  async function handleRenameSet(setId: number) {
    if (!renameTitle.trim()) return;
    try {
      await readingImportApi.renameImportSet(setId, renameTitle.trim());
      setRenamingSetId(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi tên bộ tài liệu.');
    }
  }

  function requestDeleteSet(setItem: ReadingImportSetSummary) {
    setDeletingSet(setItem);
    setDeleteExclusiveWords(true);
  }

  async function confirmDeleteSet() {
    if (!deletingSet || submittingDeleteSet) return;
    setSubmittingDeleteSet(true);
    setError(null);
    try {
      const targetId = deletingSet.id;
      await readingImportApi.deleteImportSet(targetId, deleteExclusiveWords);
      setDeletingSet(null);
      if (filters.importSetId === targetId) {
        setFilters((prev) => ({ ...prev, importSetId: undefined, page: 1 }));
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa bộ tài liệu.');
    } finally {
      setSubmittingDeleteSet(false);
    }
  }

  async function handleExport(format: ExportFormat) {
    setExporting(true);
    setError(null);
    try {
      const { blob, filename } = await readingImportApi.exportPersonalLibrary(format, {
        q: filters.q,
        importSetId: filters.importSetId,
        origin: filters.origin,
        reviewStatus: filters.reviewStatus,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xuất dữ liệu thất bại.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 py-2">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Thư viện Từ vựng Cá nhân
          </h1>
          <p className="text-sm font-medium text-slate-600">
            Quản lý {total} từ đã trích xuất hoặc nhập thủ công, học theo chu trình SM-2 và xuất bảng ra Word, Excel, PDF bất cứ lúc nào.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAddError(null);
              setAddImportSetId(filters.importSetId ? String(filters.importSetId) : '');
              setShowAddModal(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-4 py-2 text-sm font-extrabold text-white transition hover:brightness-105"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Thêm từ thủ công</span>
          </button>

          <Link
            to="/ai-chat?tab=import"
            className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white px-4 py-2 text-sm font-extrabold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            <span>Nhập bài đọc mới</span>
          </Link>

          <ExportDropdown
            disabled={total === 0 || loading}
            exporting={exporting}
            onExport={handleExport}
          />
        </div>
      </header>

      {/* Source Sets Quick Chips */}
      {sets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sets.map((s) => (
            <div
              key={s.id}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700"
            >
              {renamingSetId === s.id ? (
                <>
                  <input
                    type="text"
                    aria-label="Đổi tên bộ tài liệu"
                    value={renameTitle}
                    onChange={(e) => setRenameTitle(e.target.value)}
                    className="w-40 rounded-lg border border-slate-300 px-2 py-0.5 text-xs font-bold"
                  />
                  <button
                    type="button"
                    aria-label="Lưu tên bộ"
                    onClick={() => handleRenameSet(s.id)}
                    className="cursor-pointer text-emerald-600"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Hủy đổi tên"
                    onClick={() => setRenamingSetId(null)}
                    className="cursor-pointer text-slate-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        importSetId: prev.importSetId === s.id ? undefined : s.id,
                        page: 1,
                      }))
                    }
                    className={`cursor-pointer ${
                      filters.importSetId === s.id ? 'text-[#1899D6] underline' : ''
                    }`}
                  >
                    {s.sourceTitle} ({s.savedWordCount})
                  </button>
                  <Link
                    to={`/personal-library/practice?setId=${s.id}`}
                    title="Học ngay bộ này"
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-emerald-700 hover:bg-emerald-100"
                  >
                    <BookOpenCheck className="h-3 w-3" />
                    <span>Học</span>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Đổi tên bộ ${s.sourceTitle}`}
                    onClick={() => {
                      setRenamingSetId(s.id);
                      setRenameTitle(s.sourceTitle);
                    }}
                    className="cursor-pointer text-slate-400 hover:text-slate-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa bộ ${s.sourceTitle}`}
                    title="Xóa bộ tài liệu..."
                    onClick={() => requestDeleteSet(s)}
                    className="cursor-pointer text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <LibraryFilterBar filters={filters} sets={sets} onChange={setFilters} />

      {error && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-10 text-center text-sm font-bold text-slate-500">
          Đang tải thư viện từ vựng...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-10 text-center text-sm font-bold text-slate-500">
          Không tìm thấy từ vựng nào phù hợp với bộ lọc hiện tại.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border-2 border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-extrabold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Từ vựng</th>
                <th className="px-3 py-3">Loại từ</th>
                <th className="px-3 py-3">Phiên âm</th>
                <th className="px-3 py-3">Nghĩa tiếng Việt</th>
                <th className="px-3 py-3">Ghi chú cá nhân</th>
                <th className="px-3 py-3">Câu ngữ cảnh</th>
                <th className="px-3 py-3">Nguồn bài đọc</th>
                <th className="px-3 py-3">Trạng thái ôn tập</th>
                <th className="px-3 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const isEditing = editingId === row.id;
                const badge = STATUS_BADGE[row.reviewStatus];
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="min-w-[140px] px-3 py-3 font-extrabold text-slate-900">
                      {isEditing ? (
                        <div className="space-y-1">
                          <input
                            type="text"
                            aria-label={`Sửa từ vựng ${row.word}`}
                            value={editWord}
                            onChange={(e) => setEditWord(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm font-extrabold"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSyncEditingRow()}
                            disabled={syncingEdit || !editWord.trim()}
                            title="Tự động cập nhật loại từ, phiên âm & nghĩa theo từ vừa sửa"
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                          >
                            {syncingEdit ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            <span>Đồng bộ</span>
                          </button>
                        </div>
                      ) : (
                        row.word
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs font-bold text-slate-600">
                      {isEditing ? (
                        <select
                          aria-label={`Sửa loại từ ${row.word}`}
                          value={editPos}
                          onChange={(e) => setEditPos(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                        >
                          {VALID_POS_OPTIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      ) : (
                        row.partOfSpeech
                      )}
                    </td>
                    <td className="min-w-[120px] px-3 py-3 text-xs font-semibold text-slate-500">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={`Sửa phiên âm ${row.word}`}
                          value={editPhonetic}
                          onChange={(e) => setEditPhonetic(e.target.value)}
                          placeholder="/ipa/"
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      ) : (
                        row.phonetic || '—'
                      )}
                    </td>
                    <td className="min-w-[170px] px-3 py-3 font-semibold text-slate-800">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={`Sửa nghĩa ${row.word}`}
                          value={editMeaning}
                          onChange={(e) => setEditMeaning(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm"
                        />
                      ) : (
                        row.vietnameseMeaning
                      )}
                    </td>
                    <td className="min-w-[150px] px-3 py-3 text-xs font-semibold text-slate-700">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={`Sửa ghi chú ${row.word}`}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      ) : (
                        row.userNote || '—'
                      )}
                    </td>
                    <td className="min-w-[180px] max-w-[220px] px-3 py-3 text-xs font-medium text-slate-600">
                      {isEditing ? (
                        <input
                          type="text"
                          aria-label={`Sửa câu ngữ cảnh ${row.word}`}
                          value={editContext}
                          onChange={(e) => setEditContext(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      ) : (
                        row.latestContextSentence || '—'
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs font-bold text-slate-700">
                      {row.sources.length > 0
                        ? row.sources.map((s) => s.sourceTitle).join(', ')
                        : 'Thêm thủ công'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-xs font-extrabold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {isEditing ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            aria-label={`Lưu sửa ${row.word}`}
                            disabled={savingEdit}
                            onClick={() => void saveEditVocab(row)}
                            className="cursor-pointer rounded-lg bg-emerald-600 p-1.5 text-white disabled:opacity-50"
                          >
                            {savingEdit ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label="Hủy sửa"
                            onClick={() => setEditingId(null)}
                            className="cursor-pointer rounded-lg bg-slate-200 p-1.5 text-slate-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex gap-1.5">
                          <Link
                            to={`/ai-chat?tab=chat&prompt=${encodeURIComponent(`Giải thích chi tiết từ "${row.word}" (${row.partOfSpeech}) và đặt 2 câu ví dụ dễ nhớ`)}`}
                            title={`Hỏi Trợ lý AI về "${row.word}"`}
                            aria-label={`Hỏi AI về từ ${row.word}`}
                            className="rounded-lg p-1.5 text-purple-600 hover:bg-purple-50 hover:text-purple-800"
                          >
                            <Bot className="h-4 w-4" />
                          </Link>
                          <button
                            type="button"
                            aria-label={`Sửa từ ${row.word}`}
                            onClick={() => startEditVocab(row)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Xóa từ ${row.word}`}
                            onClick={() => handleDeleteVocab(row.id)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Import Set Confirmation Modal */}
      {deletingSet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa bộ tài liệu"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-md rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Xóa bộ tài liệu &ldquo;{deletingSet.sourceTitle}&rdquo;?
                </h2>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  Bộ này hiện có {deletingSet.savedWordCount} từ. Chọn cách xử lý các từ bên trong:
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại xóa bộ"
                onClick={() => setDeletingSet(null)}
                className="cursor-pointer rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border-2 border-slate-200 p-3 has-[:checked]:border-rose-400 has-[:checked]:bg-rose-50/60">
                <input
                  type="radio"
                  name="delete-set-mode"
                  checked={deleteExclusiveWords}
                  onChange={() => setDeleteExclusiveWords(true)}
                  className="mt-0.5 h-4 w-4 accent-rose-600"
                />
                <div className="text-xs">
                  <div className="font-extrabold text-slate-900">
                    Xóa cả bộ và các từ chỉ thuộc riêng bộ này (khuyên dùng)
                  </div>
                  <div className="mt-0.5 font-medium text-slate-600">
                    Từ nào xuất hiện chung ở bộ bài đọc khác vẫn được giữ lại kèm tiến độ ôn tập.
                  </div>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border-2 border-slate-200 p-3 has-[:checked]:border-sky-400 has-[:checked]:bg-sky-50/60">
                <input
                  type="radio"
                  name="delete-set-mode"
                  checked={!deleteExclusiveWords}
                  onChange={() => setDeleteExclusiveWords(false)}
                  className="mt-0.5 h-4 w-4 accent-sky-600"
                />
                <div className="text-xs">
                  <div className="font-extrabold text-slate-900">
                    Chỉ gỡ tên bộ tài liệu, giữ lại toàn bộ từ
                  </div>
                  <div className="mt-0.5 font-medium text-slate-600">
                    Các từ vựng và tiến độ SM-2 vẫn nằm trong Thư viện cá nhân.
                  </div>
                </div>
              </label>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingSet(null)}
                className="cursor-pointer rounded-2xl border-2 border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submittingDeleteSet}
                onClick={() => void confirmDeleteSet()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2 text-sm font-extrabold text-white hover:brightness-105 disabled:opacity-50"
              >
                {submittingDeleteSet ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" />
                    <span>Xác nhận xóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Vocabulary Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thêm từ vựng thủ công"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-lg rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Thêm từ vựng thủ công
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  Nhập từ tiếng Anh rồi bấm &ldquo;Tự điền&rdquo; để lấy phiên âm & nghĩa chuẩn từ Oxford 3000 / AI.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thoại thêm từ"
                onClick={() => setShowAddModal(false)}
                className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateManualVocab} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                  Từ / Cụm từ tiếng Anh *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    aria-label="Nhập từ tiếng Anh thủ công"
                    value={addWord}
                    onChange={(e) => setAddWord(e.target.value)}
                    placeholder="Ví dụ: take advantage, facilitate..."
                    className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-extrabold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleLookupManualAdd()}
                    disabled={!addWord.trim() || lookingUpAdd}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    {lookingUpAdd ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    <span>Tự điền</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                    Loại từ
                  </label>
                  <select
                    aria-label="Chọn loại từ thủ công"
                    value={addPos}
                    onChange={(e) => setAddPos(e.target.value)}
                    className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
                  >
                    {VALID_POS_OPTIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                    Phiên âm (IPA)
                  </label>
                  <input
                    type="text"
                    aria-label="Nhập phiên âm thủ công"
                    value={addPhonetic}
                    onChange={(e) => setAddPhonetic(e.target.value)}
                    placeholder="/teɪk ədˈvɑːn.tɪdʒ/"
                    className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 focus:border-[#1CB0F6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                  Nghĩa tiếng Việt *
                </label>
                <input
                  type="text"
                  required
                  aria-label="Nhập nghĩa tiếng Việt thủ công"
                  value={addMeaning}
                  onChange={(e) => setAddMeaning(e.target.value)}
                  placeholder="Ví dụ: tận dụng, lợi dụng"
                  className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                  Ghi chú cá nhân
                </label>
                <input
                  type="text"
                  aria-label="Nhập ghi chú cá nhân thủ công"
                  value={addNote}
                  onChange={(e) => setAddNote(e.target.value)}
                  placeholder="Ví dụ: take advantage of + N"
                  className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 focus:border-[#1CB0F6] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                  Câu ngữ cảnh ví dụ
                </label>
                <input
                  type="text"
                  aria-label="Nhập câu ngữ cảnh thủ công"
                  value={addContext}
                  onChange={(e) => setAddContext(e.target.value)}
                  placeholder="Ví dụ: The metro was able to take advantage of deep quarries."
                  className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 focus:border-[#1CB0F6] focus:outline-none"
                />
              </div>

              {sets.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-extrabold uppercase text-slate-500">
                    Gắn vào bộ bài đọc (tùy chọn)
                  </label>
                  <select
                    aria-label="Chọn bộ bài đọc gắn kèm"
                    value={addImportSetId}
                    onChange={(e) => setAddImportSetId(e.target.value)}
                    className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
                  >
                    <option value="">Không gắn bộ (Thêm thủ công)</option>
                    {sets.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.sourceTitle} ({s.savedWordCount} từ)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {addError && (
                <p role="alert" className="text-xs font-bold text-rose-600">
                  {addError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="cursor-pointer rounded-2xl border-2 border-slate-200 px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingAdd}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-5 py-2 text-sm font-extrabold text-white hover:brightness-105 disabled:opacity-50"
                >
                  {savingAdd ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Lưu từ vựng</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
