import { useNavigate } from 'react-router-dom';
import { ArrowRight, BarChart3, Sparkles, Target } from 'lucide-react';
import type { PosConfusionMatrix } from '@/services/api/posPractice.api';
import { CORE_POS_ORDER, formatGrammarClueTag, POS_THEME } from './posTheme';

interface PosConfusionMatrixCardProps {
  data: PosConfusionMatrix;
  onStartWeaknessDrill?: () => void;
}

export function PosConfusionMatrixCard({
  data,
  onStartWeaknessDrill,
}: PosConfusionMatrixCardProps) {
  const navigate = useNavigate();

  function handleAskAiAboutWeakness() {
    const topPair = data.topConfusedPairs[0];
    const prompt = topPair
      ? `Mình hay nhầm từ loại nào nhất? (Đặc biệt mình hay chọn ${topPair.selectedPos} thay vì ${topPair.expectedPos}). Hãy phân tích tiến độ ôn tập từ loại của mình và cho mẹo phân biệt + 5 câu điền từ loại luyện bù nhé!`
      : 'Hãy xem tiến độ luyện điền từ loại (Danh - Động - Tính - Trạng) của mình và gợi ý bài luyện tập phù hợp nhé!';
    navigate('/ai-chat', { state: { prefillPrompt: prompt } });
  }

  return (
    <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#1CB0F6]" />
            <h2 className="font-heading text-lg font-extrabold text-slate-900 sm:text-xl">
              Ma trận Chẩn đoán Từ loại (4×4)
            </h2>
          </div>
          <p className="mt-0.5 text-xs font-semibold text-slate-500 sm:text-sm">
            {data.totalAnswered > 0
              ? `Tổng ${data.totalAnswered} câu đã làm • Chính xác ${data.overallAccuracyPercentage}%`
              : 'Hoàn thành phiên đầu tiên để mở khóa biểu đồ điểm mạnh / điểm yếu 4 từ loại.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onStartWeaknessDrill && (
            <button
              type="button"
              onClick={onStartWeaknessDrill}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#FFC800] border-b-4 bg-[#FFF2DC] px-4 py-2 text-xs font-extrabold text-[#9A5200] transition-transform duration-100 hover:brightness-95 active:translate-y-0.5 active:border-b-2"
            >
              <Target className="h-4 w-4" />
              <span>Luyện bù điểm yếu</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleAskAiAboutWeakness}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-2 border-[#D8B4FE] border-b-4 bg-[#F4E8FF] px-4 py-2 text-xs font-extrabold text-[#6B21A8] transition-transform duration-100 hover:brightness-95 active:translate-y-0.5 active:border-b-2"
          >
            <Sparkles className="h-4 w-4" />
            <span>Nhờ AI tư vấn điểm yếu</span>
          </button>
        </div>
      </div>

      {/* Per-POS Accuracy Bars */}
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data.accuracyByPos.map((item) => {
          const meta = POS_THEME[item.partOfSpeech];
          return (
            <div
              key={item.partOfSpeech}
              className="rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9F4] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${meta.badge}`}
                >
                  {meta.shortVi}
                </span>
                <strong className="font-heading text-base font-extrabold text-slate-900">
                  {item.total > 0 ? `${Math.round(item.accuracyPercentage)}%` : '—'}
                </strong>
              </div>
              <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${meta.barColor}`}
                  style={{ width: `${item.total > 0 ? Math.max(6, item.accuracyPercentage) : 0}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] font-bold text-slate-500">
                Đúng {item.correct}/{item.total} câu
              </p>
            </div>
          );
        })}
      </div>

      {/* 4x4 Heatmap Matrix & Weak Grammar Clues */}
      {data.totalAnswered > 0 && (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Matrix Table */}
          <div className="overflow-x-auto rounded-2xl border-2 border-[#E5E5E5] p-3 lg:col-span-7">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">
              Hàng = Đáp án đúng · Cột = Bạn đã chọn
            </p>
            <table className="w-full border-separate border-spacing-1.5 text-center text-xs">
              <thead>
                <tr>
                  <th className="p-1.5 text-left font-extrabold text-slate-500">Đúng \ Chọn</th>
                  {CORE_POS_ORDER.map((pos) => (
                    <th key={pos} className="p-1.5 font-extrabold text-slate-700">
                      {POS_THEME[pos].labelVi}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CORE_POS_ORDER.map((expPos) => (
                  <tr key={expPos}>
                    <td className="p-1.5 text-left font-extrabold text-slate-700">
                      {POS_THEME[expPos].shortVi}
                    </td>
                    {CORE_POS_ORDER.map((selPos) => {
                      const val = data.matrix[expPos]?.[selPos] ?? 0;
                      const isDiag = expPos === selPos;
                      const cellClass =
                        val === 0
                          ? 'bg-slate-50 text-slate-300'
                          : isDiag
                            ? 'bg-[#E5F9D6] text-[#2B6C00] border border-[#89E219] font-extrabold'
                            : val >= 3
                              ? 'bg-[#FFDAD6] text-[#93000A] border border-[#BA1A1A]/40 font-extrabold'
                              : 'bg-amber-50 text-amber-800 border border-amber-200 font-bold';
                      return (
                        <td
                          key={`${expPos}-${selPos}`}
                          className={`rounded-xl px-2 py-2 ${cellClass}`}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Weak Clues & Top Confusion Summary */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F9F4] p-4 lg:col-span-5">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Lỗi hay gặp nhất của bạn
              </h3>
              {data.topConfusedPairs.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {data.topConfusedPairs.slice(0, 3).map((pair) => (
                    <li
                      key={`${pair.expectedPos}-${pair.selectedPos}`}
                      className="flex items-center justify-between rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"
                    >
                      <span>
                        Cần <strong className="text-[#2B6C00]">{POS_THEME[pair.expectedPos].labelVi}</strong>{' '}
                        nhưng chọn <strong className="text-[#BA1A1A]">{POS_THEME[pair.selectedPos].labelVi}</strong>
                      </span>
                      <span className="rounded-full bg-[#FFDAD6] px-2 py-0.5 text-[11px] font-extrabold text-[#93000A]">
                        {pair.count} lần
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 rounded-xl border border-[#89E219] bg-[#E5F9D6] px-3 py-2 text-xs font-bold text-[#2B6C00]">
                  Chưa ghi nhận lỗi nhầm lẫn từ loại nào — phong độ rất tốt!
                </p>
              )}
            </div>

            {data.weakGrammarClues.length > 0 && (
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                  Mẫu cú pháp cần ôn kỹ
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.weakGrammarClues.slice(0, 3).map((c) => (
                    <span
                      key={c.grammarClueTag}
                      className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-[#FFF2DC] px-2.5 py-1 text-[11px] font-bold text-[#9A5200]"
                    >
                      <span>{formatGrammarClueTag(c.grammarClueTag)}</span>
                      <span className="opacity-75">({c.wrongCount} sai)</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
