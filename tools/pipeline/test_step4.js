/**
 * Bộ kiểm thử (Verification Test) cho Bước 5 (step4_export_excel.js).
 * Đọc trực tiếp file tools/oxford_3000_vocabulary.xlsx bằng ExcelJS (y hệt seeder Backend)
 * để xác minh 100% đúng 9 cột Hiến pháp, sạch dữ liệu, đồng bộ audio_url_map & topic_semantic_map.
 * Chạy: node tools/pipeline/test_step4.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('../../back-end/node_modules/exceljs');

const ROOT = path.resolve(__dirname, '..');
const XLSX_PATH = path.join(ROOT, 'oxford_3000_vocabulary.xlsx');
const SEMANTIC_MAP_PATH = path.join(ROOT, 'topic_semantic_map.json');
const AUDIO_MAP_PATH = path.join(ROOT, 'audio_url_map.json');

const EXPECTED_HEADERS = [
  'id',
  'word',
  'cefr_level',
  'part_of_speech',
  'phonetic',
  'vietnamese_meaning',
  'example_en',
  'example_vi',
  'topic',
];
const LEVELS = ['A1', 'A2', 'B1', 'B2'];
const VALID_POS = new Set([
  'n.', 'v.', 'adj.', 'adv.', 'prep.', 'conj.', 'pron.', 'det.',
  'modal v.', 'number', 'exclam.', 'article', 'article.',
  'indefinite article.', 'infinitive marker',
]);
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

async function main() {
  assert(fs.existsSync(XLSX_PATH), 'Thiếu tools/oxford_3000_vocabulary.xlsx');
  assert(fs.existsSync(SEMANTIC_MAP_PATH), 'Thiếu tools/topic_semantic_map.json');
  assert(fs.existsSync(AUDIO_MAP_PATH), 'Thiếu tools/audio_url_map.json');

  const semanticMap = JSON.parse(fs.readFileSync(SEMANTIC_MAP_PATH, 'utf8'));
  const audioMap = JSON.parse(fs.readFileSync(AUDIO_MAP_PATH, 'utf8'));

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(XLSX_PATH);

  let totalRows = 0;
  let audioMatched = 0;

  for (const level of LEVELS) {
    const ws = wb.getWorksheet(level);
    assert(ws, `Thiếu sheet ${level}`);

    const actualHeaders = [];
    for (let c = 1; c <= 9; c++) actualHeaders.push(String(ws.getRow(1).getCell(c).value || ''));
    assert.deepStrictEqual(actualHeaders, EXPECTED_HEADERS, `Sheet ${level} sai tên 9 cột chuẩn Hiến pháp!`);
    assert.strictEqual(ws.getRow(1).cellCount, 9, `Sheet ${level} không đúng 9 cột`);

    ws.eachRow((row, rNum) => {
      if (rNum === 1) return;
      totalRows++;
      const rid = row.getCell(1).value;
      const word = String(row.getCell(2).value || '');
      const lv = String(row.getCell(3).value || '');
      const pos = String(row.getCell(4).value || '');
      const phonetic = String(row.getCell(5).value || '');
      const meaning = String(row.getCell(6).value || '');
      const exEn = String(row.getCell(7).value || '');
      const exVi = String(row.getCell(8).value || '');
      const topic = String(row.getCell(9).value || '');

      assert(word && !/[\u00A00-9()]/.test(word), `Sheet ${level} dòng ${rNum}: word bẩn '${word}'`);
      assert.strictEqual(lv, level, `Sheet ${level} dòng ${rNum}: sai cefr_level '${lv}'`);
      assert(VALID_POS.has(pos), `Sheet ${level} dòng ${rNum}: POS không hợp lệ '${pos}'`);
      assert(/^\/.+\/$/.test(phonetic) && !phonetic.includes('*'), `Sheet ${level} dòng ${rNum}: IPA sai '${phonetic}'`);
      assert(meaning.length > 0 && meaning.length <= 255, `Sheet ${level} dòng ${rNum}: meaning lỗi`);
      assert(exEn.length > 0 && !/[\u2000-\u200B\t\n]/.test(exEn), `Sheet ${level} dòng ${rNum}: example_en bẩn`);
      assert(exVi.length > 0 && !/[\u2000-\u200B\t\n]/.test(exVi), `Sheet ${level} dòng ${rNum}: example_vi bẩn`);
      assert(STANDARD_TOPICS.has(topic), `Sheet ${level} dòng ${rNum}: topic ngoài chuẩn '${topic}'`);
      assert.strictEqual(
        semanticMap[`${level}|${rid}|${word}|${pos}`],
        topic,
        `Lệch topic_semantic_map tại ${level}|${rid}|${word}|${pos}`,
      );

      if (audioMap[`${word.toLowerCase()}||${level}||${pos}`]) audioMatched++;
    });
  }

  assert.strictEqual(audioMatched, totalRows, `Thiếu audio_url cho ${totalRows - audioMatched} dòng`);
  console.log(
    `[PASS] tools/oxford_3000_vocabulary.xlsx hợp lệ 100%: ${totalRows} dòng | đúng 9 cột Hiến pháp | 100% khớp topic_semantic_map & audio_url_map (${audioMatched}/${totalRows}).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
