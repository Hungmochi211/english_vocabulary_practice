import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronUp,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { statsApi } from '@/services/api/stats.api';
import { formatXp, getInitials } from '@/utils/formatters';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { LogoutModal } from '@/features/auth/LogoutModal';
import { NotificationBell } from '@/components/layout/NotificationBell';
import {
  NavigationGuardProvider,
  useNavigationGuard,
} from '@/components/layout/NavigationGuardContext';
import { OPEN_SUPPORT_WIDGET_EVENT } from '@/components/layout/AccountMenu';
import { FloatingSupportWidget } from '@/components/support/FloatingSupportWidget';
import { DuoBoltIcon, DuoFlameIcon } from '@/components/common/DuoIcons';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ', iconSrc: '/icons/nav/home.svg', end: true },
  { to: '/courses', label: 'Khóa học', iconSrc: '/icons/nav/courses.svg' },
  { to: '/review', label: 'Ôn tập', iconSrc: '/icons/nav/review.svg' },
  { to: '/leaderboard', label: 'Bảng xếp hạng', iconSrc: '/icons/nav/ranking.svg' },
  { to: '/dictionary', label: 'Tra từ', iconSrc: '/icons/nav/dictionary.svg' },
  { to: '/ai-chat', label: 'Trợ lý AI', iconSrc: '/icons/nav/assistant.svg' },
  { to: '/history', label: 'Lịch sử', iconSrc: '/icons/nav/history.svg' },
];

const ADMIN_NAV_ITEMS = [
  {
    to: '/admin',
    label: 'Tổng quan & Báo cáo',
    iconSrc: '/icons/admin/svg/dashboard.svg',
    activeIconSrc: '/icons/admin/svg/dashboard-active.svg',
    end: true,
  },
  {
    to: '/admin/content',
    label: 'Từ vựng & Bài học',
    iconSrc: '/icons/admin/svg/content.svg',
    activeIconSrc: '/icons/admin/svg/content-active.svg',
    end: false,
  },
  {
    to: '/admin/users',
    label: 'Quản lý Học viên',
    iconSrc: '/icons/admin/svg/users.svg',
    activeIconSrc: '/icons/admin/svg/users-active.svg',
    end: false,
  },
  {
    to: '/admin/support',
    label: 'Hỗ trợ & Góp ý',
    iconSrc: '/icons/admin/svg/support.svg',
    activeIconSrc: '/icons/admin/svg/support-active.svg',
    end: false,
  },
  {
    to: '/admin/audit-logs',
    label: 'Nhật ký Kiểm toán',
    iconSrc: '/icons/admin/svg/audit.svg',
    activeIconSrc: '/icons/admin/svg/audit-active.svg',
    end: false,
  },
];

const FULL_BLEED_PATHS = new Set([
  '/',
  '/courses',
  '/review',
  '/review/pos-cloze',
  '/leaderboard',
  '/dictionary',
  '/ai-chat',
  '/history',
]);

export function AppShell() {
  return (
    <NavigationGuardProvider>
      <AppShellLayout />
    </NavigationGuardProvider>
  );
}

