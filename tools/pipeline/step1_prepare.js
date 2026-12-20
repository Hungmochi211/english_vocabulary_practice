/**
 * Step 1: Merge & chuẩn hóa khung dữ liệu gốc từ:
 *   - tools/raw_sources/oxford-5k-full.json (A1-B2: word, level, pos, IPA, MP3, Oxford examples)
 *   - tools/raw_sources/anhviet109K.txt (nghĩa tiếng Việt theo từ loại)
 *   - tools/raw_sources/oxford_3000_vocabulary.backup.xlsx (đối chiếu nghĩa/chủ đề cũ)
 *
 * Output:
 *   - tools/pipeline_out/step1_candidates.json
 *   - tools/pipeline_out/audio_url_map.json
 */

const fs = require('fs');
const path = require('path');
const ExcelJS = require('../../back-end/node_modules/exceljs');

const ROOT = path.resolve(__dirname, '..');
const RAW_DIR = path.join(ROOT, 'raw_sources');
const OUT_DIR = path.join(ROOT, 'pipeline_out');

const OXFORD_JSON_PATH = path.join(RAW_DIR, 'oxford-5k-full.json');
const ANHVIET_PATH = path.join(RAW_DIR, 'anhviet109K.txt');
const BACKUP_XLSX_PATH = path.join(RAW_DIR, 'oxford_3000_vocabulary.backup.xlsx');

const POS_MAP = {
  'noun': 'n.',
  'verb': 'v.',
  'auxiliary verb': 'v.',
  'linking verb': 'v.',
  'adjective': 'adj.',
  'adverb': 'adv.',
  'pronoun': 'pron.',
  'preposition': 'prep.',
  'determiner': 'det.',
  'number': 'number',
  'ordinal number': 'number',
  'conjunction': 'conj.',
  'exclamation': 'exclam.',
  'modal verb': 'modal v.',
  'indefinite article': 'indefinite article.',
  'definite article': 'article.',
  'infinitive marker': 'infinitive marker',
};

// Map tiêu đề từ loại tiếng Việt trong anhviet109K.txt sang POS chuẩn
const VI_POS_MAP = [
  { re: /danh từ/i, pos: 'n.' },
  { re: /động từ/i, pos: 'v.' },
  { re: /tính từ/i, pos: 'adj.' },
  { re: /phó từ|trạng từ/i, pos: 'adv.' },
  { re: /giới từ/i, pos: 'prep.' },
  { re: /liên từ/i, pos: 'conj.' },
  { re: /đại từ/i, pos: 'pron.' },
  { re: /thán từ/i, pos: 'exclam.' },
  { re: /mạo từ/i, pos: 'article.' },
  { re: /số từ/i, pos: 'number' },
];

