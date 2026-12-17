import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Bot,
  MessageSquarePlus,
  Search,
  Send,
  Sparkles,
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
import { Skeleton, useToast } from '@/components/common/CommonUi';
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
  'Hôm nay mình còn bao nhiêu từ cần ôn tập?',
  'Tạo 5 câu Quick Quiz chủ đề Travel mức A2',
];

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
  const { play } = useVocabularyAudio();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [quota, setQuota] = useState<AiQuotaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingConvId, setLoadingConvId] = useState<string | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedWordRecord[]>(() =>
    savedWordsAdapter.list(),
  );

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
    <div className="min-h-[calc(100vh-4rem)] w-full bg-[#f8fafc]">
      <header className="flex flex-col justify-between gap-3 px-5 pt-6 pb-2 sm:flex-row sm:items-center sm:px-7 sm:pt-7">
        <div>
          <h1 className="font-heading text-2xl font-extrabold text-slate-900">
            Trợ lý AI Học Từ Vựng
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Hỏi đáp ngữ cảnh Oxford 3000, tra âm Việt hóa, xem tiến độ ôn tập cá nhân và luyện Quick Quiz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {quota && (
            <span
              data-testid="ai-chat-quota-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
            >
              <span>
                Còn {quota.dailyRemaining}/{quota.dailyLimit} lượt hôm nay
              </span>
            </span>
          )}
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Trợ lý Oxford 3000</span>
          </span>
        </div>
      </header>

      <div className="px-5 pt-4 pb-6 sm:px-7">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Persistent Conversation List */}
          <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-4">
            <button
              type="button"
              onClick={() => void handleNewConversation()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>Hội thoại mới</span>
            </button>

            <div className="mt-3 max-h-[500px] space-y-1.5 overflow-y-auto">
              {loading ? (
                <>
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </>
              ) : (
                conversations.map((conv) => {
                  const isActive = conv.id === activeConv?.id;
                  const count = conv.messageCount ?? conv.messages.length;
                  return (
                    <div
                      key={conv.id}
                      data-testid="ai-conversation-item"
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                        isActive
                          ? 'border-indigo-300 bg-indigo-50/70'
                          : 'border-slate-100 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleSelectConversation(conv.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-bold text-slate-900">{conv.title}</p>
                        <p className="text-[11px] text-slate-500">{count} tin nhắn</p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Xóa hội thoại ${conv.title}`}
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Chat Pane */}
          <section className="flex min-h-[520px] flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:col-span-8">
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

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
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
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                          isUser
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-800'
                        }`}
                      >
                        {!isUser && (
                          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                            <Bot className="h-3.5 w-3.5" />
                            <span>Trợ lý AI LexiTag</span>
                          </div>
                        )}
                        <p className="whitespace-pre-line">{msg.content}</p>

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
                                      <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                        {card.partOfSpeech}
                                      </span>
                                      {card.cefrLevel && (
                                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                          {card.cefrLevel}
                                        </span>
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
                                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/50 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                                    >
                                      <Volume2 className="h-3.5 w-3.5" />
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
            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-4 py-2.5">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sending}
                  onClick={() => void submitPrompt(chip)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Input Bar */}
            <form
              onSubmit={handleFormSubmit}
              className="flex items-center gap-2 border-t border-slate-100 p-4"
            >
              <input
                type="text"
                aria-label="Nhập câu hỏi cho Trợ lý AI"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                maxLength={1000}
                placeholder="Hỏi nghĩa từ Oxford 3000, tra âm Việt hóa, tiến độ hoặc tạo Quick Quiz..."
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Gửi câu hỏi"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>{sending ? 'Đang gửi...' : 'Gửi'}</span>
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
