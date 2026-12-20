import type { CefrLevel } from '@/types/models';

export type DictationSourceType = 'lexitag_original' | 'open_license' | 'youtube_embed';

export interface DictationSentence {
  id: string;
  textEn: string;
  textVi: string;
  focusWord?: string;
  tipVi?: string;
  startSec?: number;
  endSec?: number;
}

export interface DictationLesson {
  id: string;
  title: string;
  description: string;
  cefrLevel: CefrLevel | 'C1';
  cefrReasonVi?: string;
  topicLabel: string;
  sourceType: DictationSourceType;
  sourceLabel?: string;
  sourceUrl?: string;
  youtubeId?: string;
  estimatedMinutes: number;
  isCustom?: boolean;
  sentences: DictationSentence[];
}

export const DICTATION_SOURCE_META: Record<
  DictationSourceType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    dotClass: string;
    description: string;
  }
> = {
  lexitag_original: {
    label: 'Bài gốc LexiTag',
    shortLabel: 'LexiTag gốc',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    dotClass: 'bg-emerald-500',
    description: 'Giọng chuẩn US/UK (TTS), bám sát từ vựng Oxford 3000 — an toàn 100%.',
  },
  open_license: {
    label: 'Nguồn mở (CC / Public Domain)',
    shortLabel: 'Nguồn mở',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    dotClass: 'bg-sky-500',
    description: 'Nội dung Creative Commons / Public Domain, ghi rõ nguồn gốc & tác giả.',
  },
  youtube_embed: {
    label: 'YouTube nhúng',
    shortLabel: 'YouTube',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
    dotClass: 'bg-violet-500',
    description: 'Phát trực tiếp qua trình phát YouTube chính thức, không lưu video trên server.',
  },
};

