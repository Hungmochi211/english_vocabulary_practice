import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  MessageCircle,
  MessageSquareWarning,
  Send,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { OPEN_SUPPORT_WIDGET_EVENT } from '@/components/layout/AccountMenu';
import { SUPPORT_EVENT, supportAdapter } from '@/services/adapters/support.adapter';
import { notificationsAdapter } from '@/services/adapters/notifications.adapter';
import { useToast } from '@/components/common/CommonUi';
import { CustomSelect } from '@/components/common/CustomSelect';
import type { SupportMessage } from '@/types/models';

type SupportView = 'menu' | 'chat' | 'feedback' | 'courses' | 'community';

export function FloatingSupportWidget() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [view, setView] = useState<SupportView>('menu');

  useEffect(() => {
    const handleExternalOpen = () => {
      setOpen(true);
      setView('menu');
    };
    window.addEventListener(OPEN_SUPPORT_WIDGET_EVENT, handleExternalOpen);
    return () => window.removeEventListener(OPEN_SUPPORT_WIDGET_EVENT, handleExternalOpen);
  }, []);

  const [messages, setMessages] = useState<SupportMessage[]>(() => supportAdapter.listMessages());
  const [chatInput, setChatInput] = useState('');

  useEffect(() => {
    const sync = () => setMessages(supportAdapter.listMessages());
    window.addEventListener(SUPPORT_EVENT, sync);
    return () => window.removeEventListener(SUPPORT_EVENT, sync);
  }, []);

  useEffect(() => {
    if (open) {
      void supportAdapter.syncMessagesFromServer();
    }
  }, [open, view]);

  const [category, setCategory] = useState('Góp ý tính năng');
  const [detail, setDetail] = useState('');
  const [ticketConfirmation, setTicketConfirmation] = useState<string | null>(null);

  async function handleSendChat(e: FormEvent) {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    await supportAdapter.sendMessage(text);
    setMessages(supportAdapter.listMessages());
  }

  async function handleSubmitFeedback(e: FormEvent) {
    e.preventDefault();
    if (!detail.trim()) return;
    const ticket = await supportAdapter.submitFeedback({
      category,
      email: user?.email ?? 'learner@lexitag.vn',
      detail: detail.trim(),
    });
    if (ticket.syncedToServer) {
      await notificationsAdapter.syncFromServer();
    } else {
      notificationsAdapter.push({
        title: `Đã tiếp nhận góp ý (${ticket.ticketId})`,
        body: `Cảm ơn bạn đã gửi "${category}". Đội ngũ QTV sẽ xem xét sớm nhất.`,
        icon: 'message',
        tone: 'purple',
        targetRoute: '/',
      });
    }
    setTicketConfirmation(`Đã tiếp nhận góp ý — Mã phiếu ${ticket.ticketId}.`);
    setDetail('');
    showToast(`Đã gửi góp ý thành công (${ticket.ticketId})`, 'success');
  }

  if (!open) return null;

  return (
    <div className="fixed right-5 bottom-5 z-40">
      <div
        role="dialog"
        aria-label="Hỗ trợ Quản trị viên"
        className="duo-scene-pop flex w-80 flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] bg-white shadow-2xl sm:w-96"
      >
          {/* Header */}
          <div className="flex items-center justify-between border-b-4 border-[#E07A00] bg-gradient-to-r from-[#FF9600] to-[#F97316] px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              {view !== 'menu' ? (
                <button
                  type="button"
                  aria-label="Quay lại menu hỗ trợ"
                  onClick={() => {
                    setView('menu');
                    setTicketConfirmation(null);
                  }}
                  className="cursor-pointer rounded-xl bg-white/20 p-1.5 text-white transition hover:bg-white/30"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ) : (
                <div className="rounded-xl bg-[#FFF7E6] p-1">
                  <img
                    src="/mascot/study/support.svg"
                    width={42}
                    height={42}
                    alt="Mèo Mimi hỗ trợ"
                    draggable={false}
                    className="h-[42px] w-[42px] select-none object-contain"
                  />
                </div>
              )}
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-white/85">
                  HỖ TRỢ QTV
                </p>
                <h2 className="font-heading text-base font-extrabold text-white">
                  Bạn cần hỗ trợ gì?
                </h2>
              </div>
            </div>
            <button
              type="button"
              aria-label="Đóng hộp hỗ trợ"
              onClick={() => setOpen(false)}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border-b-[3px] border-[#E2E8F0] bg-white text-[#FF7A00] shadow-xs transition hover:bg-amber-50 active:translate-y-px active:border-b-0"
            >
              <X className="h-5 w-5" strokeWidth={3.2} />
            </button>
          </div>

          {/* Body */}
          <div className="max-h-96 overflow-y-auto p-4">
            {view === 'menu' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setView('chat')}
                  className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-[#E5E5E5] border-b-4 bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#1CB0F6] hover:bg-sky-50/40 active:translate-y-0.5 active:border-b-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-b-4 border-[#1899D6] bg-[#1CB0F6] text-white">
                    <MessageCircle className="h-5 w-5 fill-white/25 stroke-[2.4]" />
                  </span>
                  <div>
                    <strong className="block text-sm font-extrabold text-slate-900">
                      Chat trực tiếp QTV
                    </strong>
                    <span className="text-xs font-medium text-slate-500">
                      Giải đáp nhanh về tài khoản &amp; học tập
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setView('feedback')}
                  className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-[#E5E5E5] border-b-4 bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#FF9600] hover:bg-amber-50/50 active:translate-y-0.5 active:border-b-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-b-4 border-[#E07A00] bg-[#FF9600] text-white">
                    <MessageSquareWarning className="h-5 w-5 fill-white/25 stroke-[2.4]" />
                  </span>
                  <div>
                    <strong className="block text-sm font-extrabold text-slate-900">
                      Góp ý / Báo lỗi
                    </strong>
                    <span className="text-xs font-medium text-slate-500">
                      Gửi đề xuất cải tiến hoặc báo lỗi hiển thị
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setView('courses')}
                  className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-[#E5E5E5] border-b-4 bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#58CC02] hover:bg-[#F2FFE5] active:translate-y-0.5 active:border-b-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-b-4 border-[#46A302] bg-[#58CC02] text-white">
                    <BookOpen className="h-5 w-5 fill-white/25 stroke-[2.4]" />
                  </span>
                  <div>
                    <strong className="block text-sm font-extrabold text-slate-900">
                      Tư vấn khóa học
                    </strong>
                    <span className="text-xs font-medium text-slate-500">
                      Gợi ý lộ trình A1–B2 phù hợp mục tiêu
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setView('community')}
                  className="group flex w-full cursor-pointer items-center gap-3.5 rounded-2xl border-2 border-[#E5E5E5] border-b-4 bg-white p-3.5 text-left transition hover:-translate-y-0.5 hover:border-[#CE82FF] hover:bg-purple-50/40 active:translate-y-0.5 active:border-b-2"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-b-4 border-[#A560E8] bg-[#CE82FF] text-white">
                    <Users className="h-5 w-5 fill-white/25 stroke-[2.4]" />
                  </span>
                  <div>
                    <strong className="block text-sm font-extrabold text-slate-900">
                      Cộng đồng học tập
                    </strong>
                    <span className="text-xs font-medium text-slate-500">
                      Kết nối nhóm học Oxford 3000 &amp; thi đua tuần
                    </span>
                  </div>
                </button>
              </div>
            )}

            {view === 'chat' && (
              <div className="space-y-3">
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-2xl px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
                        m.sender === 'me'
                          ? 'ml-8 bg-[#1CB0F6] font-bold text-white'
                          : 'mr-8 border-2 border-[#E5E5E5] bg-slate-50 text-slate-800'
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2 pt-1">
                  <input
                    type="text"
                    aria-label="Nhắn tin cho QTV"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Nhập tin nhắn..."
                    className="w-full min-w-0 rounded-xl border-2 border-slate-200 px-3.5 py-2 text-xs font-semibold outline-none focus:border-[#1CB0F6]"
                  />
                  <button
                    type="submit"
                    aria-label="Gửi tin nhắn hỗ trợ"
                    className="duo-btn-orange rounded-xl px-3.5 py-2 text-white"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}

            {view === 'feedback' && (
              <form onSubmit={handleSubmitFeedback} className="space-y-3">
                {ticketConfirmation && (
                  <p
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"
                  >
                    {ticketConfirmation}
                  </p>
                )}

                <div>
                  <label htmlFor="support-category" className="mb-1 block text-xs font-bold text-slate-700">
                    Danh mục
                  </label>
                  <CustomSelect
                    id="support-category"
                    ariaLabel="Danh mục góp ý"
                    value={category}
                    onChange={(val) => setCategory(val)}
                    options={[
                      { value: 'Góp ý tính năng', label: 'Góp ý tính năng' },
                      { value: 'Báo lỗi kỹ thuật', label: 'Báo lỗi kỹ thuật' },
                      { value: 'Sai sót từ vựng', label: 'Sai sót từ vựng' },
                    ]}
                    fullWidth
                  />
                </div>

                <div>
                  <label htmlFor="support-detail" className="mb-1 block text-xs font-bold text-slate-700">
                    Nội dung chi tiết
                  </label>
                  <textarea
                    id="support-detail"
                    rows={3}
                    value={detail}
                    onChange={(e) => setDetail(e.target.value)}
                    required
                    placeholder="Mô tả góp ý hoặc lỗi bạn gặp phải..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  className="duo-btn-orange w-full rounded-xl px-4 py-2.5 text-sm font-extrabold"
                >
                  Gửi góp ý
                </button>
              </form>
            )}

            {view === 'courses' && (
              <div className="space-y-3 text-xs text-slate-600">
                <p className="font-bold text-slate-900">Lộ trình đề xuất theo mục tiêu trình độ:</p>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong>A1–A2:</strong> 15 từ/ngày, tập trung Bước 1 Flashcard & Trắc nghiệm.
                  </li>
                  <li>
                    <strong>B1–B2:</strong> 20 từ/ngày, ưu tiên Gõ từ & Nghe chép chính tả.
                  </li>
                </ul>
                <Link
                  to="/courses"
                  onClick={() => setOpen(false)}
                  className="duo-btn-green inline-flex rounded-xl px-4 py-2 font-extrabold"
                >
                  Xem Lộ trình Khóa học
                </Link>
              </div>
            )}

            {view === 'community' && (
              <div className="space-y-3 text-xs text-slate-600">
                <p className="font-bold text-slate-900">Cộng đồng học tập LexiTag</p>
                <p>
                  Tham gia thi đua XP hằng tuần cùng nhóm học viên để duy trì chuỗi Streak và chia sẻ mẹo ghi nhớ Oxford 3000.
                </p>
                <Link
                  to="/leaderboard"
                  onClick={() => setOpen(false)}
                  className="duo-btn-orange inline-flex rounded-xl px-4 py-2 font-extrabold"
                >
                  Xem Bảng xếp hạng Tuần
                </Link>
              </div>
            )}
          </div>
        </div>
    </div>
  );
}