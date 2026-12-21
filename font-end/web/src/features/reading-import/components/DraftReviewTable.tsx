import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Highlighter,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { readingImportApi } from '../api/readingImportApi';
import {
  VALID_POS_OPTIONS,
  type CommitVocabularyItemInput,
  type DraftVocabularyItem,
  type ExtractReadingResponse,
} from '../types/readingImport.types';

interface EditableDraftRow extends DraftVocabularyItem {
  rowKey: string;
  selected: boolean;
  editedWord: string;
  editedPos: string;
  editedPhonetic: string;
  editedMeaning: string;
  editedNote: string;
  editedContext: string;
  syncedForWord: string;
  meaningDirty: boolean;
  syncing?: boolean;
}

interface DraftReviewTableProps {
  extraction: ExtractReadingResponse;
  saving: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirmSave: (sourceTitle: string, items: CommitVocabularyItemInput[]) => void;
}

export function DraftReviewTable({
  extraction,
  saving,
  errorMessage,
  onCancel,
  onConfirmSave,
}: DraftReviewTableProps) {
  const [sourceTitle, setSourceTitle] = useState(extraction.suggestedTitle || 'Bài đọc tiếng Anh');
  const [activeTab, setActiveTab] = useState<'annotated' | 'suggested'>(
    extraction.annotatedItems.length > 0 ? 'annotated' : 'suggested',
  );

  const [rows, setRows] = useState<EditableDraftRow[]>(() => [
    ...extraction.annotatedItems.map((item, idx) => ({
      ...item,
      rowKey: `annotated-${idx}-${item.word}-${item.partOfSpeech}`,
      selected: true, // Default checked for marked words (FR-006)
      editedWord: item.word,
      editedPos: item.partOfSpeech,
      editedPhonetic: item.phonetic ?? '',
      editedMeaning: item.aiMeaningVi,
      editedNote: item.userNote ?? '',
      editedContext: item.contextSentence ?? '',
      syncedForWord: item.word.trim().toLowerCase(),
      meaningDirty: false,
    })),
    ...extraction.suggestedItems.map((item, idx) => ({
      ...item,
      rowKey: `suggested-${idx}-${item.word}-${item.partOfSpeech}`,
      selected: false, // Default unchecked for suggested words (FR-006)
      editedWord: item.word,
      editedPos: item.partOfSpeech,
      editedPhonetic: item.phonetic ?? '',
      editedMeaning: item.aiMeaningVi,
      editedNote: item.userNote ?? '',
      editedContext: item.contextSentence ?? '',
      syncedForWord: item.word.trim().toLowerCase(),
      meaningDirty: false,
    })),
  ]);

  // Manual quick-add bar state
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualWord, setManualWord] = useState('');
  const [manualPos, setManualPos] = useState<string>('n.');
  const [manualPhonetic, setManualPhonetic] = useState('');
  const [manualMeaning, setManualMeaning] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualContext, setManualContext] = useState('');
  const [manualTopicId, setManualTopicId] = useState<number>(
    extraction.annotatedItems[0]?.topicId ?? extraction.suggestedItems[0]?.topicId ?? 1,
  );
  const [manualOxfordId, setManualOxfordId] = useState<number | null>(null);
  const [manualAudioUrl, setManualAudioUrl] = useState<string | null>(null);
  const [manualLookingUp, setManualLookingUp] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const annotatedRows = useMemo(() => rows.filter((r) => r.origin === 'annotated'), [rows]);
  const suggestedRows = useMemo(() => rows.filter((r) => r.origin === 'suggested'), [rows]);
  const visibleRows = activeTab === 'annotated' ? annotatedRows : suggestedRows;

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const selectedCount = selectedRows.length;

  function updateRow(rowKey: string, patch: Partial<EditableDraftRow>) {
    setRows((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
  }

  function handleWordInputChange(row: EditableDraftRow, nextWord: string) {
    const normalized = nextWord.trim().toLowerCase();
    const changed = normalized !== row.syncedForWord;
    updateRow(row.rowKey, {
      editedWord: nextWord,
      // Clear stale Oxford binding immediately when the word changes
      ...(changed ? { oxfordVocabularyId: null, audioUrl: null } : {}),
    });
  }

  async function syncRowMetadata(row: EditableDraftRow, forceMeaning = false) {
    const clean = row.editedWord.trim();
    if (!clean || row.syncing) return;
    updateRow(row.rowKey, { syncing: true });
    try {
      const result = await readingImportApi.lookupVocabulary({
        word: clean,
        partOfSpeech: row.editedPos,
        contextSentence: row.editedContext.trim() || null,
        userNote: row.editedNote.trim() || null,
      });
      setRows((prev) =>
        prev.map((r) => {
          if (r.rowKey !== row.rowKey) return r;
          const shouldOverwriteMeaning =
            forceMeaning || !r.meaningDirty || !r.editedMeaning.trim();
          return {
            ...r,
            editedWord: result.word,
            editedPos: result.partOfSpeech,
            editedPhonetic: result.phonetic,
            topicId: result.topicId,
            oxfordVocabularyId: result.oxfordVocabularyId,
            audioUrl: result.audioUrl,
            alreadyInLibrary: result.alreadyInLibrary,
            editedMeaning:
              shouldOverwriteMeaning && result.vietnameseMeaning
                ? result.vietnameseMeaning
                : r.editedMeaning,
            editedContext: r.editedContext.trim()
              ? r.editedContext
              : result.contextSentence ?? '',
            syncedForWord: result.word.toLowerCase(),
            syncing: false,
          };
        }),
      );
    } catch {
      updateRow(row.rowKey, { syncing: false });
    }
  }

  async function handleManualLookup() {
    if (!manualWord.trim() || manualLookingUp) return;
    setManualLookingUp(true);
    setManualError(null);
    try {
      const result = await readingImportApi.lookupVocabulary({
        word: manualWord.trim(),
        partOfSpeech: manualPos,
        contextSentence: manualContext.trim() || null,
        userNote: manualNote.trim() || null,
      });
      setManualWord(result.word);
      setManualPos(result.partOfSpeech);
      setManualPhonetic(result.phonetic);
      if (result.vietnameseMeaning) setManualMeaning(result.vietnameseMeaning);
      if (!manualContext.trim() && result.contextSentence) {
        setManualContext(result.contextSentence);
      }
      setManualTopicId(result.topicId);
      setManualOxfordId(result.oxfordVocabularyId);
      setManualAudioUrl(result.audioUrl);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Không thể tra cứu từ này.');
    } finally {
      setManualLookingUp(false);
    }
  }

  function handleAddManualRow() {
    const cleanWord = manualWord.trim().toLowerCase();
    const cleanMeaning = manualMeaning.trim();
    if (!cleanWord) {
      setManualError('Vui lòng nhập từ tiếng Anh.');
      return;
    }
    if (!cleanMeaning) {
      setManualError('Vui lòng nhập nghĩa tiếng Việt (hoặc bấm Tự điền).');
      return;
    }

    const newRow: EditableDraftRow = {
      rowKey: `manual-${Date.now()}-${cleanWord}`,
      word: cleanWord,
      partOfSpeech: manualPos,
      topicId: manualTopicId,
      origin: 'annotated',
      userNote: manualNote.trim() || null,
      aiMeaningVi: cleanMeaning,
      phonetic: manualPhonetic.trim(),
      contextSentence: manualContext.trim() || null,
      oxfordVocabularyId: manualOxfordId,
      audioUrl: manualAudioUrl,
      confidence: 1,
      lowConfidenceWarning: false,
      alreadyInLibrary: false,
      selected: true,
      editedWord: cleanWord,
      editedPos: manualPos,
      editedPhonetic: manualPhonetic.trim(),
      editedMeaning: cleanMeaning,
      editedNote: manualNote.trim(),
      editedContext: manualContext.trim(),
      syncedForWord: cleanWord,
      meaningDirty: true,
    };

    setRows((prev) => [newRow, ...prev]);
    setActiveTab('annotated');
    setManualWord('');
    setManualPos('n.');
    setManualPhonetic('');
    setManualMeaning('');
    setManualNote('');
    setManualContext('');
    setManualOxfordId(null);
    setManualAudioUrl(null);
    setManualError(null);
    setShowManualAdd(false);
  }

  function toggleAllVisible(checked: boolean) {
    const targetOrigin = activeTab;
    setRows((prev) =>
      prev.map((r) => (r.origin === targetOrigin ? { ...r, selected: checked } : r)),
    );
  }

  function handleSave() {
    if (selectedCount === 0 || saving || !sourceTitle.trim()) return;
    const payloadItems: CommitVocabularyItemInput[] = selectedRows.slice(0, 100).map((r) => ({
      word: r.editedWord.trim().toLowerCase(),
      partOfSpeech: r.editedPos,
      topicId: r.topicId,
      origin: r.origin,
      phonetic: r.editedPhonetic.trim(),
      vietnameseMeaning: r.editedMeaning.trim(),
      userNote: r.editedNote.trim() ? r.editedNote.trim() : null,
      contextSentence: r.editedContext.trim() ? r.editedContext.trim() : null,
      oxfordVocabularyId: r.oxfordVocabularyId,
      audioUrl: r.audioUrl,
    }));
    onConfirmSave(sourceTitle.trim(), payloadItems);
  }

  return (
    <div className="space-y-4 rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-slate-100 pb-4">
        <div className="min-w-[260px] flex-1">
          <label
            htmlFor="reading-source-title"
            className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-slate-500"
          >
            Tên nguồn bài đọc
          </label>
          <input
            id="reading-source-title"
            type="text"
            value={sourceTitle}
            maxLength={200}
            onChange={(e) => setSourceTitle(e.target.value)}
            placeholder="Ví dụ: IELTS Cam 18 - Passage 1"
            className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-2 text-base font-extrabold text-slate-900 focus:border-[#1CB0F6] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManualAdd((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm từ thủ công</span>
          </button>
          <span className="rounded-xl bg-[#DDF4FF] px-3 py-1.5 text-sm font-extrabold text-[#1899D6]">
            Đã chọn: {selectedCount} từ
          </span>
        </div>
      </div>

      {/* Inline Manual Add Form */}
      {showManualAdd && (
        <div className="space-y-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
              Thêm từ thủ công vào bài đọc này
            </span>
            <button
              type="button"
              aria-label="Đóng khung thêm từ thủ công"
              onClick={() => setShowManualAdd(false)}
              className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="Từ tiếng Anh mới"
                value={manualWord}
                onChange={(e) => setManualWord(e.target.value)}
                placeholder="Từ tiếng Anh (vd: take advantage)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleManualLookup}
                disabled={!manualWord.trim() || manualLookingUp}
                title="Tự điền phiên âm, loại từ và nghĩa từ Oxford/AI"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-extrabold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {manualLookingUp ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>Tự điền</span>
              </button>
            </div>

            <div className="flex gap-1.5">
              <select
                aria-label="Loại từ mới"
                value={manualPos}
                onChange={(e) => setManualPos(e.target.value)}
                className="w-24 rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-800"
              >
                {VALID_POS_OPTIONS.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Phiên âm mới"
                value={manualPhonetic}
                onChange={(e) => setManualPhonetic(e.target.value)}
                placeholder="Phiên âm (/.../)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
              />
            </div>

            <input
              type="text"
              aria-label="Nghĩa tiếng Việt mới"
              value={manualMeaning}
              onChange={(e) => setManualMeaning(e.target.value)}
              placeholder="Nghĩa tiếng Việt *"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800"
            />

            <input
              type="text"
              aria-label="Ghi chú mới"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Ghi chú cá nhân (tùy chọn)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              aria-label="Câu ngữ cảnh mới"
              value={manualContext}
              onChange={(e) => setManualContext(e.target.value)}
              placeholder="Câu ngữ cảnh ví dụ (tùy chọn)"
              className="min-w-[260px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            />
            <button
              type="button"
              onClick={handleAddManualRow}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm vào danh sách</span>
            </button>
          </div>

          {manualError && <p className="text-xs font-bold text-rose-600">{manualError}</p>}
        </div>
      )}

      {extraction.warnings.length > 0 && (
        <div
          role="status"
          className="rounded-2xl border-2 border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Lưu ý trích xuất:</span>
          </div>
          <ul className="mt-1 list-disc pl-5 text-xs font-semibold">
            {extraction.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="tablist" aria-label="Nhóm từ trích xuất">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'annotated'}
            onClick={() => setActiveTab('annotated')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-extrabold transition ${
              activeTab === 'annotated'
                ? 'border-[#1899D6] bg-[#DDF4FF] text-[#1899D6]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Highlighter className="h-4 w-4" />
            <span>Từ bạn đánh dấu ({annotatedRows.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'suggested'}
            onClick={() => setActiveTab('suggested')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-extrabold transition ${
              activeTab === 'suggested'
                ? 'border-[#1899D6] bg-[#DDF4FF] text-[#1899D6]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Từ gợi ý thêm ({suggestedRows.length})</span>
          </button>
        </div>

        {visibleRows.length > 0 && (
          <div className="flex items-center gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => toggleAllVisible(true)}
              className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-100"
            >
              Chọn tất cả tab này
            </button>
            <button
              type="button"
              onClick={() => toggleAllVisible(false)}
              className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-100"
            >
              Bỏ chọn tab này
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      {visibleRows.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center text-sm font-bold text-slate-500">
          {activeTab === 'annotated'
            ? 'Không phát hiện từ gạch chân hoặc đánh dấu trong bài đọc này. Hãy xem tab "Từ gợi ý thêm" hoặc bấm "Thêm từ thủ công".'
            : 'Không có từ gợi ý bổ sung cho bài đọc này.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border-2 border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-extrabold uppercase text-slate-500">
              <tr>
                <th className="w-12 px-3 py-3 text-center">Chọn</th>
                <th className="px-3 py-3">Từ vựng, Loại từ & Phiên âm</th>
                <th className="px-3 py-3">Nghĩa tiếng Việt</th>
                <th className="px-3 py-3">Ghi chú cá nhân</th>
                <th className="px-3 py-3">Câu ngữ cảnh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.map((row) => {
                const wordChanged = row.editedWord.trim().toLowerCase() !== row.syncedForWord;
                return (
                  <tr
                    key={row.rowKey}
                    data-testid={`draft-row-${row.word}`}
                    className={
                      row.lowConfidenceWarning
                        ? 'bg-amber-50/70'
                        : row.selected
                          ? 'bg-white'
                          : 'bg-slate-50/40 opacity-75'
                    }
                  >
                    <td className="px-3 py-3 text-center align-top">
                      <input
                        type="checkbox"
                        aria-label={`Chọn từ ${row.editedWord}`}
                        checked={row.selected}
                        onChange={(e) => updateRow(row.rowKey, { selected: e.target.checked })}
                        className="mt-1 h-4 w-4 cursor-pointer rounded accent-[#1CB0F6]"
                      />
                    </td>
                    <td className="min-w-[230px] px-3 py-2 align-top">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label={`Sửa từ ${row.word}`}
                          value={row.editedWord}
                          onChange={(e) => handleWordInputChange(row, e.target.value)}
                          onBlur={() => {
                            if (wordChanged && row.editedWord.trim()) {
                              void syncRowMetadata(row, false);
                            }
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-extrabold text-slate-900 focus:border-[#1CB0F6] focus:outline-none"
                        />
                        <button
                          type="button"
                          title="Đồng bộ lại phiên âm, loại từ & nghĩa theo từ vừa sửa"
                          aria-label={`Đồng bộ từ ${row.editedWord}`}
                          disabled={row.syncing || !row.editedWord.trim()}
                          onClick={() => void syncRowMetadata(row, true)}
                          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-extrabold transition ${
                            wordChanged
                              ? 'border-sky-400 bg-sky-50 text-sky-700 hover:bg-sky-100'
                              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          } disabled:opacity-50`}
                        >
                          {row.syncing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <select
                          aria-label={`Loại từ của ${row.word}`}
                          value={row.editedPos}
                          onChange={(e) => updateRow(row.rowKey, { editedPos: e.target.value })}
                          className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700"
                        >
                          {VALID_POS_OPTIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          aria-label={`Phiên âm của ${row.word}`}
                          value={row.editedPhonetic}
                          onChange={(e) =>
                            updateRow(row.rowKey, { editedPhonetic: e.target.value })
                          }
                          placeholder="/ipa/"
                          className="w-28 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 focus:border-[#1CB0F6] focus:outline-none"
                        />

                        {row.oxfordVocabularyId && (
                          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-emerald-700">
                            Oxford 3000
                          </span>
                        )}
                        {row.alreadyInLibrary && (
                          <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-sky-700">
                            Sẽ gộp ghi chú
                          </span>
                        )}
                        {row.lowConfidenceWarning && (
                          <span
                            data-testid={`low-conf-badge-${row.word}`}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-200 px-1.5 py-0.5 text-amber-900"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Cần kiểm tra ({Math.round(row.confidence * 100)}%)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="min-w-[190px] px-3 py-2 align-top">
                      <input
                        type="text"
                        aria-label={`Nghĩa của ${row.word}`}
                        value={row.editedMeaning}
                        onChange={(e) =>
                          updateRow(row.rowKey, {
                            editedMeaning: e.target.value,
                            meaningDirty: true,
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
                      />
                    </td>
                    <td className="min-w-[170px] px-3 py-2 align-top">
                      <input
                        type="text"
                        aria-label={`Ghi chú của ${row.word}`}
                        value={row.editedNote}
                        placeholder="Ghi chú riêng..."
                        onChange={(e) => updateRow(row.rowKey, { editedNote: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700 focus:border-[#1CB0F6] focus:outline-none"
                      />
                    </td>
                    <td className="min-w-[200px] max-w-[260px] px-3 py-2 align-top">
                      <input
                        type="text"
                        aria-label={`Câu ngữ cảnh của ${row.word}`}
                        value={row.editedContext}
                        placeholder="Câu ngữ cảnh..."
                        onChange={(e) => updateRow(row.rowKey, { editedContext: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 focus:border-[#1CB0F6] focus:outline-none"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedCount === 0 && (
        <p className="text-xs font-bold text-amber-700">
          Vui lòng chọn ít nhất 1 từ để lưu vào thư viện cá nhân.
        </p>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 border-t-2 border-slate-100 pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="cursor-pointer rounded-2xl border-2 border-slate-200 bg-white px-5 py-2.5 text-sm font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Hủy & Tải tệp khác
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={selectedCount === 0 || !sourceTitle.trim() || saving}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-6 py-2.5 text-sm font-extrabold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang lưu...</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>Lưu vào thư viện ({selectedCount})</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