export const BUILTIN_DICTATION_LESSONS: DictationLesson[] = [
  {
    id: 'lexitag-morning-a1',
    title: 'Buổi sáng bận rộn',
    description: 'Luyện nghe câu ngắn về thói quen buổi sáng hằng ngày với tốc độ chậm rõ.',
    cefrLevel: 'A1',
    topicLabel: 'Đời sống & Thói quen hàng ngày',
    sourceType: 'lexitag_original',
    estimatedMinutes: 3,
    sentences: [
      {
        id: 'm1',
        textEn: 'I usually wake up at seven in the morning.',
        textVi: 'Tôi thường thức dậy lúc bảy giờ sáng.',
        focusWord: 'usually',
      },
      {
        id: 'm2',
        textEn: 'First, I drink a glass of warm water.',
        textVi: 'Đầu tiên, tôi uống một cốc nước ấm.',
        focusWord: 'glass',
      },
      {
        id: 'm3',
        textEn: 'Then I eat bread and eggs for breakfast.',
        textVi: 'Sau đó tôi ăn bánh mì và trứng cho bữa sáng.',
        focusWord: 'breakfast',
      },
      {
        id: 'm4',
        textEn: 'I take the bus to work every Monday.',
        textVi: 'Tôi đi xe buýt đến chỗ làm vào mỗi thứ Hai.',
        focusWord: 'bus',
      },
    ],
  },
  {
    id: 'lexitag-cafe-a2',
    title: 'Gọi đồ ở quán cà phê',
    description: 'Các mẫu câu giao tiếp thực tế khi gọi nước và hỏi giá bằng tiếng Anh.',
    cefrLevel: 'A2',
    topicLabel: 'Ẩm thực & Sức khỏe',
    sourceType: 'lexitag_original',
    estimatedMinutes: 4,
    sentences: [
      {
        id: 'c1',
        textEn: 'Could I have a cup of iced coffee, please?',
        textVi: 'Cho tôi một cốc cà phê đá được không?',
        focusWord: 'coffee',
      },
      {
        id: 'c2',
        textEn: 'Would you like it with milk and less sugar?',
        textVi: 'Bạn có muốn thêm sữa và ít đường không?',
        focusWord: 'sugar',
      },
      {
        id: 'c3',
        textEn: 'Can I pay by card at the front counter?',
        textVi: 'Tôi có thể thanh toán bằng thẻ ở quầy trước không?',
        focusWord: 'counter',
      },
      {
        id: 'c4',
        textEn: 'Your drink will be ready in three minutes.',
        textVi: 'Đồ uống của bạn sẽ sẵn sàng trong ba phút nữa.',
        focusWord: 'ready',
      },
    ],
  },
  {
    id: 'lexitag-interview-b1',
    title: 'Trả lời phỏng vấn cơ bản',
    description: 'Nghe quen nhịp nói tự nhiên và từ vựng Oxford B1 thường gặp khi phỏng vấn.',
    cefrLevel: 'B1',
    topicLabel: 'Giáo dục & Công việc',
    sourceType: 'lexitag_original',
    estimatedMinutes: 5,
    sentences: [
      {
        id: 'i1',
        textEn: 'Thank you for giving me this great opportunity today.',
        textVi: 'Cảm ơn anh chị đã cho tôi cơ hội tuyệt vời này hôm nay.',
        focusWord: 'opportunity',
      },
      {
        id: 'i2',
        textEn: 'I have three years of experience in customer support.',
        textVi: 'Tôi có ba năm kinh nghiệm trong lĩnh vực hỗ trợ khách hàng.',
        focusWord: 'experience',
      },
      {
        id: 'i3',
        textEn: 'I always try to solve problems calmly and clearly.',
        textVi: 'Tôi luôn cố gắng giải quyết vấn đề một cách bình tĩnh và rõ ràng.',
        focusWord: 'solve',
      },
      {
        id: 'i4',
        textEn: 'Working in a friendly team helps me improve faster.',
        textVi: 'Làm việc trong một nhóm thân thiện giúp tôi tiến bộ nhanh hơn.',
        focusWord: 'improve',
      },
    ],
  },
  {
    id: 'lexitag-remote-b2',
    title: 'Làm việc từ xa & Hiệu suất',
    description: 'Luyện nghe câu dài chứa từ nối và cấu trúc công sở cấp độ B2.',
    cefrLevel: 'B2',
    topicLabel: 'Khoa học & Công nghệ',
    sourceType: 'lexitag_original',
    estimatedMinutes: 5,
    sentences: [
      {
        id: 'r1',
        textEn: 'Clear communication is essential when teams work remotely.',
        textVi: 'Giao tiếp rõ ràng là yếu tố thiết yếu khi các nhóm làm việc từ xa.',
        focusWord: 'essential',
      },
      {
        id: 'r2',
        textEn: 'Setting daily priorities prevents you from feeling overwhelmed.',
        textVi: 'Đặt ra thứ tự ưu tiên mỗi ngày giúp bạn tránh bị quá tải.',
        focusWord: 'priorities',
      },
      {
        id: 'r3',
        textEn: 'Short breaks actually help maintain focus throughout the afternoon.',
        textVi: 'Những khoảng nghỉ ngắn thực sự giúp duy trì sự tập trung suốt buổi chiều.',
        focusWord: 'maintain',
      },
      {
        id: 'r4',
        textEn: 'We should review our progress before the deadline arrives.',
        textVi: 'Chúng ta nên rà soát tiến độ trước khi đến hạn chót.',
        focusWord: 'deadline',
      },
    ],
  },
  {
    id: 'open-voa-learning-a2',
    title: 'How to Build a Daily Reading Habit',
    description: 'Đoạn luyện nghe ngắn biên tập theo phong cách Public Domain (VOA Learning English).',
    cefrLevel: 'A2',
    topicLabel: 'Học thuật & Giáo dục chuyên sâu',
    sourceType: 'open_license',
    sourceLabel: 'VOA Learning English (Public Domain)',
    sourceUrl: 'https://learningenglish.voanews.com/',
    estimatedMinutes: 4,
    sentences: [
      {
        id: 'v1',
        textEn: 'Reading for ten minutes every day can expand your vocabulary.',
        textVi: 'Đọc sách mười phút mỗi ngày có thể mở rộng vốn từ vựng của bạn.',
        focusWord: 'expand',
      },
      {
        id: 'v2',
        textEn: 'Choose simple stories that match your current English level.',
        textVi: 'Hãy chọn những câu chuyện đơn giản phù hợp với trình độ tiếng Anh hiện tại.',
        focusWord: 'current',
      },
      {
        id: 'v3',
        textEn: 'You do not need to look up every single new word.',
        textVi: 'Bạn không cần phải tra nghĩa từng từ mới một.',
        focusWord: 'single',
      },
      {
        id: 'v4',
        textEn: 'Try to guess the meaning from the sentence around it.',
        textVi: 'Hãy thử đoán nghĩa từ ngữ cảnh của câu xung quanh.',
        focusWord: 'guess',
      },
    ],
  },
  {
    id: 'open-librivox-b1',
    title: 'Reflections on Kindness & Courage',
    description: 'Trích đoạn câu ngắn cảm hứng từ kho văn học kinh điển hết bản quyền (Public Domain).',
    cefrLevel: 'B1',
    topicLabel: 'Truyền thông & Văn hóa',
    sourceType: 'open_license',
    sourceLabel: 'LibriVox / Public Domain',
    sourceUrl: 'https://librivox.org/',
    estimatedMinutes: 4,
    sentences: [
      {
        id: 'l1',
        textEn: 'No act of kindness, no matter how small, is ever wasted.',
        textVi: 'Không có hành động tử tế nào, dù nhỏ bé đến đâu, là vô ích.',
        focusWord: 'kindness',
      },
      {
        id: 'l2',
        textEn: 'True courage means moving forward even when you feel afraid.',
        textVi: 'Lòng dũng cảm thực sự nghĩa là bước tiếp ngay cả khi bạn cảm thấy sợ hãi.',
        focusWord: 'courage',
      },
      {
        id: 'l3',
        textEn: 'Small steps taken every day lead to meaningful progress.',
        textVi: 'Những bước nhỏ mỗi ngày sẽ dẫn tới sự tiến bộ đầy ý nghĩa.',
        focusWord: 'meaningful',
      },
    ],
  },
];

