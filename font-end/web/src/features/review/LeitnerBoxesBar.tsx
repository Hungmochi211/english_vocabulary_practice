import type { DueReviewItem, LeitnerDistribution } from '@/types/models';

const BOX_META: Array<{
  box: 1 | 2 | 3 | 4 | 5;
  key: keyof LeitnerDistribution;
  title: string;
  intervalLabel: string;
  iconSrc: string;
  cardClass: string;
  activeClass: string;
  countClass: string;
}> = [
  {
    box: 1,
    key: 'box1',
    title: 'Hộp 1',
    intervalLabel: 'Mới / Cần ôn ngay',
    iconSrc: '/mascot/study/box-1.svg',
    cardClass: 'border-[#E5E5E5] border-b-[#FF4B4B]/70 bg-white hover:border-[#FF4B4B] hover:bg-rose-50/40',
    activeClass: 'border-[#FF4B4B] bg-rose-50 ring-2 ring-[#FF4B4B]/30',
    countClass: 'text-[#FF4B4B]',
  },
  {
    box: 2,
    key: 'box2',
    title: 'Hộp 2',
    intervalLabel: 'Nhắc lại sau 1 ngày',
    iconSrc: '/mascot/study/box-2.svg',
    cardClass: 'border-[#E5E5E5] border-b-[#FF9600]/75 bg-white hover:border-[#FF9600] hover:bg-amber-50/50',
    activeClass: 'border-[#FF9600] bg-amber-50 ring-2 ring-[#FF9600]/30',
    countClass: 'text-[#EA580C]',
  },
  {
    box: 3,
    key: 'box3',
    title: 'Hộp 3',
    intervalLabel: 'Nhắc lại sau 3 ngày',
    iconSrc: '/mascot/study/box-3.svg',
    cardClass: 'border-[#E5E5E5] border-b-[#1CB0F6]/75 bg-white hover:border-[#1CB0F6] hover:bg-sky-50/50',
    activeClass: 'border-[#1CB0F6] bg-[#DDF4FF]/70 ring-2 ring-[#1CB0F6]/30',
    countClass: 'text-[#1899D6]',
  },
  {
    box: 4,
    key: 'box4',
    title: 'Hộp 4',
    intervalLabel: 'Nhắc lại sau 7 ngày',
    iconSrc: '/mascot/study/box-4.svg',
    cardClass: 'border-[#E5E5E5] border-b-[#CE82FF]/80 bg-white hover:border-[#CE82FF] hover:bg-purple-50/50',
    activeClass: 'border-[#A560E8] bg-purple-50 ring-2 ring-[#CE82FF]/40',
    countClass: 'text-[#9333EA]',
  },
  {
    box: 5,
    key: 'box5',
    title: 'Hộp 5',
    intervalLabel: 'Ghi nhớ dài hạn',
    iconSrc: '/mascot/study/box-5.svg',
    cardClass: 'border-[#E5E5E5] border-b-[#58CC02]/80 bg-white hover:border-[#58CC02] hover:bg-[#F2FFE5]',
    activeClass: 'border-[#58CC02] bg-[#F2FFE5] ring-2 ring-[#58CC02]/30',
    countClass: 'text-[#46A302]',
  },
];

export function LeitnerBoxesBar({
  distribution,
  selectedBox,
  onSelectBox,
  previewItems,
}: {
  distribution: LeitnerDistribution;
  selectedBox: number | null;
  onSelectBox?: (box: number | null) => void;
  previewItems?: DueReviewItem[];
}) {
  return (
    <section
      aria-label="Phân bổ 5 Hộp ghi nhớ"
      className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-xl font-extrabold text-slate-900">
            5 Hộp ghi nhớ từ vựng
          </h2>
          <p className="mt-0.5 text-sm font-medium text-slate-500">
            Trả lời đúng đẩy từ lên hộp cao hơn; trả lời sai đưa về Hộp 1 để củng cố ngay.
          </p>
        </div>
        {selectedBox !== null && onSelectBox && (
          <button
            type="button"
            onClick={() => onSelectBox(null)}
            className="duo-btn-ghost rounded-xl px-4 py-2 text-xs font-extrabold text-[#1899D6]"
          >
            Xem tất cả hộp
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
        {BOX_META.map((item) => {
          const count = distribution[item.key] ?? 0;
          const active = selectedBox === item.box;
          return (
            <button
              key={item.box}
              type="button"
              onClick={() => onSelectBox?.(active ? null : item.box)}
              aria-pressed={active}
              className={`group flex cursor-pointer flex-col items-center rounded-2xl border-2 border-b-4 px-4 py-4 text-center transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2 ${
                active ? item.activeClass : item.cardClass
              }`}
            >
              <img
                src={item.iconSrc}
                alt=""
                aria-hidden="true"
                width={56}
                height={56}
                draggable={false}
                className="h-14 w-14 select-none object-contain transition-transform duration-150 group-hover:scale-110"
              />
              <span className="mt-2.5 text-sm font-extrabold text-slate-900">{item.title}</span>
              <strong className={`mt-0.5 font-heading text-3xl font-extrabold ${item.countClass}`}>
                {count}
              </strong>
              <span className="mt-1 text-xs font-bold text-slate-500">{item.intervalLabel}</span>
            </button>
          );
        })}
      </div>

      {selectedBox !== null && previewItems && (
        <div className="mt-5 rounded-2xl border-2 border-slate-100 bg-slate-50/70 p-4">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-wide text-slate-500">
            Từ đến hạn trong Hộp {selectedBox} ({previewItems.length})
          </p>
          {previewItems.length === 0 ? (
            <p className="text-sm font-medium text-slate-500">
              Hiện chưa có từ nào đến hạn ôn tập trong Hộp {selectedBox}.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {previewItems.slice(0, 12).map((item) => (
                <div
                  key={item.vocabularyId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <strong className="block truncate font-heading text-sm font-extrabold text-slate-900">
                      {item.word}
                    </strong>
                    <span className="block truncate text-xs font-medium text-slate-500">
                      {item.vietnameseMeaning}
                    </span>
                  </div>
                  {item.phonetic && (
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">
                      {item.phonetic}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