function AppShellLayout() {
  const { user, isAdmin, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { requestNavigation } = useNavigationGuard();
  const navigate = useNavigate();
  const location = useLocation();
  const isFullBleedPage = FULL_BLEED_PATHS.has(location.pathname);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (!accountOpen) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [accountOpen]);

  const { data: overview } = useQuery({
    queryKey: ['stats', 'overview'],
    queryFn: () => statsApi.getOverview(),
    enabled: !isAdmin,
  });

  function handleGuardedNavigate(to: string) {
    if (location.pathname === to) return;
    requestNavigation(() => navigate(to));
  }

  function handleNavLinkClick(e: ReactMouseEvent<HTMLAnchorElement>, to: string) {
    setDrawerOpen(false);
    // Allow browser default for new-tab / modifier clicks
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    if (location.pathname === to) {
      return;
    }
    e.preventDefault();
    requestNavigation(() => navigate(to));
  }

  useKeyboardShortcuts({
    onQuickSearch: () => {
      if (isAdmin) return;
      requestNavigation(() => {
        navigate('/dictionary');
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      });
    },
    onEscape: () => {
      setDrawerOpen(false);
      setAccountOpen(false);
      setLogoutOpen(false);
    },
  });

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    const target = q ? `/dictionary?q=${encodeURIComponent(q)}` : '/dictionary';
    requestNavigation(() => navigate(target));
  }

  async function handleConfirmLogout() {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
      setLogoutOpen(false);
    }
  }

  const displayName = user?.fullName || 'Học viên';
  const initials = getInitials(displayName);
  const streakDays = overview?.currentStreak ?? 0;
  const totalXp = overview?.totalXp ?? 0;

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r-2 border-[#E5E5E5] bg-white px-4 py-5 transition-transform lg:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-6 flex items-center justify-between border-b-2 border-slate-100 pb-4">
          <button
            type="button"
            onClick={() => {
              setDrawerOpen(false);
              handleGuardedNavigate(isAdmin ? '/admin' : '/');
            }}
            className="flex cursor-pointer items-center gap-2.5 text-left"
          >
            <img
              src="/mascot/orange/orange-logo.svg"
              width={44}
              height={44}
              alt="Logo Mèo Mimi LexiTag"
              draggable={false}
              className="h-11 w-11 shrink-0 select-none object-contain"
            />
            <div className="flex flex-col items-start">
              <strong className="block font-heading text-2xl font-extrabold leading-none tracking-tight text-[#FF9600]">
                LexiTag
              </strong>
              {isAdmin && (
                <img
                  src="/icons/admin/svg/admin.svg"
                  alt="Admin"
                  draggable={false}
                  className="mt-1 h-[18px] w-auto select-none"
                />
              )}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Đóng menu"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label={isAdmin ? 'Điều hướng quản trị' : 'Điều hướng chính'} className="flex flex-1 flex-col gap-1.5">
          {isAdmin ? (
            <>
              <p className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Khu vực quản lý
              </p>
              {ADMIN_NAV_ITEMS.map(({ to, label, iconSrc, activeIconSrc, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={(e) => handleNavLinkClick(e, to)}
                  className={({ isActive }) =>
                    `group flex items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-[15px] font-extrabold transition ${
                      isActive
                        ? 'border-2 border-[#FFC800] bg-[#FFFBEB] text-[#B45309]'
                        : 'border-2 border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <img
                        src={isActive ? activeIconSrc : iconSrc}
                        alt=""
                        aria-hidden="true"
                        width={28}
                        height={28}
                        draggable={false}
                        className="h-7 w-7 shrink-0 select-none object-contain transition-transform duration-150 group-hover:scale-110"
                      />
                      <span>{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </>
          ) : (
            <>
              {NAV_ITEMS.map(({ to, label, iconSrc, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={(e) => handleNavLinkClick(e, to)}
                  className={({ isActive }) =>
                    `group flex items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-[15px] font-extrabold transition ${
                      isActive
                        ? 'border-2 border-[#84D8FF] bg-[#DDF4FF] text-[#1899D6]'
                        : 'border-2 border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <img
                    src={iconSrc}
                    alt=""
                    aria-hidden="true"
                    width={28}
                    height={28}
                    draggable={false}
                    className="h-7 w-7 shrink-0 select-none object-contain transition-transform duration-150 group-hover:scale-110"
                  />
                  <span>{label}</span>
                </NavLink>
              ))}

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  window.dispatchEvent(new CustomEvent(OPEN_SUPPORT_WIDGET_EVENT));
                }}
                className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-transparent px-3.5 py-2.5 text-left text-[15px] font-extrabold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <img
                  src={isDark ? '/icons/nav/support-dark.svg' : '/icons/nav/support.svg'}
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={28}
                  draggable={false}
                  className="h-7 w-7 shrink-0 select-none object-contain transition-transform duration-150 group-hover:scale-110"
                />
                <span>Hỗ trợ</span>
              </button>
            </>
          )}
        </nav>

        {/* Compact 90px Integrated Profile + Stats + Notification Footer */}
        <div ref={accountMenuRef} className="relative mt-auto border-t-2 border-slate-100 pt-3">
          {/* Upward Popover Menu when clicking user name/avatar */}
          {accountOpen && (
            <div
              role="menu"
              aria-label="Menu tài khoản"
              className="duo-scene-pop absolute right-0 bottom-full left-0 z-50 mb-2 overflow-hidden rounded-2xl border-2 border-[#E5E5E5] bg-white p-2 shadow-xl"
            >
              {user?.email && (
                <p className="truncate border-b border-slate-100 px-3.5 pt-1 pb-2 text-[11px] font-bold text-slate-400">
                  {user.email}
                </p>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  setDrawerOpen(false);
                  handleGuardedNavigate('/profile');
                }}
                className="flex w-full cursor-pointer items-center rounded-xl px-3.5 py-2.5 text-left text-sm font-extrabold text-slate-800 transition hover:bg-slate-100"
              >
                Trang cá nhân
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  window.dispatchEvent(new CustomEvent(OPEN_SUPPORT_WIDGET_EVENT));
                }}
                className="sr-only"
              >
                Hỗ trợ &amp; Góp ý
              </button>

              {isAdmin && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountOpen(false);
                    setDrawerOpen(false);
                    handleGuardedNavigate('/admin');
                  }}
                  className="flex w-full cursor-pointer items-center rounded-xl px-3.5 py-2.5 text-left text-sm font-extrabold text-amber-700 transition hover:bg-amber-50"
                >
                  Quản trị hệ thống
                </button>
              )}

              <div role="separator" className="my-1.5 border-t border-slate-100" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountOpen(false);
                  setLogoutOpen(true);
                }}
                className="flex w-full cursor-pointer items-center rounded-xl px-3.5 py-2.5 text-left text-sm font-extrabold text-rose-600 transition hover:bg-rose-50"
              >
                Đăng xuất
              </button>
            </div>
          )}

          {/* Row 1: Avatar + Name + Level + Chevron Trigger */}
          <button
            type="button"
            aria-label="Mở menu tài khoản"
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            onClick={() => setAccountOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-1.5 py-1.5 text-left transition hover:bg-slate-100/80"
          >
            <div className="relative shrink-0">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#1E293B] font-heading text-sm font-extrabold text-white">
                {user?.avatarUrl ? (
                  <img src={user.avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-[#10B981]"
              />
            </div>

            <div className="min-w-0 flex-1">
              <strong className="block truncate text-sm font-extrabold text-slate-900">
                {displayName}
              </strong>
              <span className="flex items-center gap-1 truncate text-xs font-bold text-slate-500">
                {isAdmin ? (
                  <>
                    <img
                      src="/icons/admin/svg/shield.svg"
                      alt=""
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 select-none"
                    />
                    <span>Quản trị viên</span>
                  </>
                ) : (
                  `Học viên · ${user?.targetLevel || 'B2'}`
                )}
              </span>
            </div>

            <ChevronUp
              className={`h-4.5 w-4.5 shrink-0 text-slate-400 transition-transform duration-200 ${
                accountOpen ? 'rotate-180 text-slate-700' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {/* Row 2: Always-visible Streak, XP, and Notification Bell (learner only) */}
          {!isAdmin && (
            <div className="mt-1.5 flex items-center justify-between gap-2 px-1.5">
              <div className="flex items-center gap-3">
                <span
                  title="Chuỗi ngày học liên tiếp"
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#B45309]"
                >
                  <DuoFlameIcon size={17} />
                  <span>{streakDays} ngày</span>
                </span>

                <span
                  title="Tổng điểm XP tích lũy"
                  data-testid="topbar-xp"
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800"
                >
                  <DuoBoltIcon size={17} />
                  <span>{formatXp(totalXp)} XP</span>
                </span>
              </div>

              <NotificationBell placement="up" />
            </div>
          )}

          {/* Screen-reader / keyboard quick actions */}
          <div className="sr-only">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            >
              {isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            </button>
            <button type="button" onClick={() => setLogoutOpen(true)}>
              Đăng xuất
            </button>
          </div>
        </div>
      </aside>

      {/* Keyboard-accessible Quick Search (Ctrl+K) without redundant topbar clutter */}
      <form onSubmit={handleQuickSearch} role="search" className="sr-only">
        <input
          ref={searchInputRef}
          type="search"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Tra nhanh từ vựng, chủ đề... (Ctrl+K)"
          aria-label="Tra nhanh từ vựng"
        />
      </form>

      {/* Main Column — Full-Height Duolingo Canvas (No Desktop Topbar) */}
      <div className="lg:pl-64">
        {/* Mobile-only compact header for opening Sidebar drawer */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b-2 border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Mở menu"
            className="rounded-xl border-2 border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
          >
            <Menu className="h-5 w-5" />
          </button>
          <strong className="font-heading text-lg font-extrabold text-slate-900">LexiTag</strong>
          <div className="w-9" aria-hidden="true" />
        </header>

        <main
          className={
            isFullBleedPage
              ? 'min-h-screen w-full'
              : 'mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8'
          }
        >
          <Outlet />
        </main>
      </div>

      <LogoutModal
        open={logoutOpen}
        userName={displayName}
        loading={loggingOut}
        onConfirm={handleConfirmLogout}
        onCancel={() => setLogoutOpen(false)}
      />

      {!isAdmin && <FloatingSupportWidget />}
    </div>
  );
}