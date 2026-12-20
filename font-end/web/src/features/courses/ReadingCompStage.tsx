import { useEffect, useMemo, useState } from 'react';
import { Volume2, RotateCcw, CheckCircle2, XCircle } from 'lucide-react';
import type { GeneratedReadingCompItem } from '@/services/api/pronunciation.api';

interface ReadingCompStageProps {
  item: GeneratedReadingCompItem;
  answered: boolean;
  isCorrect: boolean | null;
  isRequeue?: boolean;
  selectedId: string | null;
  onSelect: (optionId: string) => void;
}

const COMMON_WORD_GLOSSARY: Record<string, string> = {
  i: 'tôi',
  you: 'bạn',
  he: 'anh ấy',
  she: 'cô ấy',
  it: 'nó',
  we: 'chúng tôi',
  they: 'họ',
  my: 'của tôi',
  your: 'của bạn',
  his: 'của anh ấy',
  her: 'của cô ấy',
  our: 'của chúng tôi',
  their: 'của họ',
  me: 'tôi',
  them: 'họ',
  is: 'là / đang',
  am: 'là / đang',
  are: 'là / đang',
  was: 'đã là',
  were: 'đã là',
  be: 'là / ở',
  do: 'làm',
  does: 'làm',
  did: 'đã làm',
  have: 'có',
  has: 'có',
  had: 'đã có',
  can: 'có thể',
  will: 'sẽ',
  would: 'sẽ',
  should: 'nên',
  want: 'muốn',
  wants: 'muốn',
  like: 'thích',
  likes: 'thích',
  love: 'yêu / thích',
  go: 'đi',
  goes: 'đi',
  going: 'đang đi',
  come: 'đến',
  get: 'lấy / đến',
  make: 'làm / tạo',
  take: 'lấy / mang',
  give: 'cho / tặng',
  see: 'nhìn / thấy',
  know: 'biết',
  think: 'nghĩ',
  say: 'nói',
  tell: 'kể / bảo',
  ask: 'hỏi',
  work: 'làm việc',
  study: 'học',
  studying: 'đang học',
  learn: 'học',
  read: 'đọc',
  write: 'viết',
  clean: 'dọn dẹp',
  cleans: 'dọn dẹp',
  buy: 'mua',
  eat: 'ăn',
  drink: 'uống',
  drinking: 'đang uống',
  cook: 'nấu ăn',
  sleep: 'ngủ',
  play: 'chơi',
  run: 'chạy',
  walk: 'đi bộ',
  meet: 'gặp',
  visit: 'thăm',
  help: 'giúp',
  start: 'bắt đầu',
  finish: 'kết thúc',
  every: 'mỗi',
  always: 'luôn luôn',
  usually: 'thường xuyên',
  often: 'thường',
  sometimes: 'thỉnh thoảng',
  never: 'không bao giờ',
  again: 'lại nữa',
  very: 'rất',
  really: 'thực sự',
  only: 'chỉ',
  now: 'bây giờ',
  right: 'ngay / đúng',
  today: 'hôm nay',
  tomorrow: 'ngày mai',
  yesterday: 'hôm qua',
  morning: 'buổi sáng',
  afternoon: 'buổi chiều',
  evening: 'buổi tối',
  night: 'ban đêm',
  day: 'ngày',
  week: 'tuần',
  month: 'tháng',
  year: 'năm',
  time: 'thời gian / giờ',
  monday: 'thứ Hai',
  tuesday: 'thứ Ba',
  wednesday: 'thứ Tư',
  thursday: 'thứ Năm',
  friday: 'thứ Sáu',
  saturday: 'thứ Bảy',
  sunday: 'Chủ nhật',
  at: 'ở / vào lúc',
  in: 'trong / vào',
  on: 'trên / vào',
  to: 'đến / để',
  for: 'cho / để',
  with: 'với',
  from: 'từ',
  about: 'về',
  after: 'sau khi',
  before: 'trước khi',
  because: 'bởi vì',
  and: 'và',
  or: 'hoặc',
  but: 'nhưng',
  so: 'vì vậy',
  that: 'đó / rằng',
  this: 'này',
  these: 'những cái này',
  those: 'những cái đó',
  the: 'cái / chiếc (mạo từ)',
  a: 'một',
  an: 'một',
  not: 'không',
  no: 'không',
  yes: 'có',
  also: 'cũng',
  too: 'cũng / quá',
  big: 'lớn / to',
  small: 'nhỏ',
  new: 'mới',
  old: 'cũ / già',
  good: 'tốt / hay',
  bad: 'tệ',
  happy: 'vui',
  tired: 'mệt',
  tidy: 'gọn gàng',
  favorite: 'yêu thích',
  favourite: 'yêu thích',
  home: 'nhà',
  house: 'ngôi nhà',
  room: 'phòng',
  bedroom: 'phòng ngủ',
  kitchen: 'nhà bếp',
  school: 'trường học',
  shop: 'cửa hàng',
  coffee: 'cà phê',
  tea: 'trà',
  food: 'đồ ăn',
  water: 'nước',
  book: 'sách',
  friend: 'bạn bè',
  family: 'gia đình',
  people: 'mọi người',
  project: 'dự án',
  once: 'một lần',
  twice: 'hai lần',
  one: 'một',
  two: 'hai',
  three: 'ba',
  four: 'bốn',
  five: 'năm',
};

