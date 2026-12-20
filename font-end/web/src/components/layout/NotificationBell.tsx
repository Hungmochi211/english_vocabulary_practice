import { useEffect, useRef, useState } from 'react';
import { playSfx } from '@/services/audio/soundEffects';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, Trash2 } from 'lucide-react';
import { DuoBellIcon } from '@/components/common/DuoIcons';
import { useNavigationGuard } from '@/components/layout/NavigationGuardContext';
import {
  NOTIFICATIONS_EVENT,
  notificationsAdapter,
} from '@/services/adapters/notifications.adapter';
import type { NotificationItem } from '@/types/models';

const TONE_DOT: Record<NotificationItem['tone'], string> = {
  amber: 'bg-amber-500',
  green: 'bg-emerald-500',
  blue: 'bg-sky-500',
  purple: 'bg-indigo-500',
};

export function NotificationBell({ placement = 'down' }: { placement?: 'down' | 'up' }) {
  const navigate = useNavigate();
  const { requestNavigation } = useNavigationGuard();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [items, setItems] = useState<NotificationItem[]>(() => notificationsAdapter.list());

  useEffect(() => {
    const sync = () => setItems(notificationsAdapter.list());
    window.addEventListener(NOTIFICATIONS_EVENT, sync);
    void notificationsAdapter.syncFromServer();
    return () => window.removeEventListener(NOTIFICATIONS_EVENT, sync);
  }, []);

  useEffect(() => {
    if (open) {
      void notificationsAdapter.syncFromServer();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const unreadCount = items.filter((item) => !item.read).length;
  const prevUnreadRef = useRef<number>(unreadCount);

  useEffect(() => {
    if (unreadCount > prevUnreadRef.current) {
      playSfx('notify');
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount]);

  const visibleItems = tab === 'unread' ? items.filter((item) => !item.read) : items;

  function handleOpenItem(item: NotificationItem) {
    setItems(notificationsAdapter.markRead(item.id));
    setOpen(false);
    if (item.targetRoute) {
      requestNavigation(() => navigate(item.targetRoute!));
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Thông báo"
        title="Thông báo"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border-2 border-[#E5E5E5] border-b-[3px] bg-white transition hover:border-[#FFC800] hover:bg-amber-50 active:translate-y-0.5 active:border-b-2"
      >
        <DuoBellIcon size={21} />
        {unreadCount > 0 && (
          <span
            data-testid="notif-unread-dot"
            aria-label={`${unreadCount} thông báo chưa đọc`}
            className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[#FF4B4B] px-1 text-[10px] font-extrabold text-white shadow-xs"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Trung tâm thông báo"
          className={`duo-scene-pop absolute z-50 w-80 overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white shadow-2xl sm:w-96 ${
            placement === 'up' ? 'bottom-full left-0 mb-2' : 'right-0 mt-2'
          }`}
        >
          <div className="flex items-center justify-between border-b-2 border-slate-100 bg-amber-50/70 px-4 py-3.5">
            <div className="flex items-center gap-2">
              <DuoBellIcon size={18} />
              <h2 className="font-heading text-base font-extrabold text-slate-900">
                Thông báo ({unreadCount} mới)
              </h2>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => setItems(notificationsAdapter.markAllRead())}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-extrabold text-[#1899D6] hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Đánh dấu đã đọc tất cả</span>
              </button>
            )}
          </div>

          <div className="flex gap-1.5 border-b-2 border-slate-100 px-4 py-2.5">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === 'all' ? 'bg-[#FF9600] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('unread')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === 'unread' ? 'bg-[#FF9600] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {visibleItems.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm font-medium text-slate-500">
                {tab === 'unread' ? 'Bạn đã đọc hết mọi thông báo.' : 'Chưa có thông báo nào.'}
              </p>
            ) : (
              visibleItems.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start gap-3 px-4 py-3.5 transition hover:bg-slate-50 ${
                    item.read ? 'bg-white' : 'bg-amber-50/45'
                  }`}
                >
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[item.tone]}`} />
                  <button
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="text-sm font-extrabold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-xs font-medium text-slate-600">{item.body}</p>
                  </button>
                  <button
                    type="button"
                    aria-label="Xóa thông báo"
                    onClick={() => setItems(notificationsAdapter.remove(item.id))}
                    className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}