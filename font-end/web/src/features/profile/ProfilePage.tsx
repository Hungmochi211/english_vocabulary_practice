import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Cat,
  Check,
  ChevronRight,
  History,
  Pencil,
  Save,
} from 'lucide-react';
import { CatAvatarEditorModal } from '@/features/profile/CatAvatarEditorModal';
import { useAuth } from '@/app/AuthProvider';
import { usersApi } from '@/services/api/users.api';
import { authApi } from '@/services/api/auth.api';
import { statsApi } from '@/services/api/stats.api';
import { ApiError } from '@/services/api/httpClient';
import {
  formatRankBadgeLabel,
  leaderboardAdapter,
} from '@/services/adapters/leaderboard.adapter';
import { localAvatarAdapter } from '@/services/adapters/avatar.adapter';
import { useToast } from '@/components/common/CommonUi';
import { CustomSelect } from '@/components/common/CustomSelect';
import {
  DuoBoltIcon,
  DuoBookIcon,
  DuoClockIcon,
  DuoCloseIcon,
  DuoCrownIcon,
  DuoFlameIcon,
  DuoTargetIcon,
} from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';
import {
  GroupLeaderboardModal,
  QuickProfileModal,
} from '@/features/dashboard/WeeklyLeaderboard';
import { formatXp, getInitials } from '@/utils/formatters';
import type { CefrLevel, LeaderboardMember } from '@/types/models';

const DAILY_GOAL_STORAGE_KEY = 'lexitag:v1:daily-goal';
const PROFILE_THEME_STORAGE_KEY = 'lexitag:v1:profile-theme';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

type ProfileThemeId = 'indigo' | 'jade' | 'peach' | 'night';

const PROFILE_THEMES: Record<
  ProfileThemeId,
  {
    label: string;
    heroBg: string;
    accent: string;
    hillDark: string;
    hillLight: string;
  }
> = {
  indigo: {
    label: 'Indigo',
    heroBg: 'linear-gradient(111deg, #4533bf, #6250e5 57%, #8e7dff)',
    accent: '#5144d7',
    hillDark: '#3024A1',
    hillLight: '#C9C0FF',
  },
  jade: {
    label: 'Xanh ngọc',
    heroBg: 'linear-gradient(110deg, #00655f, #18a58f 57%, #29c7ab)',
    accent: '#00776c',
    hillDark: '#004d47',
    hillLight: '#8CF2DF',
  },
  peach: {
    label: 'Hoàng hôn',
    heroBg: 'linear-gradient(110deg, #b43859, #e56f54 57%, #ffae55)',
    accent: '#bd3951',
    hillDark: '#87223d',
    hillLight: '#FFD39E',
  },
  night: {
    label: 'Đêm sao',
    heroBg: 'linear-gradient(110deg, #111b42, #2b346e 57%, #494d99)',
    accent: '#4f46e5',
    hillDark: '#0a1029',
    hillLight: '#9EA4E8',
  },
};

const LEVEL_LABELS: Record<CefrLevel, string> = {
  A1: 'A1 — Cơ bản',
  A2: 'A2 — Sơ cấp',
  B1: 'B1 — Trung cấp',
  B2: 'B2 — Trung cao cấp',
};

function ShieldLockIcon({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      aria-hidden="true"
      className="shrink-0"
    >
      <path fill="#5135bd" d="M22 2Q31 7 40 8V20Q40 34 22 42Q4 34 4 20V8Q13 7 22 2" />
      <path fill="#8661fa" d="M22 2Q31 7 40 8V17Q40 31 22 39Q4 31 4 17V8Q13 7 22 2" />
      <path fill="#a78aff" d="M22 2V39Q4 31 4 17V8Q13 7 22 2" />
      <path fill="none" stroke="white" strokeWidth="3.5" d="M16 21V16a6 6 0 1 1 12 0v5" />
      <rect x="12" y="18" width="20" height="13" rx="4" fill="#ffba18" />
      <rect x="12" y="18" width="20" height="11" rx="4" fill="#ffe259" />
      <path stroke="#764022" strokeWidth="4" strokeLinecap="round" d="M22 23v2" />
    </svg>
  );
}