function speakText(text: string, accent: 'en-US' | 'en-GB', rate = 0.95) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = accent;
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech synthesis errors
  }
}

function normalizeWordKey(word: string): string {
  return word.toLowerCase().replace(/[^a-z']/g, '');
}

interface PassageSegment {
  text: string;
  isEvidence: boolean;
}

function splitByEvidence(passage: string, evidence: string): PassageSegment[] {
  const cleanEv = evidence.trim();
  if (!cleanEv) return [{ text: passage, isEvidence: false }];
  const lowerPassage = passage.toLowerCase();
  const lowerEv = cleanEv.toLowerCase();
  const idx = lowerPassage.indexOf(lowerEv);
  if (idx < 0) return [{ text: passage, isEvidence: false }];

  const segments: PassageSegment[] = [];
  if (idx > 0) {
    segments.push({ text: passage.slice(0, idx), isEvidence: false });
  }
  segments.push({
    text: passage.slice(idx, idx + cleanEv.length),
    isEvidence: true,
  });
  if (idx + cleanEv.length < passage.length) {
    segments.push({
      text: passage.slice(idx + cleanEv.length),
      isEvidence: false,
    });
  }
  return segments;
}

export function ReadingCompStage({
  item,
  answered,
  isRequeue = false,
  selectedId,
  onSelect,
}: ReadingCompStageProps) {
  const [accent, setAccent] = useState<'en-US' | 'en-GB'>('en-US');
  const [activeWordKey, setActiveWordKey] = useState<string | null>(null);

  useEffect(() => {
    setActiveWordKey(null);
  }, [item.id, isRequeue]);

  const mergedMeanings = useMemo(
    () => ({ ...COMMON_WORD_GLOSSARY, ...item.wordMeanings }),
    [item.wordMeanings],
  );

  const segments = useMemo(
    () =>
      answered
        ? splitByEvidence(item.passageEn, item.evidencePhrase)
        : [{ text: item.passageEn, isEvidence: false }],
    [answered, item.passageEn, item.evidencePhrase],
  );

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (answered) return;
      const num = Number.parseInt(ev.key, 10);
      if (num >= 1 && num <= item.options.length) {
        onSelect(item.options[num - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [answered, item.options, onSelect]);

  const renderInteractiveWords = (text: string, segIdx: number, isEvidence: boolean) => {
    const tokens = text.split(/(\s+)/);
    return tokens.map((tok, tokIdx) => {
      if (/^\s+$/.test(tok)) return <span key={`${segIdx}-${tokIdx}`}>{tok}</span>;
      const key = normalizeWordKey(tok);
      const meaning = key ? mergedMeanings[key] : undefined;
      const tooltipKey = `${segIdx}-${tokIdx}-${key}`;
      const isOpen = activeWordKey === tooltipKey;

      if (!meaning) {
        return (
          <span
            key={tooltipKey}
            className={isEvidence ? 'font-extrabold text-[#0284C7]' : undefined}
          >
            {tok}
          </span>
        );
      }

      return (
        <span
          key={tooltipKey}
          className="relative inline-block"
          onMouseEnter={() => setActiveWordKey(tooltipKey)}
          onMouseLeave={() => setActiveWordKey((prev) => (prev === tooltipKey ? null : prev))}
          onClick={() => setActiveWordKey((prev) => (prev === tooltipKey ? null : tooltipKey))}
        >
          <span
            className={`cursor-pointer border-b-2 border-dotted transition ${
              isEvidence
                ? 'border-sky-500 font-extrabold text-[#0284C7]'
                : 'border-slate-400 hover:border-sky-500 hover:text-sky-700'
            }`}
          >
            {tok}
          </span>
          {isOpen && (
            <span className="absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-[180px] -translate-x-1/2 rounded-xl border-2 border-slate-200 bg-white px-3 py-1.5 text-center text-xs font-extrabold text-slate-800 shadow-lg">
              {meaning}
            </span>
          )}
        </span>
      );
    });
  };

  const evidenceMeaningText = item.evidenceMeaningVi?.trim() || item.explanationVi?.trim() || '';

  return (
    <div className="space-y-6">
      {/* Topic + accent header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl bg-sky-100 px-3 py-1 text-xs font-extrabold text-[#0284C7]">
            Chủ đề: {item.topicLabel}
          </span>
          {isRequeue && (
            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800">
              <RotateCcw className="h-3.5 w-3.5" />
              Làm lại để nhớ chắc
            </span>
          )}
        </div>
        <div className="inline-flex overflow-hidden rounded-xl border-2 border-slate-200 bg-slate-50 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setAccent('en-US')}
            className={`cursor-pointer px-3 py-1 transition ${
              accent === 'en-US' ? 'bg-sky-500 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            US
          </button>
          <button
            type="button"
            onClick={() => setAccent('en-GB')}
            className={`cursor-pointer px-3 py-1 transition ${
              accent === 'en-GB' ? 'bg-sky-500 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            UK
          </button>
        </div>
      </div>

      {/* Passage card with Audio button & hover/click tooltips */}
      <div className="space-y-3 rounded-3xl border-2 border-slate-200 bg-slate-50/70 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakText(item.passageEn, accent, 0.95)}
              aria-label="Nghe đoạn văn"
              className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl bg-[#1CB0F6] text-white shadow-[0_4px_0_#1899D6] transition active:translate-y-0.5 active:shadow-none"
            >
              <Volume2 className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => speakText(item.passageEn, accent, 0.7)}
              className="cursor-pointer rounded-lg bg-white px-2 py-0.5 text-[11px] font-extrabold text-slate-500 ring-1 ring-slate-200 hover:text-sky-700"
            >
              0.7×
            </button>
          </div>

          <p className="min-w-0 flex-1 text-lg font-bold leading-relaxed text-slate-800 sm:text-xl">
            {segments.map((seg, idx) =>
              seg.isEvidence ? (
                <mark
                  key={`seg-${idx}`}
                  className="rounded-lg bg-sky-100 px-1.5 py-0.5 font-extrabold text-[#0284C7]"
                >
                  {renderInteractiveWords(seg.text, idx, true)}
                </mark>
              ) : (
                <span key={`seg-${idx}`}>{renderInteractiveWords(seg.text, idx, false)}</span>
              ),
            )}
          </p>
        </div>

        {/* Bilingual meaning strip for the highlighted evidence phrase */}
        {answered && item.evidencePhrase && evidenceMeaningText && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-2.5 text-sm font-bold text-slate-700">
            <span className="font-extrabold text-[#0284C7]">“{item.evidencePhrase}”</span>
            <span className="mx-1.5 text-slate-400">→</span>
            <span className="text-slate-800">{evidenceMeaningText}</span>
          </div>
        )}
      </div>

      {/* Vietnamese lead-in prompt stem */}
      <p className="font-heading text-xl font-extrabold text-slate-900 sm:text-2xl">
        {item.questionVi}
      </p>

      {/* Numbered options (2-4) */}
      <div className="space-y-3">
        {item.options.map((opt, idx) => {
          const isSelected = selectedId === opt.id;
          const isRightOption = opt.id === item.correctOptionId;

          let cardClass =
            'border-[#E5E5E5] bg-white text-slate-800 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-slate-50';
          let numClass = 'border-slate-200 bg-slate-50 text-slate-500';

          if (!answered && isSelected) {
            cardClass = 'border-[#1CB0F6] bg-[#DDF4FF] text-[#1899D6]';
            numClass = 'border-[#1CB0F6] bg-[#1CB0F6] text-white';
          } else if (answered && isRightOption) {
            cardClass = 'border-emerald-400 bg-emerald-50 text-emerald-800';
            numClass = 'border-emerald-500 bg-emerald-500 text-white';
          } else if (answered && isSelected && !isRightOption) {
            cardClass = 'border-rose-400 bg-rose-50 text-rose-700';
            numClass = 'border-rose-500 bg-rose-500 text-white';
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={answered}
              onClick={() => onSelect(opt.id)}
              className={`flex w-full cursor-pointer items-center gap-4 rounded-2xl border-2 border-b-4 px-5 py-4 text-left text-base font-extrabold transition-all duration-150 active:translate-y-0.5 active:border-b-2 disabled:cursor-default sm:text-lg ${cardClass}`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 font-mono text-sm font-extrabold ${numClass}`}
              >
                {idx + 1}
              </span>
              <span className="min-w-0 flex-1">{opt.text}</span>
              {answered && isRightOption && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              )}
              {answered && isSelected && !isRightOption && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-500" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
