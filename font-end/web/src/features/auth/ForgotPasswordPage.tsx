import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { authApi } from '@/services/api/auth.api';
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

const forgotSchema = z.object({
  email: z.string().trim().email('Vui lòng nhập địa chỉ email hợp lệ.').max(255, 'Email tối đa 255 ký tự.'),
});

const resetSchema = z
  .object({
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số.'),
    newPassword: z
      .string()
      .min(8, 'Mật khẩu mới phải có tối thiểu 8 ký tự.')
      .max(72, 'Mật khẩu mới tối đa 72 ký tự.')
      .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
        message: 'Mật khẩu mới phải chứa ít nhất 1 chữ cái và 1 chữ số.',
      }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export function ForgotPasswordPage() {
  const { loginWithGoogle } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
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
      setSubmittingGoogle(true);
      try {
        await loginWithGoogle(idToken);
        navigate('/', { replace: true });
      } catch (err) {
        if (err instanceof ApiError) {
          setServerError(err.message);
        } else {
          setServerError('Đăng nhập Google thất bại. Vui lòng thử lại.');
        }
      } finally {
        setSubmittingGoogle(false);
      }
    },
    [loginWithGoogle, navigate],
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

  async function handleRequestOtp(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    setServerError(null);
    setInfoMessage(null);

    const parsed = forgotSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message || 'Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: parsed.data.email });
      setEmail(parsed.data.email);
      setStep('verify');
      setInfoMessage(
        res?.message ||
          `Mã OTP 6 chữ số đã được gửi tới ${parsed.data.email} (hiệu lực 10 phút).`,
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Không thể gửi mã OTP lúc này. Vui lòng thử lại sau ít phút.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendOtp() {
    if (submitting || !email.trim()) return;
    setFieldError(null);
    setServerError(null);
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setOtp('');
      setInfoMessage(
        res?.message || `Đã gửi lại mã OTP 6 chữ số mới tới ${email.trim()} (hiệu lực 10 phút).`,
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Không thể gửi lại mã OTP lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    setFieldError(null);
    setServerError(null);
    setInfoMessage(null);

    const parsed = resetSchema.safeParse({ otp, newPassword, confirmPassword });
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message || 'Thông tin đặt lại mật khẩu chưa hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        email: email.trim(),
        otp: parsed.data.otp,
        newPassword: parsed.data.newPassword,
      });
      navigate('/login?reason=password_reset', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Không thể đặt lại mật khẩu lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setFieldError(null);
    setServerError(null);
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
          {/* Left: Hero Forgot Password Illustration */}
          <div className="hidden flex-col items-center text-center lg:col-span-6 lg:flex">
            <div className="duo-hero-float w-full max-w-[440px]">
              <img
                src="/mascot/lexitag-forgot-password.png"
                alt="Mèo Mimi hỗ trợ khôi phục mật khẩu"
                draggable={false}
                className="h-auto w-full select-none object-contain"
              />
            </div>
            <p className="mt-3 max-w-sm font-heading text-2xl font-extrabold leading-snug tracking-tight text-slate-800">
              Đừng lo, Mimi giúp bạn lấy lại tài khoản ngay!
            </p>
          </div>

          {/* Right: Clean Frameless Duolingo Recovery Form */}
          <div className="duo-scene-pop mx-auto w-full max-w-[400px] lg:col-span-6">
            <div className="mb-4 flex justify-center lg:hidden">
              <img
                src="/mascot/lexitag-forgot-password.png"
                alt="Mèo Mimi hỗ trợ khôi phục mật khẩu"
                draggable={false}
                className="h-44 w-auto select-none object-contain"
              />
            </div>
            <h1 className="text-center font-heading text-3xl font-extrabold tracking-tight text-slate-900">
              Quên mật khẩu
            </h1>
            <p className="mt-2 mb-6 text-center text-sm font-semibold text-slate-500">
              {step === 'request'
                ? 'Nhập email để nhận mã OTP 6 chữ số'
                : `Nhập mã OTP gửi tới ${email}`}
            </p>

            {infoMessage && !fieldError && !serverError && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{infoMessage}</span>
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

            {step === 'request' ? (
              <form onSubmit={(e) => void handleRequestOtp(e)} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="forgot-email" className="sr-only">
                    Email tài khoản đã đăng ký
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email tài khoản đã đăng ký"
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || submittingGoogle}
                  className="duo-btn-orange mt-2 flex w-full items-center justify-center rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
                >
                  <span>{submitting ? 'Đang gửi mã OTP...' : 'Gửi mã OTP khôi phục'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3.5" noValidate>
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="reset-otp" className="text-xs font-extrabold text-slate-700">
                      Mã OTP 6 chữ số
                    </label>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleResendOtp()}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-extrabold text-[#1CB0F6] hover:underline disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Gửi lại mã</span>
                    </button>
                  </div>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Nhập 6 chữ số (VD: 482910)"
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 font-mono text-base font-bold tracking-widest text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="reset-new-password" className="sr-only">
                    Mật khẩu mới
                  </label>
                  <input
                    id="reset-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mật khẩu mới (tối thiểu 8 ký tự)"
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="reset-confirm-password" className="sr-only">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    id="reset-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Xác nhận mật khẩu mới"
                    className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#1CB0F6] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="duo-btn-blue mt-2 flex w-full items-center justify-center rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
                >
                  <span>{submitting ? 'Đang cập nhật mật khẩu...' : 'Xác nhận đặt lại mật khẩu'}</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setStep('request');
                    setOtp('');
                    setFieldError(null);
                    setServerError(null);
                    setInfoMessage(null);
                  }}
                  className="w-full cursor-pointer text-center text-xs font-bold text-slate-500 hover:text-slate-800"
                >
                  Nhập lại địa chỉ email khác
                </button>
              </form>
            )}

            <div className="my-5 flex items-center gap-3 text-xs font-extrabold tracking-wider text-slate-400">
              <div className="h-0.5 flex-1 bg-[#E5E5E5]" />
              <span>HOẶC</span>
              <div className="h-0.5 flex-1 bg-[#E5E5E5]" />
            </div>

            <div className="relative overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => void handleGoogleLogin()}
                disabled={submitting || submittingGoogle}
                className="duo-btn-ghost flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wide disabled:opacity-60"
              >
                <GoogleLogoIcon />
                <span>{submittingGoogle ? 'Đang đăng nhập...' : 'Đăng nhập bằng Google'}</span>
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
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 font-extrabold text-[#1CB0F6] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Quay lại đăng nhập</span>
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