function sanitizeWord(raw) {
  return String(raw || '')
    .replace(/\u00A0/g, ' ')
    .replace(/\([^)]*\)/g, '')
    .replace(/[0-9]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\u00A0\u2000-\u200B\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhonetic(phonetics) {
  let raw = (phonetics && (phonetics.us || phonetics.uk)) || '';
  raw = sanitizeText(raw).replace(/\*/g, '');
  if (!raw) return '';
  if (!raw.startsWith('/')) raw = '/' + raw;
  if (!raw.endsWith('/')) raw = raw + '/';
  return raw;
}

function wordMatchesSentence(word, sentence) {
  const s = sentence.toLowerCase();
  const w = word.toLowerCase();
  if (s.includes(w)) return true;
  // Kiểm tra stem tối thiểu (xử lý chia động từ/số nhiều: study->studied, carry->carried, etc.)
  const firstToken = w.split(/[\s-]+/)[0];
  if (firstToken.length >= 4) {
    const stem = firstToken.slice(0, firstToken.length - 1);
    if (s.includes(stem)) return true;
  }
  return false;
}

function pickBestOxfordExample(word, examples) {
  if (!Array.isArray(examples) || examples.length === 0) return '';
  const cleaned = examples
    .map((e) => sanitizeText(e))
    .filter((e) => e.length >= 15 && e.length <= 130);

  // Ưu tiên câu hoàn chỉnh: bắt đầu chữ hoa, kết thúc .!? , không chứa dấu '/' dạng liệt kê, có chứa từ gốc
  const scored = cleaned.map((ex) => {
    let score = 0;
    if (/^[A-Z"']/.test(ex)) score += 3;
    if (/[.!?]["']?$/.test(ex)) score += 3;
    if (!ex.includes('/')) score += 2;
    if (!ex.includes('(') && !ex.includes('[')) score += 1;
    if (wordMatchesSentence(word, ex)) score += 4;
    if (ex.length >= 25 && ex.length <= 95) score += 2;
    return { ex, score };
  });

  scored.sort((a, b) => b.score - a.score);
  if (scored.length > 0 && scored[0].score >= 8) {
    return scored[0].ex;
  }
  return '';
}

function parseAnhViet109k(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const dict = new Map(); // word_lower -> { byPos: Map<pos, string[]>, all: string[] }

  let curWord = null;
  let curPos = null;

  for (const line of lines) {
    if (line.startsWith('@')) {
      // @word /ipa/
      const head = line.slice(1).split('/')[0].trim().toLowerCase();
      curWord = head || null;
      curPos = null;
      if (curWord && !dict.has(curWord)) {
        dict.set(curWord, { byPos: new Map(), all: [] });
      }
      continue;
    }
    if (!curWord) continue;

    if (line.startsWith('*')) {
      const posLine = line.slice(1).trim();
      curPos = null;
      for (const m of VI_POS_MAP) {
        if (m.re.test(posLine)) {
          curPos = m.pos;
          break;
        }
      }
      continue;
    }

    if (line.startsWith('-')) {
      let meaning = line.slice(1).trim();
      // Bỏ tag mở ngoặc chuyên ngành quá dài ở đầu nếu muốn giữ ngắn gọn
      meaning = sanitizeText(meaning);
      if (!meaning) continue;
      const entry = dict.get(curWord);
      if (entry.all.length < 5) entry.all.push(meaning);
      if (curPos) {
        if (!entry.byPos.has(curPos)) entry.byPos.set(curPos, []);
        const arr = entry.byPos.get(curPos);
        if (arr.length < 4) arr.push(meaning);
      }
    }
  }
  return dict;
}

async function loadBackupExcel(filePath) {
  const map = new Map(); // word_lower||level||pos -> row
  const byWordPos = new Map(); // word_lower||pos -> row
  if (!fs.existsSync(filePath)) return { map, byWordPos };

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  for (const sheetName of ['A1', 'A2', 'B1', 'B2']) {
    const ws = wb.getWorksheet(sheetName);
    if (!ws) continue;
    ws.eachRow((row, r) => {
      if (r === 1) return;
      const word = sanitizeWord(row.getCell(2).value);
      const pos = sanitizeText(row.getCell(4).value);
      const phonetic = sanitizeText(row.getCell(5).value);
      const meaning = sanitizeText(row.getCell(6).value);
      const exampleEn = sanitizeText(row.getCell(7).value);
      const exampleVi = sanitizeText(row.getCell(8).value);
      const topic = sanitizeText(row.getCell(9).value);
      const obj = { word, level: sheetName, pos, phonetic, meaning, exampleEn, exampleVi, topic };
      const k1 = `${word.toLowerCase()}||${sheetName}||${pos}`;
      const k2 = `${word.toLowerCase()}||${pos}`;
      if (!map.has(k1)) map.set(k1, obj);
      if (!byWordPos.has(k2)) byWordPos.set(k2, obj);
    });
  }
  return { map, byWordPos };
}

function lookupAnhViet(dict, word, pos) {
  const entry = dict.get(word.toLowerCase());
  if (!entry) return '';
  const posList = entry.byPos.get(pos);
  if (posList && posList.length > 0) {
    return posList.slice(0, 2).join('; ').slice(0, 180);
  }
  if (entry.all.length > 0) {
    return entry.all.slice(0, 2).join('; ').slice(0, 180);
  }
  return '';
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('1/3 Đang đọc anhviet109K.txt...');
  const avDict = parseAnhViet109k(ANHVIET_PATH);
  console.log(`    -> Đã nạp ${avDict.size} mục từ điển Anh-Việt.`);

  console.log('2/3 Đang đọc bản backup oxford_3000_vocabulary.backup.xlsx...');
  const backup = await loadBackupExcel(BACKUP_XLSX_PATH);
  console.log(`    -> Đã nạp ${backup.map.size} dòng từ bản cũ.`);

  console.log('3/3 Đang chuẩn hóa oxford-5k-full.json (A1-B2)...');
  const rawOxford = JSON.parse(fs.readFileSync(OXFORD_JSON_PATH, 'utf8'));

  const seen = new Set();
  const candidates = [];
  const audioUrlMap = {};

  const stats = {
    totalRawA1B2: 0,
    deduped: 0,
    byLevel: { A1: 0, A2: 0, B1: 0, B2: 0 },
    withOxfordExample: 0,
    withBackupMeaning: 0,
    withAnhVietMeaning: 0,
    missingMeaning: 0,
    missingIpa: 0,
    withAudioUrl: 0,
    newFromOx5k: 0,
  };

  for (const item of rawOxford) {
    const v = item.value || {};
    const level = sanitizeText(v.level).toUpperCase();
    if (!['A1', 'A2', 'B1', 'B2'].includes(level)) continue;
    stats.totalRawA1B2++;

    const word = sanitizeWord(v.word);
    if (!word) continue;

    const rawPos = sanitizeText(v.type).toLowerCase();
    const pos = POS_MAP[rawPos];
    if (!pos) {
      console.warn(`Bỏ qua POS lạ: '${rawPos}' cho từ '${word}'`);
      continue;
    }

    const dedupKey = `${word.toLowerCase()}||${level}||${pos}`;
    if (seen.has(dedupKey)) {
      stats.deduped++;
      continue;
    }
    seen.add(dedupKey);

    const oldRow =
      backup.map.get(dedupKey) ||
      backup.byWordPos.get(`${word.toLowerCase()}||${pos}`) ||
      null;

    let phonetic = normalizePhonetic(v.phonetics);
    if (!phonetic && oldRow && oldRow.phonetic) {
      phonetic = oldRow.phonetic;
    }
    if (!phonetic) stats.missingIpa++;

    const audioUrl = (v.us && v.us.mp3) || (v.uk && v.uk.mp3) || null;
    if (audioUrl) {
      stats.withAudioUrl++;
      audioUrlMap[dedupKey] = audioUrl;
    }

    const oxExample = pickBestOxfordExample(word, v.examples);
    if (oxExample) stats.withOxfordExample++;

    const avMeaning = lookupAnhViet(avDict, word, pos);
    const oldMeaning = oldRow ? oldRow.meaning : '';

    if (oldMeaning) stats.withBackupMeaning++;
    else if (avMeaning) stats.withAnhVietMeaning++;
    else stats.missingMeaning++;

    if (!oldRow) stats.newFromOx5k++;

    const hardFlags = [];
    if (!phonetic) hardFlags.push('missing_ipa');
    if (!oxExample) hardFlags.push('needs_example_en');
    if (!oldMeaning && !avMeaning) hardFlags.push('missing_vi_meaning');
    if (!oldRow) hardFlags.push('new_from_ox5k');

    stats.byLevel[level]++;

    candidates.push({
      key: dedupKey,
      word,
      cefr_level: level,
      part_of_speech: pos,
      phonetic,
      audio_url: audioUrl,
      ox_example_en: oxExample,
      ox_examples_pool: Array.isArray(v.examples)
        ? v.examples.map(sanitizeText).filter(Boolean).slice(0, 4)
        : [],
      av_meaning_hint: avMeaning,
      old_meaning: oldMeaning,
      old_example_en: oldRow ? oldRow.exampleEn : '',
      old_example_vi: oldRow ? oldRow.exampleVi : '',
      old_topic: oldRow ? oldRow.topic : '',
      hard_flags: hardFlags,
    });
  }

  fs.writeFileSync(
    path.join(OUT_DIR, 'step1_candidates.json'),
    JSON.stringify(candidates, null, 2),
    'utf8',
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'audio_url_map.json'),
    JSON.stringify(audioUrlMap, null, 2),
    'utf8',
  );

  console.log('\n=== KẾT QUẢ BƯỚC 2 (step1_prepare.js) ===');
  console.log(JSON.stringify({ totalCandidates: candidates.length, ...stats }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
