import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import {
  AlertCircle,
  ChevronRight,
  GripVertical,
  Loader2,
  MessageSquarePlus,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import { aiTutorAdapter } from '@/services/adapters/aiTutor.adapter';
import { ApiError } from '@/services/api/httpClient';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import { playSfx } from '@/services/audio/soundEffects';
import type { AiConversation, AiQuotaStatus } from '@/types/models';

export const OPEN_AI_SIDE_PANEL_EVENT = 'lexitag:open-ai-side-panel';

const PANEL_WIDTH_STORAGE_KEY = 'lexitag:v1:ai-side-panel-width';
const DEFAULT_PANEL_WIDTH = 400;
const MIN_PANEL_WIDTH = 320;
const MAX_PANEL_WIDTH = 720;

function loadSavedPanelWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_PANEL_WIDTH;
  const raw = Number(window.localStorage.getItem(PANEL_WIDTH_STORAGE_KEY));
  if (Number.isFinite(raw) && raw >= MIN_PANEL_WIDTH && raw <= MAX_PANEL_WIDTH) {
    return raw;
  }
  return DEFAULT_PANEL_WIDTH;
}

const DEFAULT_SUGGESTIONS = [
  'Giải thích ngắn gọn từ tôi đang gặp',
  'Phân biệt từ đồng nghĩa hay nhầm',
  'Cho 2 câu ví dụ thực tế dễ nhớ',
  'Tạo nhanh 5 câu trắc nghiệm mức B1',
];

function renderCompactMarkdown(content: string) {
  return content.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <span key={idx} className="block h-1.5" />;

    const isBullet = /^[-*•]\s+/.test(trimmed);
    const body = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
    const parts = body.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);

    const rendered = parts.map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return (
          <strong key={pIdx} className="font-extrabold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        return (
          <code
            key={pIdx}
            className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-[12px] font-bold text-slate-800"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return <span key={pIdx}>{part}</span>;
    });

    if (isBullet) {
      return (
        <div key={idx} className="flex items-start gap-2 pl-0.5">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1CB0F6]" />
          <span className="min-w-0 flex-1">{rendered}</span>
        </div>
      );
    }

    return (
      <p key={idx} className="leading-relaxed">
        {rendered}
      </p>
    );
  });
}

export interface AiSidePanelProps {
  /** If true, renders docked in a flex layout on desktop (like VS Code right sidebar); if false, overlays fixed on right */
  docked?: boolean;
  /** Optional contextual quick prompts (e.g. current practice word or question) */
  contextHints?: string[];
}

