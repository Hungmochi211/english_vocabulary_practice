import { Search } from 'lucide-react';
import type {
  LibraryQueryFilters,
  ReadingImportSetSummary,
  ReviewStatus,
  VocabularyOrigin,
} from '../types/readingImport.types';

interface LibraryFilterBarProps {
  filters: LibraryQueryFilters;
  sets: ReadingImportSetSummary[];
  onChange: (next: LibraryQueryFilters) => void;
}

export function LibraryFilterBar({ filters, sets, onChange }: LibraryFilterBarProps) {
  return (
    <div className="grid gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          aria-label="Tìm kiếm từ vựng hoặc nghĩa"
          value={filters.q ?? ''}
          onChange={(e) => onChange({ ...filters, q: e.target.value, page: 1 })}
          placeholder="Tìm từ, nghĩa, ghi chú..."
          className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:bg-white focus:outline-none"
        />
      </div>

      <select
        aria-label="Lọc theo bài đọc nguồn"
        value={filters.importSetId ?? ''}
        onChange={(e) =>
          onChange({
            ...filters,
            importSetId: e.target.value ? Number(e.target.value) : undefined,
            page: 1,
          })
        }
        className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
      >
        <option value="">Tất cả bài đọc nguồn</option>
        {sets.map((s) => (
          <option key={s.id} value={s.id}>
            {s.sourceTitle} ({s.savedWordCount})
          </option>
        ))}
      </select>

      <select
        aria-label="Lọc theo nguồn gốc từ"
        value={filters.origin ?? ''}
        onChange={(e) =>
          onChange({
            ...filters,
            origin: (e.target.value || undefined) as VocabularyOrigin | undefined,
            page: 1,
          })
        }
        className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
      >
        <option value="">Tất cả nguồn gốc</option>
        <option value="annotated">Từ bạn đánh dấu</option>
        <option value="suggested">Từ AI gợi ý</option>
      </select>

      <select
        aria-label="Lọc theo trạng thái ôn tập"
        value={filters.reviewStatus ?? ''}
        onChange={(e) =>
          onChange({
            ...filters,
            reviewStatus: (e.target.value || undefined) as ReviewStatus | undefined,
            page: 1,
          })
        }
        className="rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-[#1CB0F6] focus:outline-none"
      >
        <option value="">Tất cả trạng thái</option>
        <option value="new">Chưa học</option>
        <option value="due">Cần ôn</option>
        <option value="learning">Đang học</option>
        <option value="mastered">Đã thuộc</option>
      </select>
    </div>
  );
}
