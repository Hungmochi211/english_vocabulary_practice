import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/AuthProvider';
import { useTheme } from '@/app/ThemeProvider';
import { ApiError } from '@/services/api/httpClient';
import { loadGoogleIdentityApi } from '@/utils/googleIdentity';

function GoogleLogoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96Z" />
    </svg>
  );
}

const loginSchema = z.object({
  email: z.string().trim().email('Vui lòng nhập địa chỉ email hợp lệ.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

function getSafeRedirectPath(raw: string | null): string {
  if (!raw) return '/';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

function getReasonNotice(reason: string | null): { tone: 'error' | 'info'; message: string } | null {
  if (reason === 'expired') {
    return { tone: 'error', message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
  }
  if (reason === 'disabled') {
    return {
      tone: 'error',
      message: 'Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ Quản trị viên.',
    };
  }
  if (reason === 'password_changed') {
    return {
      tone: 'info',
      message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.',
    };
  }
  if (reason === 'password_reset') {
    return {
      tone: 'info',
      message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới của bạn.',
    };
  }
  return null;
}

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const redirectTo = getSafeRedirectPath(params.get('redirect'));
  const reasonNotice = getReasonNotice(params.get('reason'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(
    reasonNotice?.tone === 'error' ? reasonNotice.message : null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const googleButtonContainerRef = useRef<HTMLDivElement | null>(null);
  const isTestMode = import.meta.env?.MODE === 'test';
  const allowDemoGoogleFallback = isTestMode || import.meta.env?.VITE_ENABLE_MSW === 'true';
  const googleClientId = isTestMode
    ? ''
    : ((import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();

  const handleGoogleCredential = useCallback(
    async (idToken: string) => {
      setFieldError(null);
      setServerError(null);
      setSubmitting(true);
      try {
        await loginWithGoogle(idToken);
        navigate(redirectTo, { replace: true });
      } catch (err) {
        if (err instanceof ApiError) {
          setServerError(err.message);
        } else {
          setServerError('Đăng nhập Google thất bại. Vui lòng thử lại.');
        }
      } finally {
        setSubmitting(false);
      }
    },
    [loginWithGoogle, navigate, redirectTo],
  );

  useEffect(() => {
    if (!googleClientId) {
      setGisReady(false);
      return;
    }

    let cancelled = false;
    loadGoogleIdentityApi()
      .then((gsi) => {
        if (cancelled) return;
        gsi.initialize({
          client_id: googleClientId,
          callback: (response) => {
            if (response.credential) {
              void handleGoogleCredential(response.credential);
            } else {
              setServerError('Không nhận được mã xác thực từ Google. Vui lòng thử lại.');
            }
          },
        });
        if (googleButtonContainerRef.current) {
          const containerWidth = Math.max(
            220,
            Math.min(360, Math.floor(googleButtonContainerRef.current.clientWidth || 300)),
          );
          googleButtonContainerRef.current.innerHTML = '';
          gsi.renderButton(googleButtonContainerRef.current, {
            theme: isDark ? 'filled_black' : 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            width: containerWidth,
            locale: 'vi',
          });
          setGisReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setGisReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, handleGoogleCredential, isDark]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    setServerError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message || 'Thông tin chưa hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await login(parsed.data);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Không thể đăng nhập lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    if (googleClientId) {
      try {
        const gsi = await loadGoogleIdentityApi();
        gsi.prompt();
      } catch {
        setServerError('Không thể tải Google Sign-In SDK. Vui lòng kiểm tra kết nối mạng.');
      }
      return;
    }
    if (allowDemoGoogleFallback) {
      await handleGoogleCredential('demo-google-id-token');
      return;
    }
    setServerError('Đăng nhập Google chưa được cấu hình. Vui lòng đăng nhập bằng email và mật khẩu.');
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Minimalist Top Brand Header */}
      <header className="mx-auto flex h-20 w-full max-w-6xl items-center px-5 sm:px-8">
        <Link to="/login" className="inline-flex items-center">
          <img
            src="/icons/logo/lexitag.svg"
            alt="LexiTag"
            draggable={false}
            className="h-11 w-auto select-none object-contain"
          />
        </Link>
      </header>

      {/* Main Centered Duolingo 2-Column Stage */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 pb-12 sm:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left: Hero Paper-Plane Illustration */}
          <div className="hidden flex-col items-center text-center lg:col-span-6 lg:flex">
            <div className="duo-hero-float w-full max-w-[440px]">
              <img
                src="/mascot/lexitag-login-flight.png"
                alt="Mèo Mimi và các bạn bay cùng máy bay giấy LexiTag"
                draggable={false}
                className="h-auto w-full select-none object-contain"
              />
            </div>
            <p className="mt-3 max-w-sm font-heading text-2xl font-extrabold leading-snug tracking-tight text-slate-800">
              Cách học từ vựng miễn phí, vui nhộn và hiệu quả!
            </p>
          </div>

          {/* Right: Clean Centered Duolingo Login Form */}
          <div className="duo-scene-pop mx-auto w-full max-w-[400px] lg:col-span-6">
            {/* Compact Hero on Mobile */}
            <div className="mb-4 flex justify-center lg:hidden">
              <img
                src="/mascot/lexitag-login-flight.png"
                alt="Mèo Mimi và các bạn bay cùng máy bay giấy LexiTag"
                draggable={false}
                className="h-44 w-auto select-none object-contain"
              />
            </div>

            <h1 className="mb-6 text-center font-heading text-3xl font-extrabold tracking-tight text-slate-900">
              Đăng nhập<span className="sr-only"> — LexiTag Learning Lab</span>
            </h1>

            {reasonNotice?.tone === 'info' && !fieldError && !serverError && (
              <div
                role="status"
                className="mb-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800"
              >
                {reasonNotice.message}
              </div>
            )}

            {(fieldError || serverError) && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
              >
                {fieldError || serverError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="login-email" className="sr-only">
                  Email tài khoản
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email tài khoản"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                />
              </div>

              <div className="relative">
                <label htmlFor="login-password" className="sr-only">
                  Mật khẩu
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] py-3.5 pr-32 pl-4 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                />
                <Link
                  to="/forgot-password"
                  className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-extrabold uppercase tracking-wide text-slate-400 transition hover:text-[#1CB0F6]"
                >
                  Quên mật khẩu?
                </Link>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="duo-btn-orange mt-2 flex w-full items-center justify-center rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
              >
                <span>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              </button>
            </form>

            <div className="my-5 flex items-center gap-3 text-xs font-extrabold tracking-wider text-slate-400">
              <div className="h-0.5 flex-1 bg-[#E5E5E5]" />
              <span>HOẶC</span>
              <div className="h-0.5 flex-1 bg-[#E5E5E5]" />
            </div>

            <div className="relative overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting}
                className="duo-btn-ghost flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wide disabled:opacity-60"
              >
                <GoogleLogoIcon />
                <span>Đăng nhập bằng Google</span>
              </button>

              {googleClientId && (
                <div
                  ref={googleButtonContainerRef}
                  aria-hidden="true"
                  className={
                    gisReady
                      ? 'absolute inset-0 flex cursor-pointer items-center justify-center opacity-[0.001]'
                      : 'pointer-events-none absolute inset-0 opacity-0'
                  }
                />
              )}
            </div>

            <p className="mt-6 text-center text-sm font-semibold text-slate-500">
              Chưa có tài khoản?{' '}
              <Link to="/register" className="font-extrabold text-[#1CB0F6] hover:underline">
                Đăng ký ngay
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
