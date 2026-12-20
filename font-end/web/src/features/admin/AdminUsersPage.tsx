import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  Flame,
  Search,
  Sparkles,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import { adminApi } from '@/services/api/admin.api';
import { ApiError } from '@/services/api/httpClient';
import {
  ConfirmModal,
  EmptyState,
  ErrorRetryBox,
  Skeleton,
  useToast,
} from '@/components/common/CommonUi';
import { CefrLevelBadge } from '@/components/common/VocabBadges';
import type {
  AdminCreateUserPayload,
  AdminUserRow,
  CefrLevel,
  UserRole,
} from '@/types/models';

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];

function generateStrongPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  let out = 'Lt@';
  for (let i = 0; i < 5; i++) {
    out += letters[Math.floor(Math.random() * letters.length)];
  }
  for (let i = 0; i < 3; i++) {
    out += digits[Math.floor(Math.random() * digits.length)];
  }
  return out;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pendingTarget, setPendingTarget] = useState<AdminUserRow | null>(null);

  // Create User modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<AdminCreateUserPayload>({
    fullName: '',
    email: '',
    password: '',
    role: 'learner',
    targetLevel: 'B1',
  });

  // Reset Password modal state
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', search, page],
    queryFn: () => adminApi.listUsers({ q: search, page, limit: 10 }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: number; isActive: boolean }) =>
      adminApi.updateUserStatus(userId, isActive),
    onSuccess: (_data, vars) => {
      showToast(
        vars.isActive ? 'Đã mở khóa tài khoản học viên.' : 'Đã khóa tài khoản học viên.',
        'success',
      );
      setPendingTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiError ? err.message : 'Không thể thay đổi trạng thái tài khoản.',
        'error',
      );
    },
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      adminApi.createUser({
        ...createForm,
        fullName: createForm.fullName.trim(),
        email: createForm.email.trim().toLowerCase(),
      }),
    onSuccess: (created) => {
      showToast(`Đã tạo tài khoản ${created.email} thành công.`, 'success');
      setCreateOpen(false);
      setCreateForm({
        fullName: '',
        email: '',
        password: '',
        role: 'learner',
        targetLevel: 'B1',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiError ? err.message : 'Không thể tạo tài khoản. Vui lòng kiểm tra thông tin.',
        'error',
      );
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ userId, password }: { userId: number; password: string }) =>
      adminApi.resetUserPassword(userId, password),
    onSuccess: (res) => {
      showToast(`Đã đặt lại mật khẩu cho ${res.email} và đăng xuất mọi phiên cũ.`, 'success');
      setResetTarget(null);
      setNewPassword('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'audit-logs'] });
    },
    onError: (err) => {
      showToast(
        err instanceof ApiError ? err.message : 'Không thể đặt lại mật khẩu.',
        'error',
      );
    },
  });

  async function copyToClipboard(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Đã sao chép mật khẩu vào clipboard.', 'success');
    } catch {
      showToast('Không thể sao chép tự động, vui lòng copy thủ công.', 'error');
    }
  }

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    createUserMutation.mutate();
  }

  function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    resetPasswordMutation.mutate({ userId: resetTarget.id, password: newPassword });
  }

  const items = usersQuery.data?.items ?? [];
  const totalPages = usersQuery.data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <img
            src="/icons/admin/svg/users-active.svg"
            alt=""
            aria-hidden="true"
            className="h-10 w-10 shrink-0 select-none"
            draggable={false}
          />
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-slate-900">
              Quản lý Học viên
            </h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Tìm kiếm, tạo tài khoản mới, cấp lại mật khẩu hoặc khóa/mở khóa tài khoản.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateForm({
              fullName: '',
              email: '',
              password: generateStrongPassword(),
              role: 'learner',
              targetLevel: 'B1',
            });
            setCreateOpen(true);
          }}
          className="duo-btn-orange inline-flex cursor-pointer items-center gap-2 self-start rounded-2xl px-4 py-2.5 text-xs font-extrabold sm:self-auto"
        >
          <UserPlus className="h-4 w-4" />
          <span>Tạo tài khoản</span>
        </button>
      </header>

      <section className="rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4">
        <div className="flex items-center gap-2.5 rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 focus-within:border-[#1CB0F6] focus-within:bg-white">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm kiếm học viên theo họ tên hoặc email..."
            aria-label="Tìm kiếm học viên"
            className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
      </section>

      {usersQuery.isError ? (
        <ErrorRetryBox
          message="Không thể tải danh sách học viên."
          onRetry={() => void usersQuery.refetch()}
        />
      ) : usersQuery.isLoading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy học viên phù hợp"
          description="Thử nhập từ khóa tên hoặc email khác."
        />
      ) : (
        <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-slate-200 bg-slate-100 text-xs font-extrabold uppercase tracking-wide text-slate-700">
                  <th className="px-5 py-3.5">Tài khoản</th>
                  <th className="px-5 py-3.5">Vai trò &amp; Mục tiêu</th>
                  <th className="px-5 py-3.5">Chuỗi ngày học</th>
                  <th className="px-5 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900">{row.fullName}</p>
                      <p className="text-xs text-slate-500">{row.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${
                            row.role === 'admin'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.role === 'admin' ? 'Admin' : 'Học viên'}
                        </span>
                        <CefrLevelBadge level={row.targetLevel} variant="mini" size="sm" />
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-700">
                        <Flame
                          className={`h-3.5 w-3.5 ${
                            row.currentStreak > 0 ? 'text-[#FF9600]' : 'text-slate-300'
                          }`}
                        />
                        <span>{row.currentStreak} ngày</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                          row.isActive
                            ? 'bg-emerald-100/80 text-emerald-800'
                            : 'bg-rose-100/80 text-rose-800'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            row.isActive ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        {row.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(row);
                            setNewPassword(generateStrongPassword());
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-100/75 px-3 py-1.5 text-xs font-extrabold text-violet-900 transition hover:bg-violet-200/80"
                        >
                          <img
                            src="/icons/admin-actions/icons/reset.svg"
                            alt=""
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 select-none"
                            draggable={false}
                          />
                          <span>Đặt lại mật khẩu</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingTarget(row)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                            row.isActive
                              ? 'border-rose-200 bg-rose-100/75 text-rose-900 hover:bg-rose-200/80'
                              : 'border-emerald-200 bg-emerald-100/80 text-emerald-900 hover:bg-emerald-200/80'
                          }`}
                        >
                          {row.isActive ? (
                            <>
                              <img
                                src="/icons/admin-actions/icons/lock.svg"
                                alt=""
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 select-none"
                                draggable={false}
                              />
                              <span>Khóa tài khoản</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              <span>Mở khóa</span>
                            </>
                          )}
                        </button>
                      </div>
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
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="cursor-pointer rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
              >
                Trang sau
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-200 bg-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/admin/svg/users-active.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0 select-none"
                  draggable={false}
                />
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Tạo tài khoản mới
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setCreateOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-b-[3px] border-[#D96500] bg-[#FF8C24] text-white shadow-xs transition hover:brightness-105 active:translate-y-px active:border-b-0"
              >
                <X className="h-5 w-5" strokeWidth={3.2} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-extrabold text-slate-700">Họ và tên *</label>
                <input
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="vd: Nguyễn Văn A"
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">Email *</label>
                <input
                  required
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="vd: sv02@vnua.edu.vn"
                  className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-slate-700">
                    Mật khẩu khởi tạo * (tối thiểu 8 ký tự, gồm chữ và số)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCreateForm((f) => ({ ...f, password: generateStrongPassword() }))
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-[#0284C7] hover:bg-sky-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Tạo ngẫu nhiên</span>
                  </button>
                </div>
                <div className="mt-1.5 flex gap-2">
                  <input
                    required
                    minLength={8}
                    value={createForm.password}
                    onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(createForm.password)}
                    title="Sao chép mật khẩu"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border border-slate-300 border-b-2 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Vai trò</label>
                  <select
                    value={createForm.role}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, role: e.target.value as UserRole }))
                    }
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  >
                    <option value="learner">Học viên</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700">Mục tiêu cấp độ</label>
                  <select
                    value={createForm.targetLevel}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, targetLevel: e.target.value as CefrLevel }))
                    }
                    className="mt-1.5 w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  >
                    {CEFR_LEVELS.map((lv) => (
                      <option key={lv} value={lv}>
                        {lv}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t-2 border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="cursor-pointer rounded-2xl border border-slate-300 border-b-2 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={createUserMutation.isPending}
                  className="duo-btn-orange cursor-pointer rounded-2xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-60"
                >
                  {createUserMutation.isPending ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b-2 border-slate-200 bg-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/icons/admin-actions/icons/reset.svg"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 select-none"
                  draggable={false}
                />
                <h2 className="font-heading text-lg font-extrabold text-slate-900">
                  Đặt lại mật khẩu
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setResetTarget(null)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-b-[3px] border-[#D96500] bg-[#FF8C24] text-white shadow-xs transition hover:brightness-105 active:translate-y-px active:border-b-0"
              >
                <X className="h-5 w-5" strokeWidth={3.2} />
              </button>
            </div>

            <form onSubmit={handleResetSubmit} className="space-y-4 p-6">
              <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950">
                <p className="font-extrabold">
                  Tài khoản: {resetTarget.fullName} ({resetTarget.email})
                </p>
                <p className="mt-1 font-medium text-amber-900">
                  Mọi phiên đăng nhập hiện tại của tài khoản này sẽ bị đăng xuất ngay sau khi đổi mật khẩu.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-extrabold text-slate-700">Mật khẩu mới *</label>
                  <button
                    type="button"
                    onClick={() => setNewPassword(generateStrongPassword())}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-extrabold text-[#0284C7] hover:bg-sky-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Tạo ngẫu nhiên</span>
                  </button>
                </div>
                <div className="mt-1.5 flex gap-2">
                  <input
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự, gồm chữ và số)"
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 outline-none focus:border-[#1CB0F6] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(newPassword)}
                    title="Sao chép mật khẩu"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-2xl border border-slate-300 border-b-2 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t-2 border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="cursor-pointer rounded-2xl border border-slate-300 border-b-2 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="duo-btn-orange cursor-pointer rounded-2xl px-5 py-2.5 text-xs font-extrabold disabled:opacity-60"
                >
                  {resetPasswordMutation.isPending ? 'Đang cập nhật...' : 'Xác nhận đặt lại'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingTarget)}
        title={
          pendingTarget?.isActive
            ? `Khóa tài khoản ${pendingTarget.fullName}?`
            : `Mở khóa tài khoản ${pendingTarget?.fullName ?? ''}?`
        }
        description={
          pendingTarget?.isActive
            ? `Học viên (${pendingTarget.email}) sẽ bị đăng xuất và không thể truy cập cho tới khi mở khóa. Lịch sử học tập vẫn được bảo toàn.`
            : `Học viên (${pendingTarget?.email ?? ''}) sẽ có thể đăng nhập lại bình thường.`
        }
        confirmLabel={pendingTarget?.isActive ? 'Xác nhận khóa' : 'Xác nhận mở khóa'}
        danger={Boolean(pendingTarget?.isActive)}
        loading={toggleStatusMutation.isPending}
        onCancel={() => setPendingTarget(null)}
        onConfirm={() => {
          if (!pendingTarget) return;
          toggleStatusMutation.mutate({
            userId: pendingTarget.id,
            isActive: !pendingTarget.isActive,
          });
        }}
      />
    </div>
  );
}
