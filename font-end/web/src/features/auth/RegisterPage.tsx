import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '@/app/AuthProvider';
import { ApiError } from '@/services/api/httpClient';

const registerSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Vui lòng nhập họ và tên.').max(100, 'Họ tên tối đa 100 ký tự.'),
    email: z.string().trim().email('Vui lòng nhập địa chỉ email hợp lệ.').max(255, 'Email tối đa 255 ký tự.'),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có tối thiểu 8 ký tự.')
      .max(72, 'Mật khẩu tối đa 72 ký tự.')
      .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
        message: 'Mật khẩu phải chứa ít nhất 1 chữ cái và 1 chữ số.',
      }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = registerSchema.safeParse({ fullName, email, password, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Thông tin đăng ký chưa hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Không thể tạo tài khoản lúc này. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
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
          {/* Left: Hero Signup Illustration */}
          <div className="hidden flex-col items-center text-center lg:col-span-6 lg:flex">
            <div className="duo-hero-float w-full max-w-[440px]">
              <img
                src="/mascot/lexitag-signup-flight.png"
                alt="Mèo Mimi và các bạn bắt đầu hành trình LexiTag"
                draggable={false}
                className="h-auto w-full select-none object-contain"
              />
            </div>
            <p className="mt-3 max-w-sm font-heading text-2xl font-extrabold leading-snug tracking-tight text-slate-800">
              Bắt đầu hành trình chinh phục Oxford 3000 cùng Mèo Mimi!
            </p>
          </div>

          {/* Right: Clean Frameless Duolingo Register Form */}
          <div className="duo-scene-pop mx-auto w-full max-w-[400px] lg:col-span-6">
            <div className="mb-4 flex justify-center lg:hidden">
              <img
                src="/mascot/lexitag-signup-flight.png"
                alt="Mèo Mimi và các bạn bắt đầu hành trình LexiTag"
                draggable={false}
                className="h-44 w-auto select-none object-contain"
              />
            </div>
            <h1 className="mb-6 text-center font-heading text-3xl font-extrabold tracking-tight text-slate-900">
              Tạo tài khoản<span className="sr-only"> LexiTag</span>
            </h1>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div>
                <label htmlFor="reg-name" className="sr-only">
                  Họ và tên
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Họ và tên"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#58CC02] focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="reg-email" className="sr-only">
                  Email tài khoản
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email tài khoản"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#58CC02] focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="reg-password" className="sr-only">
                  Mật khẩu (tối thiểu 8 ký tự)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu (tối thiểu 8 ký tự)"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#58CC02] focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="reg-confirm" className="sr-only">
                  Xác nhận mật khẩu
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Xác nhận mật khẩu"
                  className="w-full rounded-2xl border-2 border-[#E5E5E5] bg-[#F7F7F7] px-4 py-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#58CC02] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="duo-btn-green mt-2 flex w-full items-center justify-center rounded-2xl px-4 py-3.5 text-sm font-extrabold uppercase tracking-wider disabled:opacity-60"
              >
                <span>{submitting ? 'Đang tạo tài khoản...' : 'Đăng ký'}</span>
              </button>
            </form>

            <p className="mt-6 text-center text-sm font-semibold text-slate-500">
              Đã có tài khoản?{' '}
              <Link to="/login" className="font-extrabold text-[#1CB0F6] hover:underline">
                Đăng nhập
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
