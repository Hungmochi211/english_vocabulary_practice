import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { ExportFormat } from '../types/readingImport.types';

interface ExportDropdownProps {
  disabled: boolean;
  exporting: boolean;
  onExport: (format: ExportFormat) => void;
}

export function ExportDropdown({ disabled, exporting, onExport }: ExportDropdownProps) {
  const [open, setOpen] = useState(false);

  function trigger(fmt: ExportFormat) {
    setOpen(false);
    onExport(fmt);
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        disabled={disabled || exporting}
        title={disabled ? 'Không có từ nào để xuất theo bộ lọc hiện tại' : 'Xuất bảng từ vựng'}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] px-4 py-2 text-sm font-extrabold text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"
      >
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        <span>Xuất dữ liệu</span>
      </button>

      {open && !disabled && !exporting && (
        <div
          role="menu"
          aria-label="Chọn định dạng xuất"
          className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-2xl border-2 border-slate-200 bg-white p-1.5 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => trigger('xlsx')}
            className="block w-full cursor-pointer rounded-xl px-3 py-2 text-left text-sm font-extrabold text-slate-800 hover:bg-slate-100"
          >
            Xuất Excel (.xlsx)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => trigger('docx')}
            className="block w-full cursor-pointer rounded-xl px-3 py-2 text-left text-sm font-extrabold text-slate-800 hover:bg-slate-100"
          >
            Xuất Word (.docx)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => trigger('pdf')}
            className="block w-full cursor-pointer rounded-xl px-3 py-2 text-left text-sm font-extrabold text-slate-800 hover:bg-slate-100"
          >
            Xuất PDF (.pdf)
          </button>
        </div>
      )}
    </div>
  );
}
