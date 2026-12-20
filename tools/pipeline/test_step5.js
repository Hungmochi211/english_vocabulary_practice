/**
 * Bộ kiểm thử (Verification Test) cho Bước 5B (tools/lesson_curriculum.json).
 * Chạy:
 *   node tools/pipeline/test_step5.js
 *   node tools/pipeline/test_step5.js --topic "Daily Life"
 *   node tools/pipeline/test_step5.js --lesson A1 "Daily Life" 1
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CURRICULUM_PATH = path.join(ROOT, 'lesson_curriculum.json');
const FINAL_JSON_PATH = path.join(ROOT, 'pipeline_out', 'step3_final.json');

const CONTENT_POS = new Set(['n.', 'v.', 'adj.']);

function main() {
  assert(fs.existsSync(CURRICULUM_PATH), 'Thiếu tools/lesson_curriculum.json');
  assert(fs.existsSync(FINAL_JSON_PATH), 'Thiếu step3_final.json');

  const curriculum = JSON.parse(fs.readFileSync(CURRICULUM_PATH, 'utf8'));
  const allRows = JSON.parse(fs.readFileSync(FINAL_JSON_PATH, 'utf8'));
  const rowMap = new Map(allRows.map((r) => [r.key, r]));

  assert(Array.isArray(curriculum.lessons) && curriculum.lessons.length > 0, 'Giáo trình rỗng');

  // Nhóm theo (cefrLevel, topic) để kiểm tra quy tắc bài cuối <= 20, bài trước <= 18, 0 trùng word trong cụm
  const byCluster = new Map();
  let functionWordLeaks = 0;

  for (const les of curriculum.lessons) {
    const cKey = `${les.cefrLevel}||${les.topic}`;
    if (!byCluster.has(cKey)) byCluster.set(cKey, []);
    byCluster.get(cKey).push(les);

    assert(les.title && les.themeVi, `Thiếu tiêu đề ở ${cKey} #${les.orderIndex}`);
    assert.strictEqual(les.words.length, les.wordCount, `wordCount lệch ở ${les.title}`);

    for (const w of les.words) {
      const src = rowMap.get(w.key);
      assert(src, `Key không tồn tại trong step3_final: ${w.key}`);
      assert.strictEqual(src.cefr_level, les.cefrLevel, `Lệch level: ${w.key}`);
      assert.strictEqual(src.final_topic, les.topic, `Lệch topic: ${w.key}`);
      if (!CONTENT_POS.has(src.part_of_speech)) functionWordLeaks++;
      assert(src.effective_fit >= 4, `Từ fit < 4 lọt vào bài học: ${w.key} (fit=${src.effective_fit})`);
    }
  }

  assert.strictEqual(functionWordLeaks, 0, `Có ${functionWordLeaks} hư từ lọt vào bài học Flashcard!`);

  for (const [cKey, lessons] of byCluster.entries()) {
    lessons.sort((a, b) => a.orderIndex - b.orderIndex);
    const seenWordsInCluster = new Set();
    lessons.forEach((les, idx) => {
      assert.strictEqual(les.orderIndex, idx + 1, `Sai orderIndex ở ${cKey}`);
      const maxAllowed = idx === lessons.length - 1 ? 20 : 18;
      assert(
        les.wordCount >= 15 && les.wordCount <= maxAllowed,
        `Bài '${les.title}' có ${les.wordCount} từ ngoài ngưỡng 15..${maxAllowed}`,
      );
      for (const w of les.words) {
        const wl = w.word.toLowerCase();
        assert(!seenWordsInCluster.has(wl), `Trùng từ '${w.word}' trong cụm ${cKey}!`);
        seenWordsInCluster.add(wl);
      }
    });
  }

  console.log(
    `[PASS] Giáo trình Micro-themes đạt 100% kiểm định: ${curriculum.totalLessons} bài học | ${curriculum.totalLessonCards} thẻ thực từ (0 hư từ, 0 từ fit<4, 0 trùng word trong cụm, 100% đúng 15-18/20 từ)!`,
  );

  // Chế độ --lesson <LEVEL> "<TOPIC>" <ORDER>
  const lesIdx = process.argv.indexOf('--lesson');
  if (lesIdx !== -1 && process.argv[lesIdx + 1] && process.argv[lesIdx + 2]) {
    const lv = process.argv[lesIdx + 1].toUpperCase();
    const tq = process.argv[lesIdx + 2].toLowerCase();
    const ord = Number(process.argv[lesIdx + 3] || 1);
    const hit = curriculum.lessons.find(
      (l) => l.cefrLevel === lv && l.topic.toLowerCase().includes(tq) && l.orderIndex === ord,
    );
    assert(hit, `Không tìm thấy bài ${lv} / ${tq} #${ord}`);
    console.log(`\n=== ${hit.title} (${hit.wordCount} từ) ===`);
    hit.words.forEach((w, i) => {
      const r = rowMap.get(w.key);
      console.log(`  ${String(i + 1).padStart(2, ' ')}. ${r.word} (${r.part_of_speech}) ${r.phonetic} => ${r.vietnamese_meaning}`);
      console.log(`      EN: ${r.example_en}`);
    });
    return;
  }

  // Chế độ --topic "<TOPIC>"
  const tIdx = process.argv.indexOf('--topic');
  const filterTopic = tIdx !== -1 && process.argv[tIdx + 1] ? process.argv[tIdx + 1].toLowerCase() : 'daily life';

  console.log(`\n=== Danh sách bài học theo Tiểu chủ đề (lọc: '${filterTopic}') ===`);
  for (const l of curriculum.lessons.filter((x) => x.topic.toLowerCase().includes(filterTopic))) {
    const preview = l.words.slice(0, 7).map((w) => `${w.word}(${w.partOfSpeech})`).join(', ');
    console.log(`  [${l.cefrLevel}] ${l.title} (${l.wordCount} từ) -> ${preview}...`);
  }
}

main();
