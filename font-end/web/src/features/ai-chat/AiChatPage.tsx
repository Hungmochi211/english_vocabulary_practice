import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Bot,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { aiTutorAdapter } from '@/services/adapters/aiTutor.adapter';
import {
  SAVED_WORDS_EVENT,
  savedWordsAdapter,
} from '@/services/adapters/savedWords.adapter';
import { ApiError } from '@/services/api/httpClient';
import { useVocabularyAudio } from '@/hooks/useVocabularyAudio';
import { playSfx } from '@/services/audio/soundEffects';
import { Skeleton, useToast } from '@/components/common/CommonUi';
import { DuoAiIcon, DuoSpeakerIcon } from '@/components/common/DuoIcons';
import { InteractiveSentenceLookup } from '@/components/common/InteractiveSentenceLookup';
import { MimiMascot } from '@/components/common/MimiMascot';
import { CefrLevelBadge, PartOfSpeechBadge } from '@/components/common/VocabBadges';
import type {
  AiConversation,
  AiQuotaStatus,
  DetectedWordCard,
  SavedWordRecord,
  VocabularyItem,
} from '@/types/models';

const QUICK_PROMPTS = [
  'Giải thích từ close kèm ví dụ đa từ loại',
  'Từ tiếng Anh nào đọc gần giống "vi zít"?',
  'Mình hay nhầm từ loại nào nhất?',
  'Tạo 5 câu điền từ loại mức B1',
];

const VIETNAMESE_DIACRITIC_RE =
  /[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i;

function renderInlineMarkdownAndLookup(
  text: string,
  keyPrefix: string,
  onQuotaUpdate?: (remaining: number, limit: number) => void,
) {
  // Split inline markdown tokens: **bold**, *italic*, `code`, or quoted English phrases
  const tokens = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|"[^"\n]{2,120}")/g);
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!token) return null;

    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={key} className="font-extrabold text-slate-900">
          {renderInlineMarkdownAndLookup(token.slice(2, -2), `${key}-b`, onQuotaUpdate)}
        </strong>
      );
    }

    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={key}
          className="rounded-md bg-slate-200/75 px-1.5 py-0.5 font-mono text-[12px] font-bold text-slate-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    if (token.startsWith('*') && token.endsWith('*') && token.length > 2 && !token.startsWith('**')) {
      return (
        <em key={key} className="italic text-slate-700">
          {renderInlineMarkdownAndLookup(token.slice(1, -1), `${key}-i`, onQuotaUpdate)}
        </em>
      );
    }

    if (
      token.startsWith('"') &&
      token.endsWith('"') &&
      /[A-Za-z]{2,}/.test(token) &&
      !VIETNAMESE_DIACRITIC_RE.test(token)
    ) {
      const inner = token.slice(1, -1);
      return (
        <span key={key}>
          &ldquo;
          <InteractiveSentenceLookup
            text={inner}
            sourceContextType="ai_chat"
            inline
            onQuotaUpdate={onQuotaUpdate}
          />
          &rdquo;
        </span>
      );
    }

    return <span key={key}>{token}</span>;
  });
}

