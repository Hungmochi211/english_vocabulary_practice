/**
 * Bộ kiểm thử nhanh (Verification Test) cho Bước 1 & Bước 2 (step1_prepare.js).
 * Chạy: node tools/pipeline/test_step1.js
 * Hỗ trợ soi từ bất kỳ: node tools/pipeline/test_step1.js --word abroad
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../pipeline_out');
const CANDIDATES_PATH = path.join(OUT_DIR, 'step1_candidates.json');
const AUDIO_MAP_PATH = path.join(OUT_DIR, 'audio_url_map.json');

const VALID_POS = new Set([
  'n.', 'v.', 'adj.', 'adv.', 'prep.', 'conj.', 'pron.', 'det.',
  'modal v.', 'number', 'exclam.', 'article', 'article.',
  'indefinite article.', 'infinitive marker',
]);
const VALID_LEVELS = new Set(['A1', 'A2', 'B1', 'B2']);
const IPA_RE = /^\/.+\/$/;
const DIRTY_WORD_RE = /[\u00A00-9()]/;

function main() {
  assert(fs.existsSync(CANDIDATES_PATH), 'Thiếu file step1_candidates.json');
  assert(fs.existsSync(AUDIO_MAP_PATH), 'Thiếu file audio_url_map.json');

  const candidates = JSON.parse(fs.readFileSync(CANDIDATES_PATH, 'utf8'));
  const audioMap = JSON.parse(fs.readFileSync(AUDIO_MAP_PATH, 'utf8'));

  // 1. Kiểm tra tính toàn vẹn dữ liệu theo Hiến pháp
  assert(candidates.length >= 4500, `Số lượng ứng viên quá ít: ${candidates.length}`);

  const seenKeys = new Set();
  let missingExCount = 0;

  for (const c of candidates) {
    assert(c.word && !DIRTY_WORD_RE.test(c.word), `Từ bẩn vi phạm Hiến pháp: '${c.word}'`);
    assert(VALID_LEVELS.has(c.cefr_level), `Level không hợp lệ: '${c.cefr_level}' (${c.word})`);
    assert(VALID_POS.has(c.part_of_speech), `POS không hợp lệ: '${c.part_of_speech}' (${c.word})`);
    assert(IPA_RE.test(c.phonetic) && !c.phonetic.includes('*'), `IPA sai chuẩn: '${c.phonetic}' (${c.word})`);
    assert(typeof c.audio_url === 'string' && c.audio_url.startsWith('https://'), `Thiếu/sai audio_url (${c.word})`);
    assert(!seenKeys.has(c.key), `Trùng key: ${c.key}`);
    seenKeys.add(c.key);
    if (!c.ox_example_en) missingExCount++;
  }

  assert.strictEqual(Object.keys(audioMap).length, candidates.length, 'audio_url_map lệch số lượng');
  assert(missingExCount < 200, `Quá nhiều dòng thiếu ví dụ Oxford: ${missingExCount}`);

  console.log(`[PASS] 100% kiểm tra toàn vẹn đạt (${candidates.length} ứng viên, ${missingExCount} dòng cần Bước 3 bổ sung ví dụ).`);

  // 2. Chế độ soi từ theo tham số --word <từ>
  const wordArgIdx = process.argv.indexOf('--word');
  if (wordArgIdx !== -1 && process.argv[wordArgIdx + 1]) {
    const q = process.argv[wordArgIdx + 1].toLowerCase();
    const matches = candidates.filter((c) => c.word.toLowerCase() === q);
    console.log(`\n=== Soi từ '${q}' (${matches.length} kết quả) ===`);
    console.log(JSON.stringify(matches, null, 2));
    return;
  }

  // 3. Mặc định: in đối chiếu Trước/Sau các từ từng bị lỗi nặng ở bản cũ
  const spotCheckWords = ['abandon', 'abroad', 'admit', 'born', 'grey', 'drink'];
  console.log('\n=== Đối chiếu nhanh các từ từng lỗi ví dụ ở bản cũ ===');
  for (const w of spotCheckWords) {
    const row = candidates.find((c) => c.word.toLowerCase() === w);
    if (!row) continue;
    console.log(`\n• ${row.word} (${row.cefr_level}, ${row.part_of_speech}) ${row.phonetic}`);
    console.log(`  Cũ : ${row.old_example_en || '(trống)'}`);
    console.log(`  Mới: ${row.ox_example_en || '(Bước 3 sẽ sinh mới)'}`);
    console.log(`  MP3: ${row.audio_url}`);
  }
}

main();
