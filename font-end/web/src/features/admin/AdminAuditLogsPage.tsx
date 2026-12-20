import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { adminApi } from '@/services/api/admin.api';
import { EmptyState, ErrorRetryBox, Skeleton } from '@/components/common/CommonUi';

export function AdminAuditLogsPage() {
  const [page, setPage] = useState(1);

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', page],
    queryFn: () => adminApi.listAuditLogs({ page, limit: 15 }),
  });

  const items = logsQuery.data?.items ?? [];
  const totalPages = logsQuery.data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <header className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6">
        <div className="flex items-center gap-3.5">
          <img
            src="/icons/admin/svg/audit-active.svg"
            alt=""
            aria-hidden="true"
            className="h-10 w-10 shrink-0 select-none"
            draggable={false}
          />
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-slate-900">
              Nhật ký Kiểm toán
            </h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Xem lại lịch sử các thao tác quản lý mới nhất để dễ đối chiếu khi cần.
            </p>
          </div>
        </div>
      </header>

      {logsQuery.isError ? (
        <ErrorRetryBox
          message="Không thể tải nhật ký kiểm toán."
          onRetry={() => void logsQuery.refetch()}
        />
      ) : logsQuery.isLoading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Chưa có bản ghi kiểm toán nào"
          description="Các thao tác quản trị hệ thống sẽ tự động được ghi nhận tại đây."
        />
      ) : (
        <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  <th className="px-5 py-3.5">Hành động</th>
                  <th className="px-5 py-3.5">Người thực hiện</th>
                  <th className="px-5 py-3.5">Đối tượng</th>
                  <th className="px-5 py-3.5">Thời điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                      {log.actorEmail || `Admin #${log.actorId}`}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {log.targetType} #{log.targetId}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold text-slate-600">
            <span>
              Trang {page} / {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Trang trước</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <span>Trang sau</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
