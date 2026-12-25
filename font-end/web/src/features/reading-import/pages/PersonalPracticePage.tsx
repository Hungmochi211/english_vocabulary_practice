import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  RotateCw,
  Volume2,
  Lock,
  ArrowRight,
  RefreshCcw,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  getPracticeLabMascotSrc,
  PracticeLabModeNav,
  PracticeLabVocabCard,
  PracticeLabXpBadge,
  type PracticeLabCheckOutcome,
} from '@/components/common/PracticeLabCard';
import { readingImportApi } from '../api/readingImportApi';
import { playSfx } from '@/services/audio/soundEffects';
import type {
  PersonalPracticeModeOption,
  PracticeSessionPayload,
  SubmitPracticeAnswerResponse,
} from '../types/readingImport.types';

interface RecordedAnswer {
  vocabId: number;
  skipped: boolean;
  countsAsCorrect: boolean;
}

export function computePracticeOutcome(
  recorded: RecordedAnswer[],
  thresholdPercent = 80,
): {
  effectiveTotal: number;
  passedCount: number;
  skippedCount: number;
  scorePercent: number | null;
  status: 'passed' | 'failed' | 'no_valid_items';
} {
  const skippedCount = recorded.filter((r) => r.skipped).length;
  const effective = recorded.filter((r) => !r.skipped);
  if (effective.length === 0) {
    return {
      effectiveTotal: 0,
      passedCount: 0,
      skippedCount,
      scorePercent: null,
      status: 'no_valid_items',
    };
  }
  const passedCount = effective.filter((r) => r.countsAsCorrect).length;
  const scorePercent = Number(((passedCount / effective.length) * 100).toFixed(2));
  return {
    effectiveTotal: effective.length,
    passedCount,
    skippedCount,
    scorePercent,
    status: scorePercent >= thresholdPercent ? 'passed' : 'failed',
  };
}

