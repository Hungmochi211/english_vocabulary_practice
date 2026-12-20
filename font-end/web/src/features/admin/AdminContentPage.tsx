import { useSearchParams } from 'react-router-dom';
import { AdminVocabulariesPage } from '@/features/admin/AdminVocabulariesPage';
import { AdminLessonsPage } from '@/features/admin/AdminLessonsPage';

type ContentTab = 'vocabularies' | 'lessons';

export function AdminContentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: ContentTab = rawTab === 'lessons' ? 'lessons' : 'vocabularies';

  function selectTab(tab: ContentTab) {
    setSearchParams({ tab }, { replace: true });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src="/icons/admin/svg/content-active.svg"
            alt=""
            aria-hidden="true"
            className="h-10 w-10 shrink-0 select-none"
            draggable={false}
          />
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-slate-900">
              Từ vựng &amp; Bài học
            </h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Chọn tab bên phải để thêm, sửa, xóa từ vựng hoặc sắp xếp các bài học.
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Chọn mục quản lý"
          className="inline-flex gap-1 self-start rounded-2xl border border-slate-200 bg-slate-100 p-1 sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'vocabularies'}
            onClick={() => selectTab('vocabularies')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === 'vocabularies'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <img
              src="/icons/admin-actions/icons/words.svg"
              alt=""
              aria-hidden="true"
              className="h-4 w-4 shrink-0 select-none"
              draggable={false}
            />
            <span>Từ vựng</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lessons'}
            onClick={() => selectTab('lessons')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === 'lessons'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-white/70 hover:text-slate-900'
            }`}
          >
            <img
              src="/icons/admin-actions/icons/lessons.svg"
              alt=""
              aria-hidden="true"
              className="h-4 w-4 shrink-0 select-none"
              draggable={false}
            />
            <span>Bài học</span>
          </button>
        </div>
      </div>

      {activeTab === 'vocabularies' ? (
        <AdminVocabulariesPage embedded />
      ) : (
        <AdminLessonsPage embedded />
      )}
    </div>
  );
}
