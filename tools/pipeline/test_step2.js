/**
 * Bộ kiểm thử nhanh (Verification Test) cho Bước 3 (step2_curate.js).
 * Chạy:
 *   node tools/pipeline/test_step2.js
 *   node tools/pipeline/test_step2.js --word flash
 *   node tools/pipeline/test_step2.js --topic "Travel & Transportation"
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../pipeline_out');
const CANDIDATES_PATH = path.join(OUT_DIR, 'step1_candidates.json');
const CURATED_PATH = path.join(OUT_DIR, 'step2_curated.json');

const STANDARD_TOPICS = new Set([
  'Daily Life & Routines',
  'Travel & Transportation',
  'People & Relationships',
  'Education & Work',
  'Food & Health',
  'Home & Environment',
  'Entertainment & Media',
  'Communication & Feelings',
  'Academic & Education',
  'Business & Workplace',
  'Health & Environment',
  'Media & Culture',
  'Personal & Social Psychology',
  'Science & Technology',
  'Society & Law',
  'Travel & Global Issues',
]);

const SPOT_CHECK_WORDS = [
  'abandon', 'abroad', 'admit', 'advise', 'academic', 'against',
  'bend', 'born', 'clear', 'drink', 'establish', 'export',
  'flash', 'grey', 'reduction', 'store', 'track', 'trade',
];

function main() {
  assert(fs.existsSync(CANDIDATES_PATH), 'Thiếu step1_candidates.json');
  assert(fs.existsSync(CURATED_PATH), 'Thiếu step2_curated.json — hãy chạy step2_curate.js trước');

  const candidates = JSON.parse(fs.readFileSync(CANDIDATES_PATH, 'utf8'));
  const candMap = new Map(candidates.map((c) => [c.key, c]));
  const curated = JSON.parse(fs.readFileSync(CURATED_PATH, 'utf8'));

  assert(curated.length > 0, 'step2_curated.json đang rỗng');

  const fitDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const topicDist = {};
  let changedTopics = 0;
  let keptOxfordEx = 0;

  for (const item of curated) {
    const orig = candMap.get(item.key);
    assert(orig, `Key không khớp step1_candidates: ${item.key}`);

    // Kiểm tra 5 trường khóa cứng tuyệt đối không bị LLM sửa đổi
    assert.strictEqual(item.word, orig.word, `word bị thay đổi: ${item.key}`);
    assert.strictEqual(item.cefr_level, orig.cefr_level, `cefr_level bị thay đổi: ${item.key}`);
    assert.strictEqual(item.part_of_speech, orig.part_of_speech, `pos bị thay đổi: ${item.key}`);
    assert.strictEqual(item.phonetic, orig.phonetic, `phonetic bị thay đổi: ${item.key}`);
    assert.strictEqual(item.audio_url, orig.audio_url, `audio_url bị thay đổi: ${item.key}`);

    // Kiểm tra ràng buộc chủ đề & nội dung
    assert(STANDARD_TOPICS.has(item.best_topic), `best_topic ngoài 16 chủ đề: '${item.best_topic}' (${item.key})`);
    assert(STANDARD_TOPICS.has(item.fallback_topic), `fallback_topic ngoài 16 chủ đề: '${item.fallback_topic}' (${item.key})`);
    assert(Number.isInteger(item.topic_fit) && item.topic_fit >= 1 && item.topic_fit <= 5, `topic_fit sai: ${item.topic_fit}`);
    assert(Number.isInteger(item.fallback_fit) && item.fallback_fit >= 1 && item.fallback_fit <= 5, `fallback_fit sai: ${item.fallback_fit}`);
    assert(item.topic_fit >= item.fallback_fit, `topic_fit < fallback_fit: ${item.key}`);
    assert(item.vietnamese_meaning && item.vietnamese_meaning.length <= 255, `vietnamese_meaning lỗi: ${item.key}`);
    assert(item.example_en && !/[\u2000-\u200B\t\n]/.test(item.example_en), `example_en chứa ký tự bẩn: ${item.key}`);
    assert(/[.!?]["']?$/.test(item.example_en), `example_en thiếu dấu kết câu: ${item.key}`);
    assert(item.example_vi && !/[\u2000-\u200B\t\n]/.test(item.example_vi), `example_vi chứa ký tự bẩn: ${item.key}`);

    fitDist[item.topic_fit]++;
    topicDist[item.best_topic] = (topicDist[item.best_topic] || 0) + 1;
    if (item.old_topic && item.old_topic !== item.best_topic) changedTopics++;
    if (item.kept_oxford_example) keptOxfordEx++;
  }

  console.log(`[PASS] ${curated.length}/${candidates.length} từ đã chấm đạt 100% kiểm tra toàn vẹn (0 trường bị sửa lén, 0 chủ đề lạ, 0 ký tự bẩn).`);
  console.log(`Phân bố topic_fit (1-5):`, fitDist);
  console.log(`Đổi chủ đề so với bản cũ: ${changedTopics} | Giữ nguyên ví dụ Oxford: ${keptOxfordEx}/${curated.length}`);

  // Chế độ soi 1 từ: --word <từ>
  const wordIdx = process.argv.indexOf('--word');
  if (wordIdx !== -1 && process.argv[wordIdx + 1]) {
    const q = process.argv[wordIdx + 1].toLowerCase();
    const hits = curated.filter((x) => x.word.toLowerCase() === q);
    console.log(`\n=== Soi từ '${q}' (${hits.length} kết quả) ===`);
    console.log(JSON.stringify(hits, null, 2));
    return;
  }

  // Chế độ soi theo chủ đề: --topic "<tên chủ đề>"
  const topicIdx = process.argv.indexOf('--topic');
  if (topicIdx !== -1 && process.argv[topicIdx + 1]) {
    const tq = process.argv[topicIdx + 1].toLowerCase();
    const hits = curated
      .filter((x) => x.best_topic.toLowerCase().includes(tq))
      .sort((a, b) => b.topic_fit - a.topic_fit);
    console.log(`\n=== Từ thuộc chủ đề khớp '${tq}' (${hits.length} từ, top 25) ===`);
    for (const h of hits.slice(0, 25)) {
      console.log(`  [fit=${h.topic_fit}] ${h.cefr_level} ${h.word} (${h.part_of_speech}) = ${h.vietnamese_meaning}`);
    }
    return;
  }

  // Mặc định: đối chiếu Trước/Sau các từ từng bị gán lệch chủ đề nặng nhất
  console.log('\n=== Đối chiếu Trước/Sau các từ từng bị lệch chủ đề / lỗi nghĩa ===');
  for (const w of SPOT_CHECK_WORDS) {
    const row = curated.find((c) => c.word.toLowerCase() === w);
    if (!row) continue;
    const arrow = row.old_topic ? `${row.old_topic}  ==>  ${row.best_topic}` : `(mới) ==> ${row.best_topic}`;
    console.log(`\n• ${row.word} (${row.cefr_level}, ${row.part_of_speech}) [fit=${row.topic_fit}, fb=${row.fallback_topic}:${row.fallback_fit}]`);
    console.log(`  Chủ đề : ${arrow}`);
    console.log(`  Nghĩa  : ${row.old_meaning || '(trống)'}  ==>  ${row.vietnamese_meaning}`);
    console.log(`  Ví dụ  : ${row.example_en}`);
    console.log(`  Dịch   : ${row.example_vi}`);
  }
}

main();