function renderInteractiveAiContent(
  content: string,
  onQuotaUpdate?: (remaining: number, limit: number) => void,
) {
  const lines = content.split('\n');
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();

    if (!trimmed) {
      return <span key={`line-${lineIdx}`} className="block h-1.5" aria-hidden="true" />;
    }

    // Horizontal rule (--- or ***)
    if (/^[-*_]{3,}$/.test(trimmed)) {
      return <hr key={`line-${lineIdx}`} className="my-2 border-t border-slate-200" />;
    }

    // Markdown heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      return (
        <div
          key={`line-${lineIdx}`}
          className="mt-1.5 font-heading text-[15px] font-extrabold text-slate-900"
        >
          {renderInlineMarkdownAndLookup(headingMatch[2], `h-${lineIdx}`, onQuotaUpdate)}
        </div>
      );
    }

    // Bullet list item (* or - or •)
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      return (
        <div key={`line-${lineIdx}`} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF9600]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {renderInlineMarkdownAndLookup(bulletMatch[1], `li-${lineIdx}`, onQuotaUpdate)}
          </span>
        </div>
      );
    }

    const isPureEnglishLine =
      trimmed.length >= 6 &&
      /[A-Za-z]{2,}/.test(trimmed) &&
      !VIETNAMESE_DIACRITIC_RE.test(trimmed) &&
      !/^[-*•\d.)\s]*$/.test(trimmed) &&
      !/[*`#]/.test(trimmed);

    if (isPureEnglishLine) {
      return (
        <span key={`line-${lineIdx}`} className="block">
          <InteractiveSentenceLookup
            text={line}
            sourceContextType="ai_chat"
            inline
            onQuotaUpdate={onQuotaUpdate}
          />
        </span>
      );
    }

    return (
      <span key={`line-${lineIdx}`} className="block">
        {renderInlineMarkdownAndLookup(line, `p-${lineIdx}`, onQuotaUpdate)}
      </span>
    );
  });
}

function cardToVocabItem(card: DetectedWordCard): VocabularyItem | null {
  if (!card.vocabularyId) return null;
  return {
    id: card.vocabularyId,
    word: card.word,
    cefrLevel: card.cefrLevel ?? 'A1',
    partOfSpeech: card.partOfSpeech,
    phonetic: card.phonetic,
    vietnameseMeaning: card.vietnameseMeaning,
    exampleEn: card.exampleEn ?? '',
    exampleVi: card.exampleVi ?? '',
    topicId: 0,
    audioUrl: card.audioUrl,
  };
}

export function AiChatPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { play } = useVocabularyAudio();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [quota, setQuota] = useState<AiQuotaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingConvId, setLoadingConvId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');

  useEffect(() => {
    const state = location.state as { prefillPrompt?: string } | null;
    if (state?.prefillPrompt && typeof state.prefillPrompt === 'string') {
      setInputText(state.prefillPrompt);
      navigate('/ai-chat', { replace: true, state: null });
      return;
    }
    const queryPrompt = new URLSearchParams(location.search).get('prompt');
    if (queryPrompt && queryPrompt.trim()) {
      setInputText(queryPrompt.trim());
      navigate('/ai-chat?tab=chat', { replace: true });
    }
  }, [location.state, location.search, navigate]);
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedWordRecord[]>(() =>
    savedWordsAdapter.list(),
  );
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const syncSaved = () => setSavedRecords(savedWordsAdapter.list());
    window.addEventListener(SAVED_WORDS_EVENT, syncSaved);
    void savedWordsAdapter.syncFromServer();
    return () => window.removeEventListener(SAVED_WORDS_EVENT, syncSaved);
  }, []);

  useEffect(() => {
    let mounted = true;
    void Promise.all([
      aiTutorAdapter.listConversations(),
      aiTutorAdapter.getQuota(),
    ])
      .then(([list, quotaStatus]) => {
        if (!mounted) return;
        setConversations(list);
        setActiveId(list[0]?.id ?? '');
        setQuota(quotaStatus);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setErrorBanner('Không thể tải lịch sử hội thoại AI lúc này. Vui lòng thử lại.');
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const savedIdSet = useMemo(
    () => new Set(savedRecords.map((item) => item.vocabularyId)),
    [savedRecords],
  );

  const activeConv =
    conversations.find((c) => c.id === activeId) ?? conversations[0] ?? null;

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [activeConv?.id, activeConv?.messages.length]);

  async function handleSelectConversation(id: string) {
    setActiveId(id);
    setErrorBanner(null);
    const existing = conversations.find((c) => c.id === id);
    if (existing && existing.messages.length > 0) return;

    setLoadingConvId(id);
    try {
      const detail = await aiTutorAdapter.getConversation(id);
      setConversations((prev) => prev.map((c) => (c.id === id ? detail : c)));
    } catch {
      setErrorBanner('Không thể tải nội dung cuộc hội thoại này.');
    } finally {
      setLoadingConvId(null);
    }
  }

  async function handleNewConversation() {
    setErrorBanner(null);
    try {
      const created = await aiTutorAdapter.createConversation();
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
    } catch {
      setErrorBanner('Không thể tạo cuộc hội thoại mới lúc này.');
    }
  }

  async function handleDeleteConversation(id: string) {
    setErrorBanner(null);
    try {
      await aiTutorAdapter.deleteConversation(id);
      const refreshed = await aiTutorAdapter.listConversations();
      setConversations(refreshed);
      if (activeId === id) {
        setActiveId(refreshed[0]?.id ?? '');
      }
    } catch {
      setErrorBanner('Không thể xóa cuộc hội thoại lúc này.');
    }
  }

  function handleToggleBookmark(card: DetectedWordCard) {
    const vocabItem = cardToVocabItem(card);
    if (!vocabItem) return;
    const { saved, items } = savedWordsAdapter.toggle(vocabItem);
    setSavedRecords(items);
    showToast(
      saved ? `Đã lưu "${card.word}" vào Sổ từ đã lưu.` : `Đã bỏ lưu "${card.word}".`,
      saved ? 'success' : 'info',
    );
  }

  async function submitPrompt(promptText: string) {
    const clean = promptText.trim();
    if (!clean || sending) return;
    setSending(true);
    setErrorBanner(null);

    try {
      let targetConvId = activeConv?.id;
      if (!targetConvId) {
        const created = await aiTutorAdapter.createConversation();
        setConversations([created]);
        targetConvId = created.id;
        setActiveId(created.id);
      }

      setInputText('');
      const reply = await aiTutorAdapter.sendMessage(targetConvId, clean);
      playSfx('reply');
      setConversations((prev) => [
        reply.conversation,
        ...prev.filter((c) => c.id !== reply.conversation.id),
      ]);
      setActiveId(reply.conversation.id);
      if (reply.quota) {
        setQuota(reply.quota);
      }
    } catch (err) {
      setInputText(clean);
      if (err instanceof ApiError) {
        setErrorBanner(err.message);
      } else {
        setErrorBanner(
          'Trợ lý AI đang tạm thời gián đoạn hoặc quá tải. Vui lòng thử lại sau ít phút.',
        );
      }
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPrompt(inputText);
  }

  return (
    <div className="min-h-screen w-full bg-white pb-12">
      <div className="mx-auto max-w-[1360px] space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {/* Vibrant Duolingo Violet AI Tutor Banner */}
        <header className="flex flex-col justify-between gap-4 rounded-3xl border-2 border-[#A560E8] border-b-[6px] bg-gradient-to-r from-[#CE82FF] via-[#A855F7] to-[#8B5CF6] p-6 text-white shadow-md sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-center gap-4">
            <div className="duo-hero-float shrink-0 rounded-2xl bg-white/95 p-2 shadow-inner">
              <MimiMascot mood="teach" size={82} alt="Mèo Mimi trợ lý AI" />
            </div>
            <div>
              <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                Trợ lý AI Học Từ Vựng
              </h1>
              <p className="mt-1 text-sm font-semibold text-white/95 sm:text-base">
                Hỏi ngữ cảnh Oxford 3000, tra âm Việt hóa, xem tiến độ và tạo Quick Quiz.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {quota && (
              <span
                data-testid="ai-chat-quota-badge"
                className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-white/80 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 shadow-xs"
              >
                <span>
                  Còn {quota.dailyRemaining}/{quota.dailyLimit} lượt hôm nay
                </span>
              </span>
            )}
            <span className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[11px] bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#223054] shadow-xs">
              <DuoAiIcon size={18} />
              <span>Trợ lý Oxford 3000</span>
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Persistent Conversation List (below chat on mobile, left on desktop) */}
          <aside className="order-2 flex flex-col rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white p-4 sm:p-5 lg:order-1 lg:col-span-4">
            <button
              type="button"
              onClick={() => void handleNewConversation()}
              className="duo-btn-orange inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold"
            >
              <MessageSquarePlus className="h-4.5 w-4.5" />
              <span>Hội thoại mới</span>
            </button>

            <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto">
              {loading ? (
                <>
                  <Skeleton className="h-14 w-full rounded-2xl" />
                  <Skeleton className="h-14 w-full rounded-2xl" />
                </>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === activeConv?.id;
                  const count = conv.messageCount ?? conv.messages.length;
                  return (
                    <div
                      key={conv.id}
                      data-testid="ai-conversation-item"
                      className={`flex items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-3 transition ${
                        isActive
                          ? 'border-[#1CB0F6] bg-[#DDF4FF]/70'
                          : 'border-slate-100 bg-white hover:border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectConversation(conv.id)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p className="truncate text-sm font-extrabold text-slate-900">{conv.title}</p>
                        <p className="text-xs font-bold text-slate-500">{count} tin nhắn</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hội thoại ${conv.title}`}
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Chat Pane (first on mobile so composer is visible immediately) */}
          <section className="order-1 flex h-[540px] min-h-[420px] max-h-[720px] flex-col overflow-hidden rounded-3xl border-2 border-[#E5E5E5] border-b-4 bg-white lg:order-2 lg:col-span-8 lg:h-[calc(100vh-17rem)]">
            {errorBanner && (
              <div
                role="alert"
                className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng thông báo lỗi"
                  onClick={() => setErrorBanner(null)}
                  className="rounded p-0.5 text-rose-500 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div ref={messagesContainerRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {loading || loadingConvId === activeConv?.id ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-3/4 rounded-2xl" />
                  <Skeleton className="ml-auto h-12 w-1/2 rounded-2xl" />
                </div>
              ) : (
                activeConv?.messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const cards = msg.wordCards ?? [];
                  const fallbackWords =
                    cards.length === 0 ? (msg.detectedWords ?? []) : [];

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm font-medium leading-relaxed ${
                          isUser
                            ? 'bg-[#1CB0F6] font-bold text-white'
                            : 'border-2 border-[#E5E5E5] bg-slate-50 text-slate-800'
                        }`}
                      >
                        {!isUser && (
                          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[#EA580C]">
                            <Bot className="h-4 w-4" />
                            <span>Trợ lý AI LexiTag</span>
                          </div>
                        )}
                        {isUser ? (
                          <p className="whitespace-pre-line">{msg.content}</p>
                        ) : (
                          <div className="space-y-0.5">
                            {renderInteractiveAiContent(msg.content, (remaining, limit) => {
                              setQuota((prev) =>
                                prev
                                  ? { ...prev, dailyRemaining: remaining, dailyLimit: limit }
                                  : prev,
                              );
                            })}
                          </div>
                        )}

                        {/* Rich Vocabulary Anchor Cards */}
                        {!isUser && cards.length > 0 && (
                          <div className="mt-3 space-y-2 border-t border-slate-200/80 pt-2.5">
                            {cards.map((card, idx) => {
                              const isBookmarked =
                                card.vocabularyId !== null &&
                                savedIdSet.has(card.vocabularyId);
                              return (
                                <div
                                  key={`${card.word}-${card.partOfSpeech}-${idx}`}
                                  data-testid="ai-word-anchor-card"
                                  className="rounded-xl border border-indigo-100 bg-white p-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <strong className="font-heading text-sm font-extrabold text-slate-900">
                                        {card.word}
                                      </strong>
                                      <PartOfSpeechBadge pos={card.partOfSpeech} variant="mini" size="sm" />
                                      {card.cefrLevel && (
                                        <CefrLevelBadge level={card.cefrLevel} variant="mini" size="sm" />
                                      )}
                                      {card.phonetic && (
                                        <span className="font-mono text-[11px] text-slate-500">
                                          {card.phonetic}
                                        </span>
                                      )}
                                    </div>
                                    <span className="font-semibold text-slate-700">
                                      {card.vietnameseMeaning}
                                    </span>
                                  </div>
                                  {card.exampleEn && (
                                    <p className="mt-1.5 text-[11px] font-semibold text-slate-700">
                                      <InteractiveSentenceLookup
                                        text={card.exampleEn}
                                        sourceContextType="ai_chat"
                                        inline
                                      />
                                    </p>
                                  )}

                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void play({
                                          word: card.word,
                                          audioUrl: card.audioUrl,
                                          rate: 1,
                                          accent: 'en-US',
                                        })
                                      }
                                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-sky-200 bg-sky-50 px-3 py-1 text-xs font-extrabold text-[#0284C7] hover:bg-sky-100"
                                    >
                                      <DuoSpeakerIcon size={14} />
                                      <span>Nghe &quot;{card.word}&quot;</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(
                                          `/dictionary?q=${encodeURIComponent(card.word)}`,
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                    >
                                      <Search className="h-3.5 w-3.5" />
                                      <span>Mở &quot;{card.word}&quot; trong Tra từ</span>
                                    </button>
                                    {card.vocabularyId !== null && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleBookmark(card)}
                                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                                          isBookmarked
                                            ? 'border-amber-300 bg-amber-50 text-amber-800'
                                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                        }`}
                                      >
                                        {isBookmarked ? (
                                          <BookmarkCheck className="h-3.5 w-3.5 text-amber-500" />
                                        ) : (
                                          <Bookmark className="h-3.5 w-3.5" />
                                        )}
                                        <span>{isBookmarked ? 'Đã lưu' : 'Lưu Sổ từ'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Backward-compatible plain word pills if only string words exist */}
                        {!isUser && fallbackWords.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/80 pt-2.5">
                            {fallbackWords.map((word) => (
                              <div key={word} className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void play({ word, rate: 1, accent: 'en-US' })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                  <span>Nghe &quot;{word}&quot;</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/dictionary?q=${encodeURIComponent(word)}`)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  <Search className="h-3.5 w-3.5" />
                                  <span>Mở &quot;{word}&quot; trong Tra từ</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Quick Prompt Chips */}
            <div className="flex flex-wrap gap-2 border-t-2 border-slate-100 px-5 py-3">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sending}
                  onClick={() => void submitPrompt(chip)}
                  className="duo-btn-ghost rounded-full px-3.5 py-1.5 text-xs font-extrabold"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={handleFormSubmit}
              className="flex items-center gap-2.5 border-t-2 border-slate-100 p-4"
            >
              <input
                type="text"
                aria-label="Nhập câu hỏi cho Trợ lý AI"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                maxLength={1000}
                placeholder="Hỏi từ vựng, phát âm Việt hóa hoặc tạo quiz..."
                className="w-full min-w-0 rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-[#1CB0F6] focus:bg-white"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Gửi câu hỏi"
                className="duo-btn-orange inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl px-3.5 py-3 text-sm font-extrabold disabled:opacity-50 sm:px-5"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{sending ? 'Đang gửi...' : 'Gửi'}</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
