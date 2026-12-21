import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenCheck, CheckCircle2, Library } from 'lucide-react';
import { readingImportApi } from '../api/readingImportApi';
import { FileDropzoneCard } from '../components/FileDropzoneCard';
import { DraftReviewTable } from '../components/DraftReviewTable';
import type {
  CommitImportResponse,
  CommitVocabularyItemInput,
  ExtractReadingResponse,
  TargetCefrLevel,
} from '../types/readingImport.types';

// Toggle activated in T049 once /personal-library & /personal-library/practice routes are wired
export const PERSONAL_ROUTES_ENABLED = true;

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function ReadingImportPage() {
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<ExtractReadingResponse | null>(null);
  const [clientRequestId, setClientRequestId] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<CommitImportResponse | null>(null);

  async function handleExtract(file: File, targetLevel: TargetCefrLevel) {
    setExtracting(true);
    setExtractError(null);
    setSaveError(null);
    setCommitResult(null);
    try {
      const data = await readingImportApi.extractReading(file, targetLevel);
      setExtraction(data);
      setClientRequestId(generateUuidV4());
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : 'Không thể phân tích bài đọc. Vui lòng thử lại.',
      );
    } finally {
      setExtracting(false);
    }
  }

  async function handleConfirmSave(sourceTitle: string, items: CommitVocabularyItemInput[]) {
    if (!extraction) return;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await readingImportApi.commitImport({
        clientRequestId,
        sourceTitle,
        sourceType: extraction.sourceType,
        originalFilename: extraction.originalFilename,
        items,
      });
      setCommitResult(result);
      setExtraction(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Không thể lưu từ vựng vào thư viện. Vui lòng thử lại.',
      );
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setExtraction(null);
    setCommitResult(null);
    setExtractError(null);
    setSaveError(null);
    setClientRequestId('');
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-2">
      <header className="space-y-1">
        <h1 className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
          Nhập bài đọc & Trích xuất từ vựng
        </h1>
        <p className="text-sm font-medium text-slate-600">
          Tải ảnh chụp bài đọc có gạch chân/ghi chú viết tay hoặc tài liệu PDF/DOCX/TXT để tự động gom từ vào thư viện ôn tập SM-2.
        </p>
      </header>

      {!extraction && !commitResult && (
        <FileDropzoneCard
          loading={extracting}
          errorMessage={extractError}
          onExtract={handleExtract}
        />
      )}

      {extraction && (
        <DraftReviewTable
          extraction={extraction}
          saving={saving}
          errorMessage={saveError}
          onCancel={handleReset}
          onConfirmSave={handleConfirmSave}
        />
      )}

      {commitResult && (
        <div className="rounded-3xl border-2 border-emerald-200 bg-emerald-50/70 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-emerald-600" />
            <div className="space-y-2">
              <h2 className="font-heading text-xl font-extrabold text-emerald-950">
                Đã lưu bộ từ &ldquo;{commitResult.sourceTitle}&rdquo; thành công!
              </h2>
              <p className="text-sm font-bold text-emerald-800">
                Thêm mới {commitResult.createdCount} từ · Gộp ghi chú {commitResult.mergedCount} từ · Chia thành {commitResult.lessonChunks.length} bài học.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                {PERSONAL_ROUTES_ENABLED ? (
                  <>
                    <Link
                      to={`/personal-library/practice?setId=${commitResult.importSetId}`}
                      className="inline-flex items-center gap-2 rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] px-5 py-2.5 text-sm font-extrabold text-white transition hover:brightness-105"
                    >
                      <BookOpenCheck className="h-4 w-4" />
                      <span>Học ngay</span>
                    </Link>
                    <Link
                      to={`/ai-chat?tab=library&importSetId=${commitResult.importSetId}`}
                      className="inline-flex items-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 py-2.5 text-sm font-extrabold text-slate-800 hover:bg-slate-50"
                    >
                      <Library className="h-4 w-4" />
                      <span>Mở Thư viện Cá nhân</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled
                      title="Sắp mở sau khi hoàn tất Phase 5/6"
                      className="inline-flex cursor-not-allowed items-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-100 px-5 py-2.5 text-sm font-extrabold text-slate-400"
                    >
                      <BookOpenCheck className="h-4 w-4" />
                      <span>Học ngay (Sắp mở)</span>
                    </button>
                    <button
                      type="button"
                      disabled
                      title="Sắp mở sau khi hoàn tất Phase 6"
                      className="inline-flex cursor-not-allowed items-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-100 px-5 py-2.5 text-sm font-extrabold text-slate-400"
                    >
                      <Library className="h-4 w-4" />
                      <span>Mở Thư viện Cá nhân (Sắp mở)</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleReset}
                  className="cursor-pointer rounded-2xl border-2 border-emerald-300 bg-white px-5 py-2.5 text-sm font-extrabold text-emerald-800 hover:bg-emerald-50"
                >
                  Nhập bài đọc khác
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
