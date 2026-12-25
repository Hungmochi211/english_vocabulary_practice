import { useSearchParams } from 'react-router-dom';
import { AiChatPage } from './AiChatPage';
import { ReadingImportPage } from '../reading-import/pages/ReadingImportPage';
import { PersonalLibraryPage } from '../reading-import/pages/PersonalLibraryPage';

export type AiHubTab = 'import' | 'library' | 'chat';

const TABS: Array<{ id: Exclude<AiHubTab, 'chat'>; label: string; desc: string; iconSrc: string }> = [
  {
    id: 'import',
    label: 'Nhập tài liệu',
    desc: 'Quét ảnh gạch chân, bảng từ vựng, Excel, CSV, PDF, DOCX',
    iconSrc: '/icons/hub/import.svg',
  },
  {
    id: 'library',
    label: 'Thư viện của tôi',
    desc: 'Bảng quản lý, ôn SM-2 & xuất file',
    iconSrc: '/icons/hub/library.svg',
  },
];

function resolveTab(raw: string | null): AiHubTab {
  if (raw === 'import' || raw === 'library' || raw === 'chat') {
    return raw;
  }
  return 'import';
}

export function AiAssistantHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get('tab'));

  function handleSelectTab(tab: AiHubTab) {
    const next = new URLSearchParams();
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  }

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="sticky top-0 z-10 border-b-2 border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <div
            role="tablist"
            aria-label="Không gian Nhập tài liệu và Thư viện"
            className="flex flex-wrap items-center gap-2.5"
          >
            {TABS.map(({ id, label, iconSrc }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectTab(id)}
                  className={`inline-flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 px-4 py-2 text-sm font-extrabold transition ${
                    selected
                      ? 'border-[#38BDF8] bg-[#DDF4FF] text-[#0369A1] shadow-xs'
                      : 'border-transparent bg-white text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <img
                    src={iconSrc}
                    alt=""
                    aria-hidden="true"
                    width={24}
                    height={24}
                    draggable={false}
                    className="h-6 w-6 shrink-0 select-none object-contain"
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {activeTab === 'chat' && <AiChatPage />}
      {activeTab === 'import' && (
        <div className="mx-auto max-w-[1360px] px-4 pt-5 sm:px-6 lg:px-8">
          <ReadingImportPage />
        </div>
      )}
      {activeTab === 'library' && (
        <div className="mx-auto max-w-[1360px] px-4 pt-5 sm:px-6 lg:px-8">
          <PersonalLibraryPage />
        </div>
      )}
    </div>
  );
}
