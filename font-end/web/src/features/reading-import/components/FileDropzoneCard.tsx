import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { ImportContentKind, TargetCefrLevel } from '../types/readingImport.types';

const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.docx', '.txt', '.xlsx', '.csv'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIM = 1600;
const COMPRESS_THRESHOLD_BYTES = 500 * 1024;

const IMPORT_KIND_OPTIONS: Array<{
  id: Exclude<ImportContentKind, 'auto'>;
  label: string;
  desc: string;
  iconSrc: string;
}> = [
  {
    id: 'reading_passage',
    label: 'Bài đọc tiếng Anh',
    desc: 'Từ gạch chân và từ mới theo trình độ',
    iconSrc: '/icons/hub/reading-book.svg',
  },
  {
    id: 'vocabulary_list',
    label: 'Danh sách từ',
    desc: 'Lấy từ trong bảng tính (Excel/CSV) hoặc ảnh chụp',
    iconSrc: '/icons/hub/library.svg',
  },
];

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
  onExtract: (file: File, targetLevel: TargetCefrLevel, importKind: ImportContentKind) => void;
}

export function FileDropzoneCard({ loading, errorMessage, onExtract }: FileDropzoneCardProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetLevel, setTargetLevel] = useState<TargetCefrLevel>('B1');
  const [importKind, setImportKind] = useState<Exclude<ImportContentKind, 'auto'>>('reading_passage');
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function validateAndSelect(file: File | undefined) {
    setLocalError(null);
    if (!file) return;
    const lower = file.name.toLowerCase();
    const okExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!okExt) {
      setLocalError(
        'Định dạng tệp chưa được hỗ trợ. Chỉ chấp nhận JPG, PNG, WEBP, PDF, DOCX, TXT, XLSX hoặc CSV.',
      );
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
    if (lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
      setImportKind('vocabulary_list');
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
    onExtract(prepared, targetLevel, importKind);
  }

  const displayError = localError || errorMessage;
  const isSpreadsheet =
    selectedFile?.name.toLowerCase().endsWith('.xlsx') ||
    selectedFile?.name.toLowerCase().endsWith('.csv');

  return (
    <div className="rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-[0_3px_0_#E2E8F0]">
      <div className="mb-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Loại tài liệu tải lên">
        {IMPORT_KIND_OPTIONS.map((opt) => {
          const active = importKind === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={loading}
              aria-pressed={active}
              onClick={() => setImportKind(opt.id)}
              className={`flex cursor-pointer items-center gap-3.5 rounded-2xl border-2 p-4 text-left transition ${
                active
                  ? 'border-[#38BDF8] bg-[#F0F9FF] text-slate-900 shadow-[0_2px_0_#BAE6FD]'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <img
                src={opt.iconSrc}
                alt=""
                aria-hidden="true"
                width={44}
                height={44}
                draggable={false}
                className="h-11 w-11 shrink-0 select-none object-contain"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-slate-900">{opt.label}</p>
                <p className="mt-0.5 text-xs font-medium text-slate-500">{opt.desc}</p>
              </div>
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition ${
                  active ? 'border-[#1CB0F6] bg-[#1CB0F6]' : 'border-slate-300 bg-white'
                }`}
              >
                {active && <span className="h-2 w-2 rounded-full bg-white" />}
              </span>
            </button>
          );
        })}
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
        className={`flex min-h-[240px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging
            ? 'border-[#1CB0F6] bg-[#DDF4FF]/50'
            : 'border-[#93C5FD] bg-[#F8FAFF] hover:border-[#1CB0F6] hover:bg-[#F0F9FF]/70'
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

        <img
          src="/icons/hub/import.svg"
          alt=""
          aria-hidden="true"
          width={64}
          height={64}
          draggable={false}
          className="mb-1 h-16 w-16 shrink-0 select-none object-contain"
        />

        {selectedFile ? (
          <div className="space-y-1">
            <div className="flex items-center justify-center gap-2 text-base font-extrabold text-slate-900">
              {selectedFile.type.startsWith('image/') ? (
                <ImageIcon className="h-4 w-4 text-[#1899D6]" />
              ) : isSpreadsheet ? (
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
              ) : (
                <FileText className="h-4 w-4 text-[#1899D6]" />
              )}
              <span className="break-all">{selectedFile.name}</span>
            </div>
            <p className="text-xs font-semibold text-slate-500">
              {(selectedFile.size / 1024).toFixed(1)} KB · Bấm để đổi tệp khác
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-lg font-extrabold text-slate-900">Kéo tệp vào đây</p>
            <p className="text-xs font-semibold text-slate-500">
              JPG, PNG, WEBP, PDF, XLSX, CSV, DOCX, TXT · Tối đa 5 MB
            </p>
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={(e) => {
            e.stopPropagation();
            if (!loading) inputRef.current?.click();
          }}
          className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border-2 border-[#7DD3FC] bg-white px-4 py-2 text-sm font-extrabold text-[#0369A1] shadow-[0_2px_0_#BAE6FD] transition hover:bg-[#F0F9FF] active:translate-y-0.5 active:shadow-none disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          <span>{selectedFile ? 'Đổi tệp khác' : 'Chọn tệp'}</span>
        </button>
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

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          {importKind === 'reading_passage' && (
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <span>Trình độ</span>
              <select
                aria-label="Trình độ mục tiêu"
                value={targetLevel}
                onChange={(e) => setTargetLevel(e.target.value as TargetCefrLevel)}
                disabled={loading}
                className="rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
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
          )}
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!selectedFile || loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-6 py-2.5 text-sm font-extrabold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang phân tích tài liệu...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Phân tích & Trích xuất từ vựng</span>
            </>
          )}
        </button>
      </div>

      <p className="mt-3 text-xs font-semibold text-slate-400">
        PDF tối đa 5 trang · Văn bản tối đa 15.000 ký tự · Tệp gốc chỉ xử lý tạm trong bộ nhớ và tự động xóa ngay sau khi phân tích xong
      </p>
    </div>
  );
}
