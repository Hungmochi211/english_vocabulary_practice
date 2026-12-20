import { MINIMAL_PAIRS } from '@/features/pronunciation/ipaData';

export type MixedDrillKind =
  | 'minimal_pair'
  | 'odd_one_out'
  | 'missing_ipa'
  | 'voiced_check'
  | 'context_pair'
  | 'speaking_check';

export interface DrillOption {
  id: string;
  label: string;
  sublabel?: string;
  meaning?: string;
  speakText?: string;
}

export interface MixedPronunciationQuestion {
  id: string;
  kind: MixedDrillKind;
  badgeLabel: string;
  title: string;
  focusSound: string;
  soundIds: string[];
  audioText: string;
  displayMask?: string;
  contextSentence?: string;
  targetSpeechWord?: string;
  options: DrillOption[];
  correctOptionId: string;
  hintVi: string;
  aiPromptSummary: string;
}

const MASTERED_QUESTIONS_KEY = 'lexitag:v1:pronunciation-mastered-q';

export const masteredQuestionsAdapter = {
  getAll(): Set<string> {
    try {
      const raw = window.localStorage.getItem(MASTERED_QUESTIONS_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
    } catch {
      return new Set();
    }
  },

  markCorrect(questionId: string): void {
    const set = this.getAll();
    set.add(questionId);
    try {
      window.localStorage.setItem(MASTERED_QUESTIONS_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // Ignore storage errors
    }
  },
};

function pickSmart<T>(
  items: T[],
  getId: (item: T) => string,
  masteredIds: Set<string>,
  recentIds: Set<string>,
): T {
  const freshAndNotRecent = items.filter(
    (item) => !masteredIds.has(getId(item)) && !recentIds.has(getId(item)),
  );
  if (freshAndNotRecent.length > 0) {
    return freshAndNotRecent[Math.floor(Math.random() * freshAndNotRecent.length)];
  }
  const notRecent = items.filter((item) => !recentIds.has(getId(item)));
  if (notRecent.length > 0) {
    return notRecent[Math.floor(Math.random() * notRecent.length)];
  }
  return items[Math.floor(Math.random() * items.length)];
}

const ODD_ONE_OUT_BANK: Array<{
  id: string;
  focusSound: string;
  soundIds: string[];
  words: Array<{ word: string; ipa: string; meaning: string }>;
  oddIndex: number;
  hintVi: string;
}> = [
  {
    id: 'ooo-1',
    focusSound: '/iː/ vs /ɪ/',
    soundIds: ['v-i', 'v-ih'],
    words: [
      { word: 'seat', ipa: '/siːt/', meaning: 'chỗ ngồi' },
      { word: 'meet', ipa: '/miːt/', meaning: 'gặp gỡ' },
      { word: 'sit', ipa: '/sɪt/', meaning: 'ngồi' },
      { word: 'beat', ipa: '/biːt/', meaning: 'nhịp đập' },
    ],
    oddIndex: 2,
    hintVi: '3 từ có nguyên âm dài /iː/, 1 từ có nguyên âm ngắn /ɪ/.',
  },
  {
    id: 'ooo-2',
    focusSound: '/ʃ/ vs /s/',
    soundIds: ['c-sh', 'c-s'],
    words: [
      { word: 'she', ipa: '/ʃiː/', meaning: 'cô ấy' },
      { word: 'ship', ipa: '/ʃɪp/', meaning: 'con tàu' },
      { word: 'short', ipa: '/ʃɔːrt/', meaning: 'ngắn' },
      { word: 'sun', ipa: '/sʌn/', meaning: 'mặt trời' },
    ],
    oddIndex: 3,
    hintVi: '3 từ bắt đầu bằng âm chu môi /ʃ/, 1 từ bắt đầu bằng âm /s/.',
  },
  {
    id: 'ooo-3',
    focusSound: '/æ/ vs /ɛ/',
    soundIds: ['v-ae', 'v-e'],
    words: [
      { word: 'cat', ipa: '/kæt/', meaning: 'con mèo' },
      { word: 'bag', ipa: '/bæɡ/', meaning: 'cái túi' },
      { word: 'bed', ipa: '/bɛd/', meaning: 'cái giường' },
      { word: 'happy', ipa: '/ˈhæpi/', meaning: 'vui vẻ' },
    ],
    oddIndex: 2,
    hintVi: 'Chú ý xem từ nào không có âm "a bẹt" /æ/ mở rộng miệng.',
  },
  {
    id: 'ooo-4',
    focusSound: '/ʊ/ vs /uː/',
    soundIds: ['v-uh', 'v-u'],
    words: [
      { word: 'book', ipa: '/bʊk/', meaning: 'quyển sách' },
      { word: 'look', ipa: '/lʊk/', meaning: 'nhìn' },
      { word: 'food', ipa: '/fuːd/', meaning: 'thức ăn' },
      { word: 'good', ipa: '/ɡʊd/', meaning: 'tốt' },
    ],
    oddIndex: 2,
    hintVi: '3 từ đọc ngắn thả lỏng /ʊ/, 1 từ chu môi kéo dài /uː/.',
  },
  {
    id: 'ooo-5',
    focusSound: '/θ/ vs /t/',
    soundIds: ['c-th-unvoiced', 'c-d'],
    words: [
      { word: 'think', ipa: '/θɪŋk/', meaning: 'suy nghĩ' },
      { word: 'thank', ipa: '/θæŋk/', meaning: 'cảm ơn' },
      { word: 'three', ipa: '/θriː/', meaning: 'số ba' },
      { word: 'tree', ipa: '/triː/', meaning: 'cái cây' },
    ],
    oddIndex: 3,
    hintVi: '3 từ đặt lưỡi giữa hai răng /θ/, 1 từ bật âm /t/.',
  },
  {
    id: 'ooo-6',
    focusSound: '/eɪ/ vs /ɛ/',
    soundIds: ['v-ei', 'v-e'],
    words: [
      { word: 'day', ipa: '/deɪ/', meaning: 'ngày' },
      { word: 'pen', ipa: '/pɛn/', meaning: 'cây bút' },
      { word: 'rain', ipa: '/reɪn/', meaning: 'mưa' },
      { word: 'name', ipa: '/neɪm/', meaning: 'tên' },
    ],
    oddIndex: 1,
    hintVi: '3 từ có nguyên âm đôi /eɪ/, 1 từ chỉ có âm ngắn /ɛ/.',
  },
  {
    id: 'ooo-7',
    focusSound: '/tʃ/ vs /ʃ/',
    soundIds: ['c-ch', 'c-sh'],
    words: [
      { word: 'chair', ipa: '/tʃɛr/', meaning: 'cái ghế' },
      { word: 'ship', ipa: '/ʃɪp/', meaning: 'con tàu' },
      { word: 'check', ipa: '/tʃɛk/', meaning: 'kiểm tra' },
      { word: 'lunch', ipa: '/lʌntʃ/', meaning: 'bữa trưa' },
    ],
    oddIndex: 1,
    hintVi: '3 từ có âm bật mạnh /tʃ/, 1 từ đẩy hơi êm /ʃ/.',
  },
  {
    id: 'ooo-8',
    focusSound: '/ʌ/ vs /ɑ/',
    soundIds: ['v-wedge', 'v-a'],
    words: [
      { word: 'cup', ipa: '/kʌp/', meaning: 'cái cốc' },
      { word: 'love', ipa: '/lʌv/', meaning: 'yêu' },
      { word: 'hot', ipa: '/hɑːt/', meaning: 'nóng' },
      { word: 'but', ipa: '/bʌt/', meaning: 'nhưng' },
    ],
    oddIndex: 2,
    hintVi: '3 từ có âm ngắn /ʌ/ giữa "ă" và "ơ", 1 từ mở rộng /ɑ/.',
  },
];

const MISSING_IPA_BANK: Array<{
  id: string;
  word: string;
  displayMask: string;
  focusSound: string;
  soundIds: string[];
  choices: string[];
  correctChoice: string;
  hintVi: string;
}> = [
  {
    id: 'mipa-1',
    word: 'sheep',
    displayMask: '/ʃ  __  p/',
    focusSound: '/iː/ vs /ɪ/',
    soundIds: ['v-i', 'v-ih'],
    choices: ['/iː/', '/ɪ/', '/ɛ/', '/æ/'],
    correctChoice: '/iː/',
    hintVi: 'Nghe độ dài của nguyên âm giữa: dài và cười nhẹ là /iː/, ngắn lỏng là /ɪ/.',
  },
  {
    id: 'mipa-2',
    word: 'think',
    displayMask: '/ __  ɪŋk/',
    focusSound: '/θ/ vs /s/',
    soundIds: ['c-th-unvoiced', 'c-s'],
    choices: ['/θ/', '/s/', '/f/', '/tʃ/'],
    correctChoice: '/θ/',
    hintVi: 'Âm đầu được tạo khi đặt đầu lưỡi nhẹ giữa hai răng và thổi hơi.',
  },
  {
    id: 'mipa-3',
    word: 'book',
    displayMask: '/b  __  k/',
    focusSound: '/ʊ/ vs /uː/',
    soundIds: ['v-uh', 'v-u'],
    choices: ['/ʊ/', '/uː/', '/ʌ/', '/ɑ/'],
    correctChoice: '/ʊ/',
    hintVi: 'Từ này có nguyên âm ngắn, môi hơi tròn nhưng thả lỏng.',
  },
  {
    id: 'mipa-4',
    word: 'cat',
    displayMask: '/k  __  t/',
    focusSound: '/æ/ vs /ɛ/',
    soundIds: ['v-ae', 'v-e'],
    choices: ['/æ/', '/ɛ/', '/ʌ/', '/ɑ/'],
    correctChoice: '/æ/',
    hintVi: 'Mở miệng rộng và kéo nhẹ khóe miệng sang hai bên (âm "a bẹt").',
  },
  {
    id: 'mipa-5',
    word: 'ship',
    displayMask: '/ __  ɪp/',
    focusSound: '/ʃ/ vs /s/',
    soundIds: ['c-sh', 'c-s'],
    choices: ['/ʃ/', '/s/', '/tʃ/', '/z/'],
    correctChoice: '/ʃ/',
    hintVi: 'Âm đầu chu tròn môi và đẩy hơi êm như ra hiệu "suỵt!".',
  },
  {
    id: 'mipa-6',
    word: 'sing',
    displayMask: '/sɪ  __ /',
    focusSound: '/ŋ/ vs /n/',
    soundIds: ['c-ng', 'c-n'],
    choices: ['/ŋ/', '/n/', '/ɡ/', '/k/'],
    correctChoice: '/ŋ/',
    hintVi: 'Âm mũi ngân từ cuống lưỡi, không bật chữ "g" ở cuối.',
  },
  {
    id: 'mipa-7',
    word: 'this',
    displayMask: '/ __  ɪs/',
    focusSound: '/ð/ vs /θ/',
    soundIds: ['c-th-voiced', 'c-th-unvoiced'],
    choices: ['/ð/', '/θ/', '/d/', '/z/'],
    correctChoice: '/ð/',
    hintVi: 'Đầu lưỡi giữa hai răng và CÓ RUNG dây thanh quản.',
  },
  {
    id: 'mipa-8',
    word: 'boat',
    displayMask: '/b  __  t/',
    focusSound: '/oʊ/ vs /ɔː/',
    soundIds: ['v-ou', 'v-aw'],
    choices: ['/oʊ/', '/ɔː/', '/aʊ/', '/ʊ/'],
    correctChoice: '/oʊ/',
    hintVi: 'Bắt đầu bằng âm "ô" rồi khép tròn môi dần về âm /ʊ/.',
  },
];

const VOICED_CHECK_BANK: Array<{
  id: string;
  focusSound: string;
  soundIds: string[];
  wordA: { word: string; ipa: string; meaning: string };
  wordB: { word: string; ipa: string; meaning: string };
  answerSide: 'A' | 'B';
  hintVi: string;
}> = [
  {
    id: 'vc-1',
    focusSound: '/f/ (vô thanh) vs /v/ (hữu thanh)',
    soundIds: ['c-f', 'c-v'],
    wordA: { word: 'fan', ipa: '/fæn/', meaning: 'cái quạt' },
    wordB: { word: 'van', ipa: '/væn/', meaning: 'xe tải nhỏ' },
    answerSide: 'B',
    hintVi: 'Cả 2 đều chạm răng trên lên môi dưới; âm hữu thanh sẽ làm cổ họng rung lên.',
  },
  {
    id: 'vc-2',
    focusSound: '/s/ (vô thanh) vs /z/ (hữu thanh)',
    soundIds: ['c-s', 'c-z'],
    wordA: { word: 'sip', ipa: '/sɪp/', meaning: 'nhấp môi' },
    wordB: { word: 'zip', ipa: '/zɪp/', meaning: 'kéo khóa' },
    answerSide: 'B',
    hintVi: 'Âm hữu thanh /z/ nghe rè rung như tiếng ong bay.',
  },
  {
    id: 'vc-3',
    focusSound: '/tʃ/ (vô thanh) vs /dʒ/ (hữu thanh)',
    soundIds: ['c-ch', 'c-dj'],
    wordA: { word: 'cheap', ipa: '/tʃiːp/', meaning: 'rẻ' },
    wordB: { word: 'jeep', ipa: '/dʒiːp/', meaning: 'xe jeep' },
    answerSide: 'A',
    hintVi: 'Âm vô thanh /tʃ/ chỉ bật hơi gió, không rung dây thanh quản.',
  },
  {
    id: 'vc-4',
    focusSound: '/k/ (vô thanh) vs /ɡ/ (hữu thanh)',
    soundIds: ['c-k', 'c-g'],
    wordA: { word: 'back', ipa: '/bæk/', meaning: 'phía sau' },
    wordB: { word: 'bag', ipa: '/bæɡ/', meaning: 'cái túi' },
    answerSide: 'B',
    hintVi: 'Nghe kỹ âm cuối: /k/ bật khô ngắn, /ɡ/ có tiếng rung nhẹ ở cổ họng.',
  },
  {
    id: 'vc-5',
    focusSound: '/f/ (vô thanh) vs /v/ (hữu thanh)',
    soundIds: ['c-f', 'c-v'],
    wordA: { word: 'fine', ipa: '/faɪn/', meaning: 'ổn / tốt' },
    wordB: { word: 'vine', ipa: '/vaɪn/', meaning: 'dây leo' },
    answerSide: 'A',
    hintVi: 'Âm đầu chỉ thổi hơi nhẹ qua khe răng và môi dưới, không rung.',
  },
  {
    id: 'vc-6',
    focusSound: '/s/ (vô thanh) vs /z/ (hữu thanh)',
    soundIds: ['c-s', 'c-z'],
    wordA: { word: 'bus', ipa: '/bʌs/', meaning: 'xe buýt' },
    wordB: { word: 'buzz', ipa: '/bʌz/', meaning: 'tiếng vo ve' },
    answerSide: 'B',
    hintVi: 'Nghe độ rung kéo dài ở phụ âm cuối cùng.',
  },
  {
    id: 'vc-7',
    focusSound: '/k/ (vô thanh) vs /ɡ/ (hữu thanh)',
    soundIds: ['c-k', 'c-g'],
    wordA: { word: 'coat', ipa: '/koʊt/', meaning: 'áo khoác' },
    wordB: { word: 'goat', ipa: '/ɡoʊt/', meaning: 'con dê' },
    answerSide: 'A',
    hintVi: 'Âm đầu /k/ bật hơi rõ và không rung cổ họng.',
  },
  {
    id: 'vc-8',
    focusSound: '/tʃ/ (vô thanh) vs /dʒ/ (hữu thanh)',
    soundIds: ['c-ch', 'c-dj'],
    wordA: { word: 'choke', ipa: '/tʃoʊk/', meaning: 'nghẹn' },
    wordB: { word: 'joke', ipa: '/dʒoʊk/', meaning: 'trò đùa' },
    answerSide: 'B',
    hintVi: 'Chu môi giống /tʃ/ nhưng nhớ thêm rung dây thanh quản.',
  },
];

const CONTEXT_PAIR_BANK: Array<{
  id: string;
  focusSound: string;
  soundIds: string[];
  sentence: string;
  spokenSentence: string;
  wordA: { word: string; ipa: string; meaning: string };
  wordB: { word: string; ipa: string; meaning: string };
  answerSide: 'A' | 'B';
  hintVi: string;
}> = [
  {
    id: 'ctx-1',
    focusSound: '/ɪ/ vs /iː/',
    soundIds: ['v-ih', 'v-i'],
    sentence: 'The farmer has a white ___ on the hill.',
    spokenSentence: 'The farmer has a white sheep on the hill.',
    wordA: { word: 'ship', ipa: '/ʃɪp/', meaning: 'con tàu' },
    wordB: { word: 'sheep', ipa: '/ʃiːp/', meaning: 'con cừu' },
    answerSide: 'B',
    hintVi: 'Kết hợp cả độ dài nguyên âm /iː/ lẫn ngữ cảnh "farmer" (người nông dân).',
  },
  {
    id: 'ctx-2',
    focusSound: '/l/ vs /r/',
    soundIds: ['c-l', 'c-r'],
    sentence: 'Turn ___ at the next traffic light.',
    spokenSentence: 'Turn right at the next traffic light.',
    wordA: { word: 'light', ipa: '/laɪt/', meaning: 'ánh sáng / nhẹ' },
    wordB: { word: 'right', ipa: '/raɪt/', meaning: 'bên phải' },
    answerSide: 'B',
    hintVi: 'Nghe âm đầu cuộn lưỡi /r/ và chú ý cụm từ chỉ đường "Turn ___".',
  },
  {
    id: 'ctx-3',
    focusSound: '/æ/ vs /ɛ/',
    soundIds: ['v-ae', 'v-e'],
    sentence: 'I am tired, so I will go to ___.',
    spokenSentence: 'I am tired, so I will go to bed.',
    wordA: { word: 'bad', ipa: '/bæd/', meaning: 'tệ' },
    wordB: { word: 'bed', ipa: '/bɛd/', meaning: 'cái giường' },
    answerSide: 'B',
    hintVi: 'Nghe nguyên âm vừa /ɛ/ thay vì âm "a bẹt" /æ/.',
  },
  {
    id: 'ctx-4',
    focusSound: '/ʃ/ vs /s/',
    soundIds: ['c-sh', 'c-s'],
    sentence: '___ is my favorite English teacher.',
    spokenSentence: 'She is my favorite English teacher.',
    wordA: { word: 'She', ipa: '/ʃiː/', meaning: 'cô ấy' },
    wordB: { word: 'See', ipa: '/siː/', meaning: 'nhìn thấy' },
    answerSide: 'A',
    hintVi: 'Nghe âm đầu chu môi /ʃ/ và vị trí chủ ngữ đầu câu.',
  },
  {
    id: 'ctx-5',
    focusSound: '/ʊ/ vs /uː/',
    soundIds: ['v-uh', 'v-u'],
    sentence: 'This glass is ___ of fresh water.',
    spokenSentence: 'This glass is full of fresh water.',
    wordA: { word: 'full', ipa: '/fʊl/', meaning: 'đầy' },
    wordB: { word: 'fool', ipa: '/fuːl/', meaning: 'kẻ ngốc' },
    answerSide: 'A',
    hintVi: 'Âm /ʊ/ đọc ngắn gọn, nghĩa phù hợp với "glass of water".',
  },
  {
    id: 'ctx-6',
    focusSound: '/θ/ vs /s/',
    soundIds: ['c-th-unvoiced', 'c-s'],
    sentence: 'I ___ this pronunciation lesson is fun.',
    spokenSentence: 'I think this pronunciation lesson is fun.',
    wordA: { word: 'think', ipa: '/θɪŋk/', meaning: 'nghĩ rằng' },
    wordB: { word: 'sink', ipa: '/sɪŋk/', meaning: 'chìm / bồn rửa' },
    answerSide: 'A',
    hintVi: 'Nghe âm đầu đặt lưỡi giữa hai răng /θ/.',
  },
  {
    id: 'ctx-7',
    focusSound: '/v/ vs /b/',
    soundIds: ['c-v', 'c-b'],
    sentence: 'He drives a blue ___ to work every day.',
    spokenSentence: 'He drives a blue van to work every day.',
    wordA: { word: 'van', ipa: '/væn/', meaning: 'xe tải nhỏ' },
    wordB: { word: 'ban', ipa: '/bæn/', meaning: 'lệnh cấm' },
    answerSide: 'A',
    hintVi: 'Nghe răng trên chạm môi dưới có rung /v/.',
  },
];

export function buildMixedPronunciationSession(
  targetPairId?: string | null,
  recentQuestionIds: string[] = [],
): MixedPronunciationQuestion[] {
  const mastered = masteredQuestionsAdapter.getAll();
  const recent = new Set(recentQuestionIds);

  // 1. Minimal Pair
  const pair =
    (targetPairId ? MINIMAL_PAIRS.find((p) => p.id === targetPairId) : undefined) ??
    pickSmart(MINIMAL_PAIRS, (p) => `mp-${p.id}`, mastered, recent);
  const pairAnswerSide = Math.random() < 0.5 ? 'A' : 'B';
  const q1: MixedPronunciationQuestion = {
    id: `mp-${pair.id}`,
    kind: 'minimal_pair',
    badgeLabel: 'Nghe cặp âm',
    title: 'Nghe và chọn đúng từ bạn vừa nghe thấy',
    focusSound: pair.title,
    soundIds: [...pair.soundIds],
    audioText: pairAnswerSide === 'A' ? pair.wordA : pair.wordB,
    options: [
      { id: 'A', label: pair.wordA, sublabel: pair.ipaA, meaning: pair.meaningA },
      { id: 'B', label: pair.wordB, sublabel: pair.ipaB, meaning: pair.meaningB },
    ],
    correctOptionId: pairAnswerSide,
    hintVi: pair.hintVi,
    aiPromptSummary: `Phân biệt 2 từ ${pair.wordA} (${pair.ipaA}) và ${pair.wordB} (${pair.ipaB})`,
  };

  // 2. Odd One Out
  const ooo = pickSmart(ODD_ONE_OUT_BANK, (x) => x.id, mastered, recent);
  const q2: MixedPronunciationQuestion = {
    id: ooo.id,
    kind: 'odd_one_out',
    badgeLabel: 'Tìm từ khác âm',
    title: 'Nghe cả 4 từ và chọn từ có âm khác biệt',
    focusSound: ooo.focusSound,
    soundIds: [...ooo.soundIds],
    audioText: ooo.words[ooo.oddIndex].word,
    options: ooo.words.map((w, idx) => ({
      id: String(idx),
      label: w.word,
      sublabel: w.ipa,
      meaning: w.meaning,
      speakText: w.word,
    })),
    correctOptionId: String(ooo.oddIndex),
    hintVi: ooo.hintVi,
    aiPromptSummary: `Tìm từ khác âm trong nhóm: ${ooo.words.map((w) => w.word).join(', ')}`,
  };

  // 3. Missing IPA
  const mipa = pickSmart(MISSING_IPA_BANK, (x) => x.id, mastered, recent);
  const q3: MixedPronunciationQuestion = {
    id: mipa.id,
    kind: 'missing_ipa',
    badgeLabel: 'Điền âm IPA',
    title: 'Nghe từ và chọn ký hiệu IPA bị thiếu',
    focusSound: mipa.focusSound,
    soundIds: [...mipa.soundIds],
    audioText: mipa.word,
    displayMask: mipa.displayMask,
    options: mipa.choices.map((c) => ({ id: c, label: c })),
    correctOptionId: mipa.correctChoice,
    hintVi: mipa.hintVi,
    aiPromptSummary: `Nghe từ có mẫu phiên âm ${mipa.displayMask}, chọn 1 trong ${mipa.choices.join(', ')}`,
  };

  // 4. Voiced vs Voiceless
  const vc = pickSmart(VOICED_CHECK_BANK, (x) => x.id, mastered, recent);
  const q4: MixedPronunciationQuestion = {
    id: vc.id,
    kind: 'voiced_check',
    badgeLabel: 'Vô thanh / Hữu thanh',
    title: 'Phân biệt âm bật hơi và âm rung cổ họng',
    focusSound: vc.focusSound,
    soundIds: [...vc.soundIds],
    audioText: vc.answerSide === 'A' ? vc.wordA.word : vc.wordB.word,
    options: [
      { id: 'A', label: vc.wordA.word, sublabel: vc.wordA.ipa, meaning: vc.wordA.meaning },
      { id: 'B', label: vc.wordB.word, sublabel: vc.wordB.ipa, meaning: vc.wordB.meaning },
    ],
    correctOptionId: vc.answerSide,
    hintVi: vc.hintVi,
    aiPromptSummary: `Phân biệt âm vô thanh / hữu thanh giữa ${vc.wordA.word} và ${vc.wordB.word}`,
  };

  // 5. Minimal Pair in Context
  const ctx = pickSmart(CONTEXT_PAIR_BANK, (x) => x.id, mastered, recent);
  const q5: MixedPronunciationQuestion = {
    id: ctx.id,
    kind: 'context_pair',
    badgeLabel: 'Nghe trong câu',
    title: 'Nghe cả câu và chọn từ phù hợp',
    focusSound: ctx.focusSound,
    soundIds: [...ctx.soundIds],
    audioText: ctx.spokenSentence,
    contextSentence: ctx.sentence,
    options: [
      { id: 'A', label: ctx.wordA.word, sublabel: ctx.wordA.ipa, meaning: ctx.wordA.meaning },
      { id: 'B', label: ctx.wordB.word, sublabel: ctx.wordB.ipa, meaning: ctx.wordB.meaning },
    ],
    correctOptionId: ctx.answerSide,
    hintVi: ctx.hintVi,
    aiPromptSummary: `Chọn từ đúng trong câu "${ctx.sentence}" giữa ${ctx.wordA.word} và ${ctx.wordB.word}`,
  };

  // 6. Optional Speaking Check (Web Speech API)
  const speakPair = pickSmart(MINIMAL_PAIRS, (p) => `spk-${p.id}`, mastered, recent);
  const targetSpeechWord = Math.random() < 0.5 ? speakPair.wordA : speakPair.wordB;
  const targetSpeechIpa = targetSpeechWord === speakPair.wordA ? speakPair.ipaA : speakPair.ipaB;
  const otherSpeechWord = targetSpeechWord === speakPair.wordA ? speakPair.wordB : speakPair.wordA;
  const q6: MixedPronunciationQuestion = {
    id: `spk-${speakPair.id}`,
    kind: 'speaking_check',
    badgeLabel: 'Thử thách đọc (Micro)',
    title: `Bấm Micro và đọc rõ từ "${targetSpeechWord}"`,
    focusSound: speakPair.title,
    soundIds: [...speakPair.soundIds],
    audioText: targetSpeechWord,
    targetSpeechWord,
    options: [],
    correctOptionId: 'spoken',
    hintVi: speakPair.hintVi,
    aiPromptSummary: `Hướng dẫn khẩu hình khi đọc từ "${targetSpeechWord}" (${targetSpeechIpa}) để không bị nhầm với "${otherSpeechWord}"`,
  };

  return [q1, q2, q3, q4, q5, q6];
}
