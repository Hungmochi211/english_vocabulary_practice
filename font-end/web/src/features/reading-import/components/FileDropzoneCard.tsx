import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FileText, Image as ImageIcon, Upload, AlertCircle, Loader2 } from 'lucide-react';
import type { TargetCefrLevel } from '../types/readingImport.types';

const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.docx', '.txt'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIM = 1600;
const COMPRESS_THRESHOLD_BYTES = 500 * 1024;

async function compressImageIfLarge(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file;
  }
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

interface FileDropzoneCardProps {
  loading: boolean;
  errorMessage: string | null;
  onExtract: (file: File, targetLevel: TargetCefrLevel) => void;
}

export function FileDropzoneCard({ loading, errorMessage, onExtract }: FileDropzoneCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetLevel, setTargetLevel] = useState<TargetCefrLevel>('B1');
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function validateAndSelect(file: File | undefined) {
    setLocalError(null);
    if (!file) return;
    const lower = file.name.toLowerCase();
    const okExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!okExt) {
      setLocalError('Định dạng tệp chưa được hỗ trợ. Chỉ chấp nhận JPG, PNG, WEBP, PDF, DOCX hoặc TXT.');
      return;
    }
    if (file.size === 0) {
      setLocalError('Tệp tải lên rỗng. Vui lòng chọn tệp khác.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError('Dung lượng tệp vượt quá giới hạn tối đa 5 MB.');
      return;
    }
    setSelectedFile(file);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    validateAndSelect(e.target.files?.[0]);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    validateAndSelect(e.dataTransfer.files?.[0]);
  }

  async function handleSubmit() {
    if (!selectedFile || loading) return;
    const prepared = await compressImageIfLarge(selectedFile);
    onExtract(prepared, targetLevel);
  }

  const displayError = localError || errorMessage;

  return (
    <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-extrabold text-slate-900">
            Tải lên bài đọc tiếng Anh
          </h2>
          <p className="text-sm font-medium text-slate-500">
            Hỗ trợ ảnh chụp bài đọc có gạch chân/ghi chú viết tay (JPG, PNG, WEBP) hoặc tài liệu PDF (≤ 5 trang), DOCX, TXT (≤ 15.000 ký tự, tối đa 5 MB).
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
          <span>Trình độ gợi ý:</span>
          <select
            aria-label="Trình độ mục tiêu"
            value={targetLevel}
            onChange={(e) => setTargetLevel(e.target.value as TargetCefrLevel)}
            disabled={loading}
            className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
          >
            <optgroup label="Chuẩn CEFR">
              <option value="A1">CEFR A1 (Cơ bản)</option>
              <option value="A2">CEFR A2 (Sơ cấp)</option>
              <option value="B1">CEFR B1 (Trung cấp)</option>
              <option value="B2">CEFR B2 (Trung cao cấp)</option>
              <option value="C1">CEFR C1 (Cao cấp)</option>
              <option value="C2">CEFR C2 (Thành thạo)</option>
            </optgroup>
            <optgroup label="Luyện thi TOEIC">
              <option value="TOEIC_500">TOEIC 500+</option>
              <option value="TOEIC_700">TOEIC 700+</option>
              <option value="TOEIC_850">TOEIC 850+ (Nâng cao)</option>
            </optgroup>
            <optgroup label="Luyện thi IELTS">
              <option value="IELTS_5_5">IELTS 5.5+</option>
              <option value="IELTS_6_5">IELTS 6.5+ (Academic)</option>
              <option value="IELTS_7_5">IELTS 7.5+ (Band cao)</option>
            </optgroup>
          </select>
        </label>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !loading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !loading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
          dragging
            ? 'border-[#1CB0F6] bg-[#DDF4FF]/40'
            : 'border-slate-300 bg-slate-50/70 hover:border-[#1CB0F6] hover:bg-slate-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS.join(',')}
          onChange={handleInputChange}
          className="hidden"
          aria-label="Chọn tệp bài đọc"
        />

        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DDF4FF] text-[#1899D6]">
          <Upload className="h-7 w-7" />
        </div>

        {selectedFile ? (
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2 font-extrabold text-slate-900">
              {selectedFile.type.startsWith('image/') ? (
                <ImageIcon className="h-4 w-4 text-[#1899D6]" />
              ) : (
                <FileText className="h-4 w-4 text-[#1899D6]" />
              )}
              <span>{selectedFile.name}</span>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              {(selectedFile.size / 1024).toFixed(1)} KB · Bấm để đổi tệp khác
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-base font-extrabold text-slate-800">
              Kéo thả tệp vào đây hoặc bấm để chọn tệp
            </p>
            <p className="text-xs font-semibold text-slate-500">
              Tệp gốc chỉ xử lý tạm trong bộ nhớ và tự động xóa ngay sau khi phân tích xong
            </p>
          </div>
        )}
      </div>

      {displayError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedFile || loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-6 py-2.5 text-sm font-extrabold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang phân tích bài đọc...</span>
            </>
          ) : (
            <span>Phân tích & Trích xuất từ vựng</span>
          )}
        </button>
      </div>
    </div>
  );
}
