/**
 * Bộ kiểm thử (Verification Test) cho Bước 4 (Unique-Headword Lessons + otherForms).
 * Chạy:
 *   node tools/pipeline/test_step3.js
 *   node tools/pipeline/test_step3.js --lesson B2 "Health & Environment"
 *   node tools/pipeline/test_step3.js --lesson A2 "Travel & Transportation"
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const OUT_DIR = path.resolve(__dirname, '../pipeline_out');
const FINAL_PATH = path.join(OUT_DIR, 'step3_final.json');

const LEVELS = ['A1', 'A2', 'B1', 'B2'];
const GENERAL_TOPICS = new Set(['Daily Life & Routines', 'Communication & Feelings']);
const STANDARD_TOPICS = [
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
];
const STANDARD_TOPIC_SET = new Set(STANDARD_TOPICS);
const IPA_RE = /^\/.+\/$/;
const DIRTY_WORD_RE = /[\u00A00-9()]/;

function calculateLessonPartition(n) {
  if (n === 0) return { lessonSizes: [], isValid: true };
  if (n < 15) return { lessonSizes: [], isValid: false };
  const minK = Math.max(1, Math.ceil((n - 2) / 18));
  const maxK = Math.floor(n / 15);
  for (let k = minK; k <= maxK; k++) {
    if (k === 1) {
      if (n >= 15 && n <= 20) return { lessonSizes: [n], isValid: true };
      continue;
    }
    const base = Math.floor(n / k);
    const rem = n % k;
    if (base >= 15 && base + (rem > 0 ? 1 : 0) <= 18) {
      return { lessonSizes: Array(k - rem).fill(base).concat(Array(rem).fill(base + 1)), isValid: true };
    }
    for (let last = 15; last <= 20; last++) {
      const remN = n - last;
      if (remN >= (k - 1) * 15 && remN <= (k - 1) * 18) {
        const b = Math.floor(remN / (k - 1));
        const r = remN % (k - 1);
        return { lessonSizes: Array(k - 1 - r).fill(b).concat(Array(r).fill(b + 1)).concat([last]), isValid: true };
      }
    }
  }
  return { lessonSizes: [], isValid: false };
}

function main() {
  assert(fs.existsSync(FINAL_PATH), 'Thiếu step3_final.json — hãy chạy step3_rebalance.js trước');
  const finalRows = JSON.parse(fs.readFileSync(FINAL_PATH, 'utf8'));

  assert(finalRows.length >= 4537, `Số dòng DB quá ít: ${finalRows.length}`);

  // Kiểm tra rock A2 n. có >= 2 sense cho seeder.test.ts
  const rockA2N = finalRows.filter(
    (r) => r.word.toLowerCase() === 'rock' && r.cefr_level === 'A2' && r.part_of_speech === 'n.',
  );
  assert(rockA2N.length >= 2, 'Thiếu nghĩa thứ 2 của rock (A2, n.) cho bài test sense_number');

  const seenKeys = new Set();
  let narrowLeakCount = 0;

  for (const r of finalRows) {
    assert(!seenKeys.has(r.key), `Trùng key: ${r.key}`);
    seenKeys.add(r.key);
    assert(r.word && !DIRTY_WORD_RE.test(r.word), `Từ bẩn: ${r.word}`);
    assert(IPA_RE.test(r.phonetic) && !r.phonetic.includes('*'), `IPA lỗi: ${r.phonetic}`);
    assert(STANDARD_TOPIC_SET.has(r.final_topic), `Chủ đề không hợp lệ: ${r.final_topic}`);
    assert(r.vietnamese_meaning && r.vietnamese_meaning.length <= 255, `Nghĩa lỗi: ${r.key}`);
    assert(r.example_en && !/[\u2000-\u200B\t\n]/.test(r.example_en), `Ví dụ EN bẩn: ${r.key}`);
    assert(r.example_vi && !/[\u2000-\u200B\t\n]/.test(r.example_vi), `Ví dụ VI bẩn: ${r.key}`);
    if (!GENERAL_TOPICS.has(r.final_topic) && r.effective_fit < 4) narrowLeakCount++;
  }

  assert.strictEqual(narrowLeakCount, 0, `Có ${narrowLeakCount} từ fit < 4 lọt vào 14 chủ đề chuyên biệt`);

  // Kiểm tra 100% cụm (level, topic):
  // - Số từ đại diện duy nhất (pos_rank === 0) thỏa phân hoạch 15-20
  // - 0 bài học nào trong toàn hệ thống có 1 từ xuất hiện 2 lần!
  let activeClusters = 0;
  let totalLessons = 0;
  let totalLessonCards = 0;
  let totalOtherForms = 0;

  for (const lv of LEVELS) {
    for (const t of STANDARD_TOPICS) {
      const grpAll = finalRows.filter((r) => r.cefr_level === lv && r.final_topic === t);
      const grpPrimary = grpAll.filter((r) => r.pos_rank === 0);
      const grpOther = grpAll.filter((r) => r.pos_rank > 0);

      const part = calculateLessonPartition(grpPrimary.length);
      assert(part.isValid, `Cụm (${lv}, ${t}) có ${grpPrimary.length} từ đại diện KHÔNG chia được bài 15-20!`);

      // Kiểm tra 100% từ đại diện là duy nhất (0 trùng word trong toàn cụm bài học)
      const uniqueInPrimary = new Set(grpPrimary.map((x) => x.word.toLowerCase()));
      assert.strictEqual(
        uniqueInPrimary.size,
        grpPrimary.length,
        `Cụm (${lv}, ${t}) có từ trùng trong danh sách bài học!`,
      );

      if (grpPrimary.length > 0) {
        activeClusters++;
        totalLessons += part.lessonSizes.length;
        totalLessonCards += grpPrimary.length;
        totalOtherForms += grpOther.length;
      }
    }
  }

  console.log(
    `[PASS] 100% Quality Gate đạt: ${finalRows.length} dòng DB (${totalLessonCards} thẻ học duy nhất + ${totalOtherForms} otherForms) | ${activeClusters} cụm | ${totalLessons} bài học | 0/${totalLessons} bài bị trùng từ khác POS | 0 từ fit<4 lọt chủ đề chuyên biệt!`,
  );

  // Chế độ --lesson <LEVEL> "<TOPIC>"
  const lessonIdx = process.argv.indexOf('--lesson');
  if (lessonIdx !== -1 && process.argv[lessonIdx + 1] && process.argv[lessonIdx + 2]) {
    const lv = process.argv[lessonIdx + 1].toUpperCase();
    const tQuery = process.argv[lessonIdx + 2].toLowerCase();
    const matchedTopic = STANDARD_TOPICS.find((t) => t.toLowerCase().includes(tQuery));
    assert(matchedTopic, `Không tìm thấy chủ đề khớp '${tQuery}'`);

    const grpAll = finalRows.filter((r) => r.cefr_level === lv && r.final_topic === matchedTopic);
    const grpPrimary = grpAll.filter((r) => r.pos_rank === 0);
    const grpOther = grpAll.filter((r) => r.pos_rank > 0);
    const part = calculateLessonPartition(grpPrimary.length);

    const otherMap = new Map();
    for (const o of grpOther) {
      const w = o.word.toLowerCase();
      if (!otherMap.has(w)) otherMap.set(w, []);
      otherMap.get(w).push(o);
    }

    console.log(
      `\n=== BÀI 1 THỰC TẾ: ${lv} - ${matchedTopic} (${grpPrimary.length} thẻ học + ${grpOther.length} otherForms | ${part.lessonSizes.length} bài: [${part.lessonSizes.join(', ')}]) ===`,
    );
    if (grpPrimary.length === 0) {
      console.log('  (Cụm trống ở level này)');
      return;
    }
    grpPrimary.slice(0, part.lessonSizes[0]).forEach((r, idx) => {
      console.log(`  ${String(idx + 1).padStart(2, ' ')}. [fit=${r.effective_fit}] ${r.word} (${r.part_of_speech}) ${r.phonetic} => ${r.vietnamese_meaning}`);
      console.log(`      EN: ${r.example_en}`);
      const others = otherMap.get(r.word.toLowerCase()) || [];
      for (const o of others) {
        console.log(`      ↳ Loại từ khác: [${o.part_of_speech}] ${o.vietnamese_meaning} — "${o.example_en}"`);
      }
    });
    return;
  }

  console.log('\n=== Ma trận bài học cuối cùng: Thẻ học (+otherForms) [Số bài] ===');
  console.log('Topic'.padEnd(30) + LEVELS.map((l) => l.padStart(16)).join('') + ' | Thẻ (DB)');
  console.log('-'.repeat(106));
  for (const t of STANDARD_TOPICS) {
    let line = t.padEnd(30);
    let totCards = 0;
    let totDb = 0;
    for (const lv of LEVELS) {
      const all = finalRows.filter((r) => r.cefr_level === lv && r.final_topic === t);
      const cards = all.filter((r) => r.pos_rank === 0).length;
      const oth = all.length - cards;
      const k = calculateLessonPartition(cards).lessonSizes.length;
      totCards += cards;
      totDb += all.length;
      const cell = cards > 0 ? `${cards}${oth ? `+${oth}` : ''} (${k}b)` : '-';
      line += cell.padStart(16);
    }
    console.log(line + ` | ${totCards} (${totDb})`);
  }
}

main();