export function AiSidePanel({ docked = true, contextHints }: AiSidePanelProps) {
  const { play } = useVocabularyAudio();
  const [open, setOpen] = useState(false);
  const [panelWidth, setPanelWidth] = useState<number>(loadSavedPanelWidth);
  const [resizing, setResizing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [quota, setQuota] = useState<AiQuotaStatus | null>(null);
  const [draft, setDraft] = useState('');

  const loadedRef = useRef(false);
  const prevOpenRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? conversations[0] ?? null;

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!wasOpen && open) {
      playSfx('mimi');
    }
  }, [open]);

  useEffect(() => {
    const onOpenEvent = (ev: Event) => {
      setOpen(true);
      const custom = ev as CustomEvent<{ prompt?: string }>;
      if (custom.detail?.prompt) {
        setDraft(custom.detail.prompt);
      }
    };
    window.addEventListener(OPEN_AI_SIDE_PANEL_EVENT, onOpenEvent);
    return () => window.removeEventListener(OPEN_AI_SIDE_PANEL_EVENT, onOpenEvent);
  }, []);

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => inputRef.current?.focus(), 80);
    if (loadedRef.current) return;
    loadedRef.current = true;

    let active = true;
    async function bootstrap() {
      setLoading(true);
      setError(null);
      try {
        const [list, q] = await Promise.all([
          aiTutorAdapter.listConversations(),
          aiTutorAdapter.getQuota(),
        ]);
        if (!active) return;
        setConversations(list);
        setActiveId(list[0]?.id ?? null);
        setQuota(q);
      } catch (err) {
        if (!active) return;
        loadedRef.current = false;
        setError(err instanceof ApiError ? err.message : 'Chưa kết nối được Trợ lý AI.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, activeConversation?.messages.length, sending]);

  async function handleSelectConversation(id: string) {
    setActiveId(id);
    const existing = conversations.find((c) => c.id === id);
    if (existing && existing.messages.length > 0) return;
    try {
      const detail = await aiTutorAdapter.getConversation(id);
      setConversations((prev) => prev.map((c) => (c.id === id ? detail : c)));
    } catch {
      // ignore transient load failure
    }
  }

  async function handleNewConversation() {
    if (sending) return;
    setError(null);
    try {
      const created = await aiTutorAdapter.createConversation();
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tạo được cuộc trò chuyện mới.');
    }
  }

  async function sendPromptText(rawText: string) {
    const clean = rawText.trim();
    if (!clean || sending) return;

    setSending(true);
    setError(null);
    setDraft('');

    try {
      let targetId = activeConversation?.id;
      if (!targetId) {
        const created = await aiTutorAdapter.createConversation();
        setConversations((prev) => [created, ...prev]);
        setActiveId(created.id);
        targetId = created.id;
      }

      // Optimistic user bubble
      const tempUserMsg = {
        id: `temp-${Date.now()}`,
        role: 'user' as const,
        content: clean,
        detectedWords: [],
        wordCards: [],
        toolsUsed: [],
        createdAt: new Date().toISOString(),
      };
      setConversations((prev) =>
        prev.map((c) =>
          c.id === targetId ? { ...c, messages: [...c.messages, tempUserMsg] } : c,
        ),
      );

      const reply = await aiTutorAdapter.sendMessage(targetId, clean);
      playSfx('reply');
      setConversations((prev) =>
        prev.map((c) => (c.id === reply.conversation.id ? reply.conversation : c)),
      );
      setActiveId(reply.conversation.id);
      if (reply.quota) {
        setQuota(reply.quota);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Trợ lý AI tạm bận, thử lại sau nhé.');
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendPromptText(draft);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendPromptText(draft);
    }
  }

  function handleResizeMouseDown(e: ReactMouseEvent<HTMLDivElement>) {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startWidth = panelWidth;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startX - moveEvent.clientX;
      const maxAllowed = Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, window.innerWidth - 120));
      const next = Math.min(maxAllowed, Math.max(MIN_PANEL_WIDTH, startWidth + delta));
      setPanelWidth(next);
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      const delta = startX - upEvent.clientX;
      const maxAllowed = Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, window.innerWidth - 120));
      const finalWidth = Math.min(maxAllowed, Math.max(MIN_PANEL_WIDTH, startWidth + delta));
      setPanelWidth(finalWidth);
      setResizing(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      try {
        window.localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(Math.round(finalWidth)));
      } catch {
        // ignore storage quota
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  const suggestions = contextHints && contextHints.length > 0 ? contextHints : DEFAULT_SUGGESTIONS;

  if (!open) {
    return (
      <button
        type="button"
        data-no-click-sfx
        onClick={() => setOpen(true)}
        aria-label="Mở bảng Hỏi Mimi AI"
        title="Hỏi Mimi AI"
        className="group fixed top-16 right-0 z-40 translate-x-[90px] cursor-pointer rounded-l-2xl bg-transparent p-0 transition-transform duration-200 ease-out hover:-translate-x-2 focus-visible:-translate-x-2"
      >
        <img
          src="/icons/hub/ask-mimi.svg?v=2"
          alt="Hỏi Mimi"
          width={136}
          height={48}
          draggable={false}
          className="h-12 w-auto select-none drop-shadow-md transition group-hover:drop-shadow-lg"
        />
      </button>
    );
  }

  const panelClasses = docked
    ? 'fixed inset-y-0 right-0 z-40 flex h-dvh max-w-[92vw] flex-col border-l border-slate-200 bg-white shadow-2xl lg:relative lg:z-20 lg:shrink-0 lg:shadow-none'
    : 'fixed inset-y-0 right-0 z-40 flex h-dvh max-w-[92vw] flex-col border-l border-slate-200 bg-white shadow-2xl';

  return (
    <aside
      aria-label="Bảng Hỏi Mimi AI"
      className={panelClasses}
      style={{ width: `${panelWidth}px` }}
    >
      {/* VS Code-style Draggable Left Resize Sash */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Kéo để thay đổi chiều rộng khung Trợ lý AI"
        title="Kéo trái/phải để co giãn (nhấp đúp để đặt lại)"
        onMouseDown={handleResizeMouseDown}
        onDoubleClick={() => {
          setPanelWidth(DEFAULT_PANEL_WIDTH);
          try {
            window.localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(DEFAULT_PANEL_WIDTH));
          } catch {
            // ignore
          }
        }}
        className={`group absolute inset-y-0 -left-1.5 z-50 flex w-3 cursor-col-resize items-center justify-center select-none ${
          resizing ? 'bg-[#1CB0F6]/20' : 'hover:bg-[#1CB0F6]/15'
        }`}
      >
        <span
          className={`h-full w-0.5 transition-colors ${
            resizing ? 'bg-[#1CB0F6]' : 'bg-transparent group-hover:bg-[#1CB0F6]'
          }`}
        />
        <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full border border-slate-200 bg-white px-0.5 py-1.5 text-slate-400 opacity-0 shadow-xs transition group-hover:opacity-100">
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      </div>

      {/* VS Code-style Secondary Sidebar Header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#F0F9FF] px-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/icons/hub/mimi-ai.svg?v=2"
            alt=""
            aria-hidden="true"
            width={34}
            height={34}
            draggable={false}
            className="h-8.5 w-8.5 shrink-0 select-none object-contain"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-heading text-sm font-extrabold text-slate-900">
                Hỏi Mimi
              </span>
              {quota && (
                <span className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-700">
                  {quota.dailyRemaining}/{quota.dailyLimit}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] font-semibold text-slate-500">
              Trợ lý từ vựng LexiTag
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void handleNewConversation()}
            title="Cuộc trò chuyện mới"
            aria-label="Cuộc trò chuyện mới"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Thu gọn bảng AI"
            aria-label="Đóng bảng Trợ lý AI"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            <ChevronRight className="hidden h-4 w-4 lg:block" />
            <X className="h-4 w-4 lg:hidden" />
          </button>
        </div>
      </div>

      {/* Conversation Picker Bar */}
      {conversations.length > 1 && (
        <div className="border-b border-slate-100 bg-white px-3 py-2">
          <select
            aria-label="Chọn cuộc trò chuyện"
            value={activeConversation?.id ?? ''}
            onChange={(e) => void handleSelectConversation(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:border-[#1CB0F6] focus:outline-none"
          >
            {conversations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title || 'Cuộc trò chuyện mới'}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Messages Area */}
      <div className="sidebar-scroll flex-1 space-y-3 overflow-y-auto px-3.5 py-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1CB0F6]" />
            <span>Đang tải hội thoại...</span>
          </div>
        ) : (
          <>
            {(activeConversation?.messages ?? []).map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] space-y-1.5 rounded-2xl px-3.5 py-2.5 text-[13.5px] ${
                      isUser
                        ? 'bg-[#1CB0F6] font-semibold text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                    ) : (
                      <div className="space-y-1">{renderCompactMarkdown(msg.content)}</div>
                    )}
                  </div>

                  {!isUser && msg.wordCards && msg.wordCards.length > 0 && (
                    <div className="mt-1.5 flex w-full flex-wrap gap-1.5">
                      {msg.wordCards.slice(0, 4).map((card, cIdx) => (
                        <button
                          key={`${msg.id}-${card.vocabularyId ?? cIdx}-${card.word}`}
                          type="button"
                          onClick={() =>
                            void play({
                              word: card.word,
                              audioUrl: card.audioUrl,
                            })
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-bold text-sky-900 hover:bg-sky-100"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-[#1899D6]" />
                          <span>{card.word}</span>
                          {card.vietnameseMeaning && (
                            <span className="max-w-[140px] truncate font-medium text-slate-600">
                              · {card.vietnameseMeaning}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1CB0F6]" />
                <span>Trợ lý AI đang trả lời...</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Quick Prompt Suggestions */}
      <div className="border-t border-slate-100 bg-slate-50/60 px-3 py-2">
        <div className="flex flex-wrap gap-1.5">
          {suggestions.slice(0, 3).map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending}
              onClick={() => void sendPromptText(prompt)}
              className="cursor-pointer rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:border-[#1CB0F6] hover:text-[#1899D6] disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* VS Code-style Bottom Chat Composer */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3">
        <div className="flex items-end gap-2 rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-2 focus-within:border-[#1CB0F6] focus-within:bg-white">
          <textarea
            ref={inputRef}
            rows={2}
            value={draft}
            disabled={sending}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Hỏi nghĩa, giải thích câu hỏi... (Enter gửi)"
            className="max-h-28 min-h-[42px] flex-1 resize-none bg-transparent px-1 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Gửi câu hỏi cho AI"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#1CB0F6] text-white transition hover:bg-[#1899D6] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </aside>
  );
}
