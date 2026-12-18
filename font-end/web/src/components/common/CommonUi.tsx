import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { DuoCloseIcon } from '@/components/common/DuoIcons';
import { MimiMascot } from '@/components/common/MimiMascot';

export function Skeleton({ className = 'h-5 w-full' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} />;
}

export function EmptyState({
  title,
  description,
  action,
  bare = false,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  bare?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        bare
          ? 'px-4 py-10'
          : 'rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white px-6 py-12'
      }`}
    >
      <div className="mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50">
        <img
          src="/icons/ui/word-count.svg"
          width={36}
          height={36}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="h-9 w-9 select-none object-contain"
        />
      </div>
      <h3 className="font-heading text-xl font-extrabold tracking-tight text-slate-900">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm font-semibold leading-relaxed text-slate-500">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorRetryBox({
  message = 'Không thể tải dữ liệu lúc này. Vui lòng thử lại.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-8 text-center"
    >
      <AlertCircle className="mb-2 h-8 w-8 text-rose-600" />
      <p className="text-sm font-semibold text-rose-800">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Thử lại</span>
        </button>
      ) : null}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="duo-scene-pop w-full max-w-md rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="duo-hero-float shrink-0 rounded-2xl bg-[#FFF7E6] p-1.5">
              <MimiMascot
                mood={danger ? 'retry' : 'cheer'}
                size={54}
                alt="Mèo Mimi"
              />
            </div>
            <h3 id="confirm-modal-title" className="font-heading text-xl font-extrabold text-slate-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Đóng hộp thoại"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-transform duration-100 hover:scale-105 active:scale-95"
          >
            <DuoCloseIcon size={30} />
          </button>
        </div>
        <p className="mt-3 text-sm font-medium leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="duo-btn-ghost rounded-2xl px-5 py-2.5 text-sm font-extrabold"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`cursor-pointer rounded-2xl px-5 py-2.5 text-sm font-extrabold text-white transition active:translate-y-0.5 disabled:opacity-60 ${
              danger
                ? 'border-b-4 border-[#DC2626] bg-[#FF4B4B] hover:brightness-105 active:border-b-2'
                : 'duo-btn-orange'
            }`}
          >
            {loading ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface ToastContextValue {
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  const showToast = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, message, tone }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
      timersRef.current = timersRef.current.filter((t) => t !== timer);
    }, 3000);
    timersRef.current.push(timer);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-5 bottom-20 z-50 flex max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
              toast.tone === 'error'
                ? 'bg-rose-600'
                : toast.tone === 'success'
                  ? 'bg-emerald-700'
                  : 'bg-slate-900'
            }`}
          >
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