function ThemePreviewArt({ id }: { id: ProfileThemeId }) {
  if (id === 'indigo') {
    return (
      <svg viewBox="0 0 200 66" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-18 w-full rounded-xl">
        <defs>
          <linearGradient id="prof-indigo" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#4533bf" />
            <stop offset="1" stopColor="#9385ff" />
          </linearGradient>
        </defs>
        <rect width="200" height="66" fill="url(#prof-indigo)" />
        <g fill="white">
          <circle cx="32" cy="26" r="1.6" />
          <circle cx="155" cy="31" r="2" />
          <circle cx="83" cy="10" r="1" />
        </g>
        <path fill="white" d="M93 28l43-16-14 30-8-13 15-12-19 10-1 10-4-8Z" />
        <path d="M28 42Q57 2 72 24T49 32Q40 12 93 28" stroke="white" strokeDasharray="4 5" fill="none" />
        <path fill="white" opacity=".25" d="M0 42Q36 30 95 47T200 30V66H0Z" />
        <path fill="#4533bf" opacity=".65" d="M0 65Q40 41 95 55T200 43V66H0Z" />
      </svg>
    );
  }
  if (id === 'jade') {
    return (
      <svg viewBox="0 0 200 66" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-18 w-full rounded-xl">
        <defs>
          <linearGradient id="prof-jade" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#00655f" />
            <stop offset="1" stopColor="#29c7ab" />
          </linearGradient>
        </defs>
        <rect width="200" height="66" fill="url(#prof-jade)" />
        <circle fill="#fff4ae" cx="114" cy="23" r="14" />
        <path fill="#44cfac" d="M0 60L68 12 130 60Z" />
        <path fill="#e0fff4" d="M48 26L68 12 86 26 72 23 66 28 60 23Z" />
        <path fill="#008f82" d="M50 66L140 29 200 60Z" />
        <path fill="white" opacity=".25" d="M0 42Q36 30 95 47T200 30V66H0Z" />
        <path fill="#00655f" opacity=".65" d="M0 65Q40 41 95 55T200 43V66H0Z" />
      </svg>
    );
  }
  if (id === 'peach') {
    return (
      <svg viewBox="0 0 200 66" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-18 w-full rounded-xl">
        <defs>
          <linearGradient id="prof-peach" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#b43859" />
            <stop offset="1" stopColor="#ffae55" />
          </linearGradient>
        </defs>
        <rect width="200" height="66" fill="url(#prof-peach)" />
        <circle fill="#ffe68a" cx="100" cy="34" r="22" />
        <path stroke="#fff2bf" strokeWidth="3" strokeLinecap="round" d="M70 40h58M81 46h25M94 52h18" />
        <path fill="none" stroke="#833545" strokeWidth="2" d="M38 16q6 0 9 5 3-5 9-5M60 11q4 0 6 4 2-4 6-4" />
        <path fill="white" opacity=".25" d="M0 42Q36 30 95 47T200 30V66H0Z" />
        <path fill="#b43859" opacity=".65" d="M0 65Q40 41 95 55T200 43V66H0Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 66" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-18 w-full rounded-xl">
      <defs>
        <linearGradient id="prof-night" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#111b42" />
          <stop offset="1" stopColor="#494d99" />
        </linearGradient>
      </defs>
      <rect width="200" height="66" fill="url(#prof-night)" />
      <path fill="#ffe597" d="M110 8a18 18 0 1 0 21 21A19 19 0 0 1 110 8" />
      <path fill="#fff" d="M61 8l3 9 9 3-9 3-3 9-3-9-9-3 9-3Zm79 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
      <path fill="white" opacity=".25" d="M0 42Q36 30 95 47T200 30V66H0Z" />
      <path fill="#111b42" opacity=".65" d="M0 65Q40 41 95 55T200 43V66H0Z" />
    </svg>
  );
}

function readAvatarFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Dữ liệu ảnh không hợp lệ.'));
        return;
      }

      if (
        typeof document === 'undefined' ||
        typeof Image === 'undefined' ||
        /jsdom/i.test(navigator.userAgent)
      ) {
        resolve(rawDataUrl);
        return;
      }

      let settled = false;
      const done = (val: string) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const fallbackTimer = window.setTimeout(() => done(rawDataUrl), 400);

      const img = new Image();
      img.onload = () => {
        window.clearTimeout(fallbackTimer);
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx || !img.width || !img.height) {
            done(rawDataUrl);
            return;
          }
          const minEdge = Math.min(img.width, img.height);
          const sx = (img.width - minEdge) / 2;
          const sy = (img.height - minEdge) / 2;
          ctx.drawImage(img, sx, sy, minEdge, minEdge, 0, 0, size, size);
          done(canvas.toDataURL('image/jpeg', 0.86));
        } catch {
          done(rawDataUrl);
        }
      };
      img.onerror = () => {
        window.clearTimeout(fallbackTimer);
        done(rawDataUrl);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePage() {
  const { user, updateLocalUser, clearLocalSession } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [themeId, setThemeId] = useState<ProfileThemeId>(() => {
    try {
      const saved = window.localStorage.getItem(PROFILE_THEME_STORAGE_KEY) as ProfileThemeId | null;
      return saved && saved in PROFILE_THEMES ? saved : 'indigo';
    } catch {
      return 'indigo';
    }
  });

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    () => localAvatarAdapter.get(user?.id) ?? user?.avatarUrl ?? null,
  );
  const [processingAvatar, setProcessingAvatar] = useState(false);
  const [catEditorOpen, setCatEditorOpen] = useState(false);
  const [targetLevel, setTargetLevel] = useState<CefrLevel>(user?.targetLevel ?? 'B2');
  const [emailReminderEnabled, setEmailReminderEnabled] = useState(
    user?.emailReminderEnabled ?? true,
  );
  const dirtyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const [dailyGoalInput, setDailyGoalInput] = useState<string>(() => {
    try {
      const saved = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY));
      return String(saved >= 5 && saved <= 100 ? saved : 15);
    } catch {
      return '15';
    }
  });

  function clampDailyGoal(raw: string): number {
    const parsed = Math.round(Number(raw));
    if (!Number.isFinite(parsed) || raw.trim() === '') return 15;
    return Math.min(100, Math.max(5, parsed));
  }

  function handleSelectTheme(next: ProfileThemeId) {
    setThemeId(next);
    try {
      window.localStorage.setItem(PROFILE_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
  }

  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<LeaderboardMember | null>(null);

  const meQuery = useQuery({
    queryKey: ['users', 'me'],
    queryFn: () => usersApi.getMe(),
  });

  const overviewQuery = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
  });

  useEffect(() => {
    if (meQuery.data && !dirtyRef.current) {
      setFullName(meQuery.data.fullName);
      const localSaved = localAvatarAdapter.get(user?.id ?? meQuery.data.id);
      if (localSaved) {
        setAvatarUrl(localSaved);
      } else if (meQuery.data.avatarUrl) {
        setAvatarUrl(meQuery.data.avatarUrl);
      }
      setTargetLevel(meQuery.data.targetLevel);
      setEmailReminderEnabled(meQuery.data.emailReminderEnabled);
    }
  }, [meQuery.data, user?.id]);

  const leaderboardQuery = useQuery({
    queryKey: [
      'leaderboard',
      'weekly',
      user?.fullName,
      user?.avatarUrl,
      user?.targetLevel,
      overviewQuery.data?.totalXp ?? 0,
      overviewQuery.data?.currentStreak ?? 0,
    ],
    queryFn: () =>
      leaderboardAdapter.getWeeklyGroupLeaderboard({
        fullName: user?.fullName ?? 'Học viên',
        avatarUrl: user?.avatarUrl ?? null,
        targetLevel: user?.targetLevel ?? 'B2',
        totalXp: overviewQuery.data?.totalXp ?? 0,
        currentStreak: overviewQuery.data?.currentStreak ?? 0,
      }),
    enabled: Boolean(overviewQuery.data),
  });

  const myRank = leaderboardQuery.data?.find((m) => m.isCurrentUser)?.rank;

  const updateProfileMutation = useMutation({
    mutationFn: (override?: { emailReminderEnabled?: boolean }) =>
      usersApi.updateMe({
        fullName: fullName.trim() || user?.fullName || 'Học viên',
        targetLevel,
        emailReminderEnabled: override?.emailReminderEnabled ?? emailReminderEnabled,
      }),
    onSuccess: (updated) => {
      const clampedGoal = clampDailyGoal(dailyGoalInput);
      setDailyGoalInput(String(clampedGoal));
      try {
        window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(clampedGoal));
      } catch {
        // ignore
      }
      updateLocalUser({
        fullName: updated.fullName,
        targetLevel: updated.targetLevel,
        emailReminderEnabled: updated.emailReminderEnabled,
      });
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
      setProfileError(null);
      setProfileMessage('Đã cập nhật hồ sơ thành công!');
      showToast('Đã lưu thay đổi hồ sơ cá nhân.', 'success');
    },
    onError: (err) => {
      setProfileMessage(null);
      setProfileError(err instanceof ApiError ? err.message : 'Không thể cập nhật hồ sơ.');
    },
  });

  const removeAvatarMutation = useMutation({
    mutationFn: () => usersApi.updateMe({ avatarUrl: null }),
    onSuccess: () => {
      if (user?.id !== undefined) {
        localAvatarAdapter.remove(user.id);
      }
      setAvatarUrl(null);
      updateLocalUser({ avatarUrl: null });
      void queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
      setProfileError(null);
      showToast('Đã xóa ảnh đại diện.', 'info');
    },
    onError: (err) => {
      setProfileError(
        err instanceof ApiError ? err.message : 'Không thể xóa ảnh đại diện lúc này.',
      );
    },
  });

  const isAvatarPending = processingAvatar || removeAvatarMutation.isPending;

  async function handleAvatarFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setProfileError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP...).');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setProfileError('Ảnh đại diện vượt quá giới hạn 5 MB. Vui lòng chọn ảnh nhỏ hơn.');
      return;
    }

    setProcessingAvatar(true);
    try {
      dirtyRef.current = true;
      const dataUrl = await readAvatarFileAsDataUrl(file);
      if (user?.id !== undefined) {
        localAvatarAdapter.set(user.id, dataUrl);
      }
      setAvatarUrl(dataUrl);
      updateLocalUser({ avatarUrl: dataUrl });
      setProfileError(null);
      showToast('Đã cập nhật ảnh đại diện thành công!', 'success');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện.');
    } finally {
      setProcessingAvatar(false);
    }
  }

  function handleRemoveAvatar() {
    if (!avatarUrl && !user?.avatarUrl) return;
    dirtyRef.current = true;
    removeAvatarMutation.mutate();
  }

  const changePasswordMutation = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      showToast('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.', 'success');
      clearLocalSession();
      navigate('/login?reason=password_changed', { replace: true });
    },
    onError: (err) => {
      setPasswordError(
        err instanceof ApiError ? err.message : 'Không thể đổi mật khẩu lúc này.',
      );
    },
  });

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setProfileError('Họ và tên không được để trống.');
      return;
    }
    setProfileError(null);
    updateProfileMutation.mutate(undefined);
  }

  function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8 || newPassword.length > 72) {
      setPasswordError('Mật khẩu mới phải từ 8 đến 72 ký tự.');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError('Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới chưa khớp.');
      return;
    }
    changePasswordMutation.mutate();
  }

  function openEditModal(inputId?: string) {
    setEditModalOpen(true);
    if (inputId) {
      window.setTimeout(() => document.getElementById(inputId)?.focus(), 80);
    }
  }

  function openPasswordModal() {
    setPasswordModalOpen(true);
    window.setTimeout(() => document.getElementById('current-password')?.focus(), 80);
  }

  const displayName = user?.fullName || 'Học viên';
  const activeTheme = PROFILE_THEMES[themeId];
  const currentStreak = overviewQuery.data?.currentStreak ?? 0;
  const totalXp = overviewQuery.data?.totalXp ?? 0;
  const learnedWordsCount = overviewQuery.data?.learnedWordsCount ?? 0;

  return (
    <div className="w-full bg-white pb-6">
      <div className="mx-auto max-w-[1260px] space-y-5 px-4 pt-5 sm:px-6 lg:px-8">
        {/* Top Heading Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-heading text-3xl font-extrabold tracking-tight text-slate-900">
            Hồ sơ Cá nhân
          </h1>
          <Link
            to="/history"
            className="duo-btn-ghost inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold"
          >
            <History className="h-4.5 w-4.5 text-[#5144d7]" />
            <span>Xem lịch sử học tập</span>
          </Link>
        </div>

        {/* Unified Profile Card: Illustrated Sky Hero + 3-Col Inline Stats */}
        <section className="overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white">
          {/* Illustrated Sky Hero */}
          <div
            className="relative isolate flex flex-col items-start gap-6 overflow-hidden px-6 py-8 text-white sm:flex-row sm:items-center sm:px-10 sm:py-9"
            style={{ background: activeTheme.heroBg }}
          >
            {/* Illustrated Sky SVG Backdrop */}
            <svg
              viewBox="0 0 1160 230"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
            >
              <circle cx="951" cy="126" r="116" fill="#fff" opacity=".1" />
              <path
                fill={activeTheme.hillLight}
                opacity=".32"
                d="M515 230Q641 137 726 168T940 172Q1056 72 1160 104V230Z"
              />
              <path
                fill={activeTheme.hillDark}
                opacity=".32"
                d="M0 182Q112 133 238 218T600 210Q735 145 913 207Q1049 240 1160 138V230H0Z"
              />
              <path
                stroke="#ffffff"
                opacity=".35"
                strokeWidth="2"
                strokeDasharray="6 8"
                fill="none"
                d="M575 184Q796 183 748 101C702 38 658 170 842 58"
              />
              <path
                fill="#FFD756"
                d="M1085 43Q1089 64 1105 66Q1089 70 1085 90Q1082 70 1064 66Q1082 64 1085 43M807 130Q810 145 822 147Q810 148 807 163Q804 148 792 147Q804 145 807 130"
              />
              <path fill="white" d="M835 41L883 26L863 63L856 46Z" />
              <path fill="#B9ADFF" d="M856 46L883 26L851 50L853 58Z" />
              <g fill="white" opacity=".8">
                <circle cx="1031" cy="28" r="3" />
                <circle cx="1123" cy="117" r="4" />
                <circle cx="790" cy="69" r="4" />
                <circle cx="664" cy="116" r="3" />
              </g>
            </svg>

            {/* Circular Avatar + Camera Trigger */}
            <div className="relative h-28 w-28 shrink-0 sm:h-32 sm:w-32">
              <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-[5px] border-white bg-[#FFE4AD] font-heading text-3xl font-extrabold text-[#4838b5] shadow-md">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span>{getInitials(displayName)}</span>
                )}
              </div>
              <button
                type="button"
                disabled={isAvatarPending}
                aria-label="Đổi ảnh đại diện"
                onClick={() => openEditModal()}
                className="absolute right-0 bottom-0 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#4e43cb] shadow-md transition hover:scale-105 active:scale-95 disabled:opacity-60"
              >
                <Camera className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Name, Badges & Edit CTA */}
            <div className="relative z-10 min-w-0 flex-1 space-y-3">
              <h2 className="truncate font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {displayName}
              </h2>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center rounded-full border border-white/40 bg-white/20 px-3.5 py-1 text-xs font-extrabold text-white">
                  Mục tiêu {user?.targetLevel ?? 'B2'}
                </span>

                {myRank && (
                  <button
                    type="button"
                    onClick={() => setLeaderboardOpen(true)}
                    title="Xem bảng xếp hạng nhóm tuần này"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FFF3CC] px-3.5 py-1 text-xs font-extrabold text-[#8A4901] shadow-xs transition hover:scale-[1.03]"
                  >
                    <DuoCrownIcon size={17} />
                    <span>{formatRankBadgeLabel(myRank)}</span>
                  </button>
                )}
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => openEditModal('profile-fullname')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border-b-4 border-slate-200 bg-white px-5 py-2.5 text-sm font-extrabold shadow-sm transition hover:-translate-y-0.5 active:translate-y-0.5 active:border-b-2"
                  style={{ color: activeTheme.accent }}
                >
                  <Pencil className="h-4 w-4" />
                  <span>Chỉnh sửa hồ sơ</span>
                </button>
              </div>
            </div>

            {/* Animated Mimi Trophy Mascot */}
            <div className="duo-hero-float pointer-events-none hidden shrink-0 md:block">
              <MimiMascot mood="trophy" size={172} alt="Mèo Mimi nâng cúp" />
            </div>
          </div>

          {/* 3-Column Inline Stats Strip */}
          <div className="grid grid-cols-3 divide-x-2 divide-slate-100 py-5">
            <div className="flex flex-col items-center justify-center gap-2 px-3 text-center sm:flex-row sm:gap-4 sm:px-6 sm:text-left">
              <DuoFlameIcon size={44} />
              <div>
                <p className="text-xs font-bold text-slate-500 sm:text-sm">Chuỗi ngày học</p>
                <p className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {currentStreak}
                  <span className="ml-1 text-sm font-bold text-slate-500">ngày</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-2 px-3 text-center sm:flex-row sm:gap-4 sm:px-6 sm:text-left">
              <DuoBoltIcon size={44} />
              <div>
                <p className="text-xs font-bold text-slate-500 sm:text-sm">Tổng điểm</p>
                <p className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {formatXp(totalXp)}
                  <span className="ml-1 text-sm font-bold text-slate-500">XP</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center gap-2 px-3 text-center sm:flex-row sm:gap-4 sm:px-6 sm:text-left">
              <DuoBookIcon size={44} />
              <div>
                <p className="text-xs font-bold text-slate-500 sm:text-sm">Từ đã thuộc</p>
                <p className="font-heading text-2xl font-extrabold text-slate-900 sm:text-3xl">
                  {formatXp(learnedWordsCount)}
                  <span className="ml-1 text-sm font-bold text-slate-500">từ</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Row 2: Theme Picker (Left 7 cols) + Quick Goals & Settings (Right 5 cols) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Illustrated 2x2 Theme Picker */}
          <section className="flex flex-col rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 lg:col-span-7">
            <h2 className="font-heading text-xl font-extrabold text-slate-900">
              Chủ đề giao diện
            </h2>
            <p className="mt-1 text-sm font-medium text-slate-500">
              Chọn một chủ đề để áp dụng ngay cho bìa hồ sơ của bạn.
            </p>

            <div className="mt-4 grid flex-1 grid-cols-2 gap-3.5">
              {(Object.keys(PROFILE_THEMES) as ProfileThemeId[]).map((id) => {
                const item = PROFILE_THEMES[id];
                const active = themeId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectTheme(id)}
                    className={`flex cursor-pointer flex-col rounded-2xl border-2 p-2 text-left transition hover:-translate-y-0.5 ${
                      active
                        ? 'border-[#5144d7] bg-[#5144d7]/5'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <ThemePreviewArt id={id} />
                    <span className="flex w-full items-center justify-between px-1.5 pt-2.5 pb-1 text-sm font-extrabold text-slate-800">
                      <span>{item.label}</span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          active
                            ? 'border-[#5144d7] bg-[#5144d7] text-white'
                            : 'border-slate-200 bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Mục tiêu & cài đặt (Settings List from profile-preview) */}
          <section className="flex flex-col rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 lg:col-span-5">
            <h2 className="font-heading text-xl font-extrabold text-slate-900">
              Mục tiêu &amp; cài đặt
            </h2>

            <div className="mt-2 flex flex-1 flex-col divide-y-2 divide-slate-100">
              <button
                type="button"
                onClick={() => openEditModal('profile-cefr')}
                className="flex w-full cursor-pointer items-center gap-3.5 py-4 text-left transition hover:opacity-85"
              >
                <DuoTargetIcon size={38} />
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-extrabold text-slate-900">
                    Mục tiêu trình độ
                  </strong>
                  <span className="text-xs font-semibold text-slate-500">
                    {LEVEL_LABELS[targetLevel]}
                  </span>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => openEditModal('profile-goal')}
                className="flex w-full cursor-pointer items-center gap-3.5 py-4 text-left transition hover:opacity-85"
              >
                <DuoBookIcon size={38} />
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-extrabold text-slate-900">
                    Mục tiêu mỗi ngày
                  </strong>
                  <span className="text-xs font-semibold text-slate-500">
                    {clampDailyGoal(dailyGoalInput)} từ / ngày
                  </span>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={emailReminderEnabled}
                onClick={() => {
                  const next = !emailReminderEnabled;
                  dirtyRef.current = true;
                  setEmailReminderEnabled(next);
                  updateProfileMutation.mutate({ emailReminderEnabled: next });
                }}
                className="flex w-full cursor-pointer items-center gap-3.5 py-4 text-left transition hover:opacity-85"
              >
                <DuoClockIcon size={38} />
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-extrabold text-slate-900">
                    Nhắc ôn qua email
                  </strong>
                  <span className="text-xs font-semibold text-slate-500">
                    {emailReminderEnabled ? '20:00 mỗi ngày' : 'Đang tắt'}
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    emailReminderEnabled ? 'bg-[#0fb89b]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                      emailReminderEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={openPasswordModal}
                className="flex w-full cursor-pointer items-center gap-3.5 py-4 text-left transition hover:opacity-85"
              >
                <ShieldLockIcon size={38} />
                <div className="min-w-0 flex-1">
                  <strong className="block text-sm font-extrabold text-slate-900">
                    Bảo mật
                  </strong>
                  <span className="text-xs font-semibold text-slate-500">
                    Cập nhật mật khẩu tài khoản
                  </span>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-400" />
              </button>
            </div>
          </section>
        </div>

        {/* Edit Profile Modal (visually hidden until opened via "Chỉnh sửa hồ sơ" / settings rows) */}
        <div
          role={editModalOpen ? 'dialog' : undefined}
          aria-modal={editModalOpen ? true : undefined}
          aria-labelledby={editModalOpen ? 'edit-profile-modal-title' : undefined}
          onClick={(e) => {
            if (editModalOpen && e.target === e.currentTarget) setEditModalOpen(false);
          }}
          className={
            editModalOpen
              ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs'
              : 'sr-only'
          }
        >
          <form
            onSubmit={handleSaveProfile}
            className="duo-scene-pop w-full max-w-lg space-y-5 rounded-3xl border-2 border-[#E5E5E5] bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="edit-profile-modal-title"
                className="font-heading text-xl font-extrabold text-slate-900"
              >
                Chỉnh sửa thông tin
              </h2>
              <button
                type="button"
                aria-label="Đóng chỉnh sửa hồ sơ"
                onClick={() => setEditModalOpen(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform duration-100 hover:scale-105 active:scale-95"
              >
                <DuoCloseIcon size={30} />
              </button>
            </div>

            {/* Avatar Upload & Remove Row */}
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-slate-100 bg-slate-50/70 p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#FFE4AD] font-heading text-xl font-extrabold text-[#4838b5] shadow-xs">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`Ảnh đại diện của ${displayName}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{getInitials(displayName)}</span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate font-heading text-base font-extrabold text-slate-900">
                  {displayName}
                </p>
                <p className="truncate text-xs font-medium text-slate-500">{user?.email}</p>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    aria-label="Chọn ảnh đại diện"
                    onChange={(e) => void handleAvatarFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isAvatarPending}
                    onClick={() => setCatEditorOpen(true)}
                    className="duo-btn-orange inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-50"
                  >
                    <Cat className="h-4 w-4" />
                    <span>Tạo mèo Mimi</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAvatarPending}
                    onClick={() => fileInputRef.current?.click()}
                    className="duo-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4 text-slate-700" />
                    <span>{processingAvatar ? 'Đang xử lý...' : 'Tải ảnh lên'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isAvatarPending || !avatarUrl}
                    onClick={handleRemoveAvatar}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-rose-200 bg-white px-3.5 py-2 text-xs font-extrabold text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span>Xóa ảnh</span>
                  </button>
                </div>
              </div>
            </div>

            {profileMessage && (
              <p
                role="status"
                className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-800"
              >
                {profileMessage}
              </p>
            )}
            {profileError && (
              <p
                role="alert"
                className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-800"
              >
                {profileError}
              </p>
            )}

            <div>
              <label htmlFor="profile-fullname" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                Họ và tên
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setFullName(e.target.value);
                }}
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#5144d7]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-cefr" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  Mục tiêu trình độ
                </label>
                <CustomSelect
                  id="profile-cefr"
                  ariaLabel="Mục tiêu trình độ"
                  value={targetLevel}
                  onChange={(val) => {
                    dirtyRef.current = true;
                    setTargetLevel(val as CefrLevel);
                  }}
                  options={[
                    { value: 'A1', label: 'A1 — Cơ bản' },
                    { value: 'A2', label: 'A2 — Sơ cấp' },
                    { value: 'B1', label: 'B1 — Trung cấp' },
                    { value: 'B2', label: 'B2 — Trung cao cấp' },
                  ]}
                  size="md"
                  fullWidth
                />
              </div>
              <div>
                <label htmlFor="profile-goal" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                  Mục tiêu từ / ngày
                </label>
                <input
                  id="profile-goal"
                  type="number"
                  min={5}
                  max={100}
                  value={dailyGoalInput}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setDailyGoalInput(e.target.value);
                  }}
                  onBlur={() => setDailyGoalInput(String(clampDailyGoal(dailyGoalInput)))}
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#5144d7]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="duo-btn-ghost rounded-2xl px-5 py-2.5 text-sm font-extrabold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={updateProfileMutation.isPending}
                className="duo-btn-orange inline-flex items-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-extrabold disabled:opacity-60"
              >
                <Save className="h-4.5 w-4.5" />
                <span>
                  {updateProfileMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi hồ sơ'}
                </span>
              </button>
            </div>
          </form>
        </div>

        {/* Change Password Modal (visually hidden until opened via "Bảo mật") */}
        <div
          role={passwordModalOpen ? 'dialog' : undefined}
          aria-modal={passwordModalOpen ? true : undefined}
          aria-labelledby={passwordModalOpen ? 'password-modal-title' : undefined}
          onClick={(e) => {
            if (passwordModalOpen && e.target === e.currentTarget) setPasswordModalOpen(false);
          }}
          className={
            passwordModalOpen
              ? 'fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs'
              : 'sr-only'
          }
        >
          <form
            onSubmit={handleChangePassword}
            className="duo-scene-pop w-full max-w-md space-y-4 rounded-3xl border-2 border-[#E5E5E5] bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldLockIcon size={34} />
                <h2
                  id="password-modal-title"
                  className="font-heading text-xl font-extrabold text-slate-900"
                >
                  Bảo mật &amp; Đổi mật khẩu
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp bảo mật"
                onClick={() => setPasswordModalOpen(false)}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform duration-100 hover:scale-105 active:scale-95"
              >
                <DuoCloseIcon size={30} />
              </button>
            </div>

            <p className="text-xs font-medium leading-relaxed text-slate-500">
              Khi đổi mật khẩu thành công, bạn sẽ cần đăng nhập lại trên mọi thiết bị.
            </p>

            {passwordError && (
              <p
                role="alert"
                className="rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-800"
              >
                {passwordError}
              </p>
            )}

            <div>
              <label htmlFor="current-password" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                Mật khẩu hiện tại
              </label>
              <input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6]"
              />
            </div>

            <div>
              <label htmlFor="new-password" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                Mật khẩu mới
              </label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6]"
              />
            </div>

            <div>
              <label htmlFor="confirm-new-password" className="mb-1.5 block text-xs font-extrabold text-slate-700">
                Xác nhận mật khẩu mới
              </label>
              <input
                id="confirm-new-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-[#1CB0F6]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPasswordModalOpen(false)}
                className="duo-btn-ghost rounded-2xl px-5 py-2.5 text-sm font-extrabold"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="duo-btn-blue inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-2.5 text-sm font-extrabold disabled:opacity-60"
              >
                <span>{changePasswordMutation.isPending ? 'Đang cập nhật...' : 'Đổi mật khẩu'}</span>
              </button>
            </div>
          </form>
        </div>

        <GroupLeaderboardModal
          open={leaderboardOpen}
          loading={leaderboardQuery.isLoading}
          error={leaderboardQuery.isError}
          members={leaderboardQuery.data ?? []}
          onRetry={() => void leaderboardQuery.refetch()}
          onSelectMember={(member) => setSelectedMember(member)}
          onClose={() => setLeaderboardOpen(false)}
        />

        <QuickProfileModal
          member={selectedMember}
          onClose={() => setSelectedMember(null)}
        />

        <CatAvatarEditorModal
          open={catEditorOpen}
          onClose={() => setCatEditorOpen(false)}
          onSave={(dataUrl) => {
            if (user?.id !== undefined) {
              localAvatarAdapter.set(user.id, dataUrl);
            }
            setAvatarUrl(dataUrl);
            updateLocalUser({ avatarUrl: dataUrl });
            setCatEditorOpen(false);
            showToast('Đã lưu avatar Mèo Mimi thành công!', 'success');
          }}
        />
      </div>
    </div>
  );
}