export function PersonalPracticePage() {
  const [searchParams] = useSearchParams();
  const setIdParam = Number(searchParams.get('setId') || 0);
  const chunkParam = Number(searchParams.get('chunk') || 1);

  const [loading, setLoading] = useState(true);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<PracticeSessionPayload | null>(null);
  const [practiceMode, setPracticeMode] = useState<PersonalPracticeModeOption>('mixed');
  const [comboCount, setComboCount] = useState(0);
  const xpBadgeRef = useRef<HTMLDivElement | null>(null);

  // Stage 1: Acquisition (Flashcards)
  const [stage, setStage] = useState<'flashcard' | 'practice' | 'summary'>('flashcard');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [viewedCardIds, setViewedCardIds] = useState<number[]>([]);

  // Stage 2: Application (Exercises)
  const [qIdx, setQIdx] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<SubmitPracticeAnswerResponse | null>(null);
  const [recorded, setRecorded] = useState<RecordedAnswer[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        if (!setIdParam) {
          setError('Thiếu mã bộ tài liệu nhập để bắt đầu luyện tập.');
          return;
        }
        const data = await readingImportApi.createPracticeSession({
          importSetId: setIdParam,
          chunkIndex: chunkParam,
          practiceMode: 'mixed',
        });
        if (!active) return;
        setSession(data);
        setPracticeMode('mixed');
        setStage('flashcard');
        setCardIdx(0);
        setFlipped(false);
        setViewedCardIds([]);
        setQIdx(0);
        setInputValue('');
        setComboCount(0);
        setRecorded([]);
        setLastFeedback(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Không thể tải phiên học.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [setIdParam, chunkParam]);

  async function handleSwitchPracticeMode(nextMode: PersonalPracticeModeOption) {
    if (nextMode === practiceMode || switchingMode || !setIdParam) return;
    setPracticeMode(nextMode);
    setSwitchingMode(true);
    try {
      const data = await readingImportApi.createPracticeSession({
        importSetId: setIdParam,
        chunkIndex: chunkParam,
        practiceMode: nextMode,
      });
      setSession((prev) => {
        if (!prev) return data;
        const answeredCount = recorded.length;
        const mergedQuestions = data.questions.map((newQ, idx) =>
          idx < answeredCount && prev.questions[idx] ? prev.questions[idx] : newQ,
        );
        return {
          ...prev,
          questions: mergedQuestions,
        };
      });
      if (!lastFeedback) {
        setInputValue('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi chế độ luyện tập.');
    } finally {
      setSwitchingMode(false);
    }
  }

  const flashcards = session?.flashcards ?? [];
  const questions = session?.questions ?? [];
  const currentCard = flashcards[cardIdx];
  const currentQuestion = questions[qIdx];

  const allFlashcardsViewed = useMemo(
    () => flashcards.length > 0 && viewedCardIds.length >= flashcards.length,
    [flashcards.length, viewedCardIds.length],
  );

  function markCardViewed(vocabId: number) {
    setViewedCardIds((prev) => (prev.includes(vocabId) ? prev : [...prev, vocabId]));
  }

  function handleFlipCard() {
    if (!currentCard) return;
    playSfx('flip');
    setFlipped((prev) => !prev);
    markCardViewed(currentCard.userReadingVocabId);
  }

  function handleNextCard() {
    if (!currentCard) return;
    markCardViewed(currentCard.userReadingVocabId);
    if (cardIdx + 1 < flashcards.length) {
      setCardIdx((i) => i + 1);
      setFlipped(false);
    }
  }

  function playFlashcardAudio(word: string, audioUrl: string | null) {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => {});
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(word);
      utter.lang = 'en-US';
      window.speechSynthesis.speak(utter);
    }
  }

  function handleStartApplication() {
    if (!allFlashcardsViewed) return;
    setStage('practice');
    setQIdx(0);
    setInputValue('');
    setComboCount(0);
    setLastFeedback(null);
    setRecorded([]);
  }

  function handleSkipFlashcardsToPractice() {
    setViewedCardIds(flashcards.map((c) => c.userReadingVocabId));
    setStage('practice');
    setQIdx(0);
    setInputValue('');
    setComboCount(0);
    setLastFeedback(null);
    setRecorded([]);
  }

  async function submitAnswer(answerText: string) {
    if (!currentQuestion || submitting || lastFeedback) return;
    setSubmitting(true);
    try {
      const res = await readingImportApi.submitPracticeAnswer({
        userReadingVocabId: currentQuestion.userReadingVocabId,
        exerciseType: currentQuestion.exerciseType,
        answer: answerText,
      });
      setLastFeedback(res);
      setComboCount((prev) => (!res.skipped && res.countsAsCorrect ? prev + 1 : 0));
      setRecorded((prev) => [
        ...prev,
        {
          vocabId: currentQuestion.userReadingVocabId,
          skipped: res.skipped,
          countsAsCorrect: res.countsAsCorrect,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi nộp đáp án.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleNextQuestion() {
    if (qIdx + 1 < questions.length) {
      setQIdx((i) => i + 1);
      setInputValue('');
      setLastFeedback(null);
    } else {
      const finalOutcome = computePracticeOutcome(recorded, session?.passingThresholdPercent ?? 80);
      if (finalOutcome.status === 'passed') {
        playSfx(finalOutcome.scorePercent === 100 ? 'level' : 'finish');
      } else if (finalOutcome.status === 'failed') {
        playSfx('retry');
      } else {
        playSfx('finish');
      }
      setStage('summary');
    }
  }

  const outcome = useMemo(
    () => computePracticeOutcome(recorded, session?.passingThresholdPercent ?? 80),
    [recorded, session?.passingThresholdPercent],
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl py-10 text-center text-sm font-bold text-slate-500">
        Đang chuẩn bị bài học từ vựng cá nhân...
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border-2 border-rose-200 bg-rose-50 p-6 text-sm font-bold text-rose-700">
        {error}
      </div>
    );
  }

  if (!session || flashcards.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border-2 border-slate-200 bg-white p-8 text-center">
        <p className="text-base font-extrabold text-slate-800">
          Bộ tài liệu này hiện không có từ vựng nào để học.
        </p>
        <Link
          to="/ai-chat?tab=library"
          className="mt-4 inline-block rounded-2xl bg-[#5646e4] px-5 py-2.5 text-sm font-extrabold text-white"
        >
          Quay về Thư viện Cá nhân
        </Link>
      </div>
    );
  }

  return (
    <div className="plab-page rounded-3xl">
      <div className="plab-shell space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-extrabold text-[#182341]">
              Luyện tập từ vựng cá nhân
            </h1>
            <p className="text-xs font-bold text-[#63728d]">
              Bước 1: Nạp kiến thức (Flashcard) → Bước 2: Bài tập áp dụng (Đạt ≥ {session.passingThresholdPercent}%)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {stage === 'flashcard' && !allFlashcardsViewed && (
              <button
                type="button"
                onClick={handleSkipFlashcardsToPractice}
                className="plab-btn !px-3.5 !py-2 !text-xs"
              >
                <span>Bỏ qua thẻ, ôn tập luôn</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleStartApplication}
              disabled={!allFlashcardsViewed || stage !== 'flashcard'}
              data-testid="start-practice-btn"
              className="plab-btn plab-primary"
            >
              {!allFlashcardsViewed ? <Lock className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              <span>
                {allFlashcardsViewed
                  ? 'Bắt đầu bài tập áp dụng'
                  : `Xem đủ thẻ (${viewedCardIds.length}/${flashcards.length})`}
              </span>
            </button>
          </div>
        </header>

        {stage === 'flashcard' && currentCard && (
          <div className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              aria-label="Lật thẻ Flashcard"
              onClick={handleFlipCard}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  handleFlipCard();
                }
              }}
              data-testid="flashcard-card"
              className="plab-card flex min-h-[260px] cursor-pointer flex-col items-center justify-center text-center transition hover:border-[#38bdf8]"
            >
              {!flipped ? (
                <div className="space-y-3">
                  <span className="rounded-xl bg-[#ddf4ff] px-3 py-1 text-xs font-extrabold text-[#0369a1]">
                    {currentCard.partOfSpeech}
                  </span>
                  <p className="plab-word">{currentCard.word}</p>
                  {currentCard.phonetic && (
                    <p className="plab-ipa">{currentCard.phonetic}</p>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playFlashcardAudio(currentCard.word, currentCard.audioUrl);
                    }}
                    className="plab-btn plab-btn-play"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>Nghe phát âm</span>
                  </button>
                  <p className="pt-2 text-xs font-semibold text-[#63728d]">
                    Bấm vào thẻ hoặc nhấn Space để xem nghĩa & ghi chú
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-2xl font-extrabold text-[#0369a1]">
                    {currentCard.vietnameseMeaning}
                  </p>
                  {currentCard.userNote && (
                    <p className="rounded-2xl bg-[#fffbeb] px-4 py-2 text-sm font-bold text-[#b45309]">
                      Ghi chú của bạn: {currentCard.userNote}
                    </p>
                  )}
                  {currentCard.contextSentence && (
                    <p className="text-sm font-medium italic text-[#63728d]">
                      &ldquo;{currentCard.contextSentence}&rdquo;
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#63728d]">
                Thẻ {cardIdx + 1} / {flashcards.length}
              </span>
              <div className="flex gap-2">
                <button type="button" data-no-click-sfx onClick={handleFlipCard} className="plab-btn">
                  <RotateCw className="h-4 w-4" />
                  <span>Lật thẻ</span>
                </button>
                {cardIdx + 1 < flashcards.length && (
                  <button
                    type="button"
                    onClick={handleNextCard}
                    className="plab-btn plab-primary"
                  >
                    Thẻ tiếp theo
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {stage === 'practice' && currentQuestion && (
          <div className="space-y-4">
            <div className="plab-header">
              <Link
                to="/ai-chat?tab=library"
                aria-label="Quay về Thư viện Cá nhân"
                className="plab-quiet-btn"
              >
                <X className="h-5 w-5" />
              </Link>
              <div className="plab-track">
                <div
                  className="plab-track-fill"
                  style={{
                    width: `${Math.max(
                      Math.round(((qIdx + (lastFeedback ? 1 : 0)) / Math.max(1, questions.length)) * 100),
                      5,
                    )}%`,
                  }}
                />
              </div>
              <strong className="plab-count">
                {qIdx + 1} / {questions.length}
              </strong>
              <PracticeLabXpBadge
                xp={recorded.filter((r) => !r.skipped && r.countsAsCorrect).length * 10}
                badgeRef={xpBadgeRef}
              />
            </div>

            <PracticeLabModeNav
              selectedMode={practiceMode}
              disabled={switchingMode}
              onSelect={(mode) => void handleSwitchPracticeMode(mode)}
            />

            <PracticeLabVocabCard
              questionKey={`personal-${qIdx}-${currentQuestion.userReadingVocabId}-${currentQuestion.exerciseType}`}
              exerciseType={currentQuestion.exerciseType}
              wordForAudio={
                currentQuestion.spokenWord ||
                flashcards.find((f) => f.userReadingVocabId === currentQuestion.userReadingVocabId)?.word ||
                (currentQuestion.exerciseType === 'multiple_choice' ? currentQuestion.prompt : '')
              }
              displayWord={
                currentQuestion.exerciseType === 'multiple_choice' ? currentQuestion.prompt : undefined
              }
              phonetic={currentQuestion.phonetic}
              partOfSpeech={currentQuestion.partOfSpeech}
              vietnameseMeaning={
                currentQuestion.vietnameseMeaning ||
                flashcards.find((f) => f.userReadingVocabId === currentQuestion.userReadingVocabId)
                  ?.vietnameseMeaning
              }
              clozeSentence={currentQuestion.clozeSentence ?? null}
              fullExampleSentence={currentQuestion.contextSentence}
              audioUrl={currentQuestion.audioUrl}
              options={currentQuestion.options}
              value={inputValue}
              onChange={(val) => setInputValue(val)}
              checked={Boolean(lastFeedback)}
              outcome={
                lastFeedback
                  ? ((lastFeedback.skipped
                      ? 'near_match'
                      : lastFeedback.evaluation ?? 'wrong') as PracticeLabCheckOutcome)
                  : null
              }
              correctAnswer={lastFeedback?.correctAnswer}
              feedbackMessage={lastFeedback?.feedbackMessage}
              comboCount={comboCount}
              checking={submitting}
              isLastStep={qIdx + 1 >= questions.length}
              xpBadgeRef={xpBadgeRef}
              onCheck={() => void submitAnswer(inputValue)}
              onSkip={() => void submitAnswer('')}
              onContinue={handleNextQuestion}
              continueLabel={qIdx + 1 < questions.length ? 'Câu tiếp theo' : 'Xem kết quả bài học'}
            />

            <p className="plab-note">
              LexiTag · Dùng phím 1–4 để chọn trắc nghiệm và Enter để kiểm tra
            </p>
          </div>
        )}

        {stage === 'summary' && (
          <div data-testid="practice-summary" className="plab-card space-y-4 text-center">
            {outcome.status === 'no_valid_items' ? (
              <>
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
                <h2 className="font-heading text-xl font-extrabold text-[#182341]">
                  Không còn từ hợp lệ trong bài học này
                </h2>
                <p className="text-sm font-semibold text-[#63728d]">
                  Toàn bộ {outcome.skippedCount} câu hỏi trong phiên đã bị bỏ qua do từ bị xóa khỏi thư viện.
                </p>
              </>
            ) : outcome.status === 'passed' ? (
              <>
                <img
                  src={getPracticeLabMascotSrc('trophy')}
                  alt="Mèo Mimi nhận cúp"
                  className="mx-auto w-44"
                />
                <h2 className="font-heading text-2xl font-extrabold text-[#078661]">
                  Đạt bài học ({outcome.scorePercent}%)
                </h2>
                <p className="text-sm font-bold text-[#63728d]">
                  Đúng/Gần đúng {outcome.passedCount}/{outcome.effectiveTotal} câu hợp lệ (ngưỡng đạt ≥ {session.passingThresholdPercent}%). Lịch ôn SM-2 đã được cập nhật.
                </p>
              </>
            ) : (
              <>
                <img
                  src={getPracticeLabMascotSrc('retry')}
                  alt="Mèo Mimi động viên luyện lại"
                  className="mx-auto w-40"
                />
                <h2 className="font-heading text-2xl font-extrabold text-[#964b00]">
                  Chưa đạt ({outcome.scorePercent}%)
                </h2>
                <p className="text-sm font-bold text-[#63728d]">
                  Đúng/Gần đúng {outcome.passedCount}/{outcome.effectiveTotal} câu hợp lệ. Cần đạt tối thiểu {session.passingThresholdPercent}% để qua bài.
                </p>
                <button
                  type="button"
                  onClick={handleStartApplication}
                  className="plab-btn plab-primary mx-auto"
                >
                  <RefreshCcw className="h-4 w-4" />
                  <span>Luyện lại bài tập áp dụng</span>
                </button>
              </>
            )}

            <div className="pt-2">
              <Link to="/ai-chat?tab=library" className="plab-btn">
                Về Thư viện Cá nhân
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