const CUSTOM_STORAGE_KEY = 'lexitag:v1:custom-dictation-lessons';

export function extractYouTubeId(rawUrl: string): string | null {
  const input = rawUrl.trim();
  if (!input) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function loadCustomDictationLessons(): DictationLesson[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DictationLesson[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomDictationLessons(lessons: DictationLesson[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(lessons));
  } catch {
    // Ignore storage quota errors
  }
}

export function getAllDictationLessons(): DictationLesson[] {
  return [...loadCustomDictationLessons(), ...BUILTIN_DICTATION_LESSONS];
}

export function getDictationLessonById(id: string): DictationLesson | undefined {
  return getAllDictationLessons().find((lesson) => lesson.id === id);
}

// --- Saved in-progress dictation sessions (localStorage) ---------------------

const PROGRESS_STORAGE_KEY = 'lexitag_dictation_progress_v1';

export interface DictationProgress {
  index: number;
  completedIndices: number[];
  correctCount: number;
  combo: number;
  bestCombo: number;
  playMode: 'cloze' | 'full';
  updatedAt: number;
}

export function loadDictationProgressMap(): Record<string, DictationProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, DictationProgress>) : {};
  } catch {
    return {};
  }
}

export function getDictationProgress(lessonId: string): DictationProgress | null {
  if (!lessonId) return null;
  const map = loadDictationProgressMap();
  return map[lessonId] ?? null;
}

