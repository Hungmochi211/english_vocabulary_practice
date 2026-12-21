import { useSearchParams } from 'react-router-dom';
import { Bot, FileUp, Library } from 'lucide-react';
import { AiChatPage } from './AiChatPage';
import { ReadingImportPage } from '../reading-import/pages/ReadingImportPage';
import { PersonalLibraryPage } from '../reading-import/pages/PersonalLibraryPage';

export type AiHubTab = 'chat' | 'import' | 'library';

const TABS: Array<{ id: AiHubTab; label: string; desc: string; icon: typeof Bot }> = [
  {
    id: 'chat',
    label: 'Hỏi đáp Trợ lý AI',
    desc: 'Tra ngữ cảnh, hỏi nghĩa & Quick Quiz',
    icon: Bot,
  },
  {
    id: 'import',
    label: 'Nhập bài đọc AI',
    desc: 'Quét ảnh gạch chân, PDF, DOCX, TXT',
    icon: FileUp,
  },
  {
    id: 'library',
    label: 'Thư viện từ cá nhân',
    desc: 'Bảng quản lý, ôn SM-2 & xuất file',
    icon: Library,
  },
];

function resolveTab(raw: string | null): AiHubTab {
  if (raw === 'import' || raw === 'library' || raw === 'chat') {
    return raw;
  }
  return 'chat';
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
            aria-label="Không gian Trợ lý AI"
            className="flex flex-wrap items-center gap-2"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSelectTab(id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-extrabold transition ${
                    selected
                      ? 'border-[#A560E8] bg-[#F5EBFF] text-[#7C3AED] shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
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