export function saveDictationProgress(lessonId: string, progress: DictationProgress): void {
  if (typeof window === 'undefined' || !lessonId) return;
  try {
    const map = loadDictationProgressMap();
    map[lessonId] = progress;
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDictationProgress(lessonId: string): void {
  if (typeof window === 'undefined' || !lessonId) return;
  try {
    const map = loadDictationProgressMap();
    if (!(lessonId in map)) return;
    delete map[lessonId];
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

// --- Fuzzy word-level scorer & hint builder ----------------------------------

function cleanWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9']/g, '');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export interface WordDiffResult {
  expectedRaw: string;
  status: 'correct' | 'near' | 'missing';
}

export function evaluateDictationSentence(
  expectedSentence: string,
  typedSentence: string,
): {
  words: WordDiffResult[];
  matchedCount: number;
  totalCount: number;
  ratio: number;
  state: 'correct' | 'near' | 'wrong';
} {
  const expectedRawWords = expectedSentence.trim().split(/\s+/).filter(Boolean);
  const typedCleanWords = typedSentence
    .trim()
    .split(/\s+/)
    .map(cleanWord)
    .filter(Boolean);

  const used = new Set<number>();
  let scoreSum = 0;

  const words: WordDiffResult[] = expectedRawWords.map((raw) => {
    const target = cleanWord(raw);
    if (!target) return { expectedRaw: raw, status: 'correct' };

    const exactIdx = typedCleanWords.findIndex((w, i) => !used.has(i) && w === target);
    if (exactIdx !== -1) {
      used.add(exactIdx);
      scoreSum += 1;
      return { expectedRaw: raw, status: 'correct' };
    }

    const fuzzyIdx = typedCleanWords.findIndex((w, i) => {
      if (used.has(i)) return false;
      if (target.length >= 4 && w.length >= 3 && levenshtein(target, w) <= 1) return true;
      if (target.length >= 7 && levenshtein(target, w) <= 2) return true;
      return false;
    });
    if (fuzzyIdx !== -1) {
      used.add(fuzzyIdx);
      scoreSum += 0.85;
      return { expectedRaw: raw, status: 'near' };
    }

    return { expectedRaw: raw, status: 'missing' };
  });

  const totalCount = expectedRawWords.length || 1;
  const ratio = scoreSum / totalCount;
  const state = ratio >= 0.9 ? 'correct' : ratio >= 0.65 ? 'near' : 'wrong';

  return {
    words,
    matchedCount: Math.round(scoreSum),
    totalCount,
    ratio,
    state,
  };
}

export function buildDictationHint(expectedSentence: string): string {
  return expectedSentence
    .trim()
    .split(/\s+/)
    .map((word) => {
      const m = /^([^A-Za-z0-9']*)([A-Za-z0-9']+)([^A-Za-z0-9']*)$/.exec(word);
      if (!m) return word;
      const [, prefix, core, suffix] = m;
      if (core.length <= 1) return word;
      return `${prefix}${core[0]}${'_'.repeat(Math.min(core.length - 1, 5))}${suffix}`;
    })
    .join(' ');
}

// --- Timestamp / SRT / VTT Parser (Parroto-style) ----------------------------

function parseTimeToSeconds(ts: string): number {
  const cleaned = ts.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function formatSec(sec?: number): string {
  if (sec === undefined || Number.isNaN(sec)) return '';
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Supports:
 * 1) Standard SRT / VTT blocks:
 *      00:00:05,200 --> 00:00:08,500
 *      I want to see the ocean.
 * 2) Compact timestamp lines:
 *      [0:12] I want to see the ocean. | Tôi muốn nhìn thấy biển.
 *      0:12 - 0:15 Hello world | Xin chào
 * 3) Plain lines:
 *      Hello world | Xin chào
 */
export function parseTranscriptInput(rawText: string, idPrefix = 'seg'): DictationSentence[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/^WEBVTT\s*\n?/i, '').trim();
  if (!normalized) return [];

  // 1. Check SRT/VTT format (`-->`)
  if (normalized.includes('-->')) {
    const blocks = normalized.split(/\n{2,}/);
    const out: DictationSentence[] = [];
    blocks.forEach((block, idx) => {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeLineIdx === -1) return;
      const [startStr, endStr] = lines[timeLineIdx].split('-->').map((s) => s.trim().split(' ')[0]);
      const startSec = parseTimeToSeconds(startStr);
      const endSec = parseTimeToSeconds(endStr);
      const textLines = lines.slice(timeLineIdx + 1).join(' ');
      const [enPart, viPart] = textLines.split('|').map((s) => s.trim());
      if (enPart && enPart.length >= 2) {
        out.push({
          id: `${idPrefix}-${idx}`,
          textEn: enPart.replace(/<[^>]+>/g, '').trim(),
          textVi: viPart || '',
          startSec,
          endSec: endSec > startSec ? endSec : startSec + 4,
        });
      }
    });
    return out;
  }

  // 2. Line-by-line (optional [mm:ss] or mm:ss - mm:ss prefix)
  const rawLines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return rawLines
    .map((line, idx): DictationSentence | null => {
      let startSec: number | undefined;
      let endSec: number | undefined;
      let rest = line;

      const rangeMatch = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\s*[-–]\s*(\d{1,2}:\d{2}(?::\d{2})?)\]?\s+(.+)$/.exec(rest);
      const singleMatch = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s+(.+)$/.exec(rest);

      if (rangeMatch) {
        startSec = parseTimeToSeconds(rangeMatch[1]);
        endSec = parseTimeToSeconds(rangeMatch[2]);
        rest = rangeMatch[3];
      } else if (singleMatch) {
        startSec = parseTimeToSeconds(singleMatch[1]);
        rest = singleMatch[2];
      }

      const [enPart, viPart] = rest.split('|').map((s) => s.trim());
      if (!enPart || enPart.length < 2) return null;
      return {
        id: `${idPrefix}-${idx}`,
        textEn: enPart,
        textVi: viPart || '',
        startSec,
        endSec,
      };
    })
    .filter((item): item is DictationSentence => item !== null);
}

// --- Fill-in-the-blank warm-up helper ----------------------------------------

export interface ClozeToken {
  raw: string;
  clean: string;
  isBlank: boolean;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your', 'me',
]);

export function buildDictationClozeTokens(
  sentence: string,
  focusWord?: string,
  maxBlanks = 2,
): ClozeToken[] {
  const rawWords = sentence.trim().split(/\s+/).filter(Boolean);
  const focusClean = focusWord ? cleanWord(focusWord) : '';

  const candidates = rawWords
    .map((raw, idx) => ({ idx, clean: cleanWord(raw) }))
    .filter((c) => c.clean.length >= 4 && !STOP_WORDS.has(c.clean));

  const blankIndices = new Set<number>();
  if (focusClean) {
    const fIdx = rawWords.findIndex((w) => cleanWord(w) === focusClean);
    if (fIdx !== -1) blankIndices.add(fIdx);
  }

  for (const c of candidates) {
    if (blankIndices.size >= maxBlanks) break;
    if (!blankIndices.has(c.idx)) blankIndices.add(c.idx);
  }

  if (blankIndices.size === 0 && rawWords.length > 0) {
    blankIndices.add(Math.floor(rawWords.length / 2));
  }

  return rawWords.map((raw, idx) => ({
    raw,
    clean: cleanWord(raw),
    isBlank: blankIndices.has(idx),
  }));
}
