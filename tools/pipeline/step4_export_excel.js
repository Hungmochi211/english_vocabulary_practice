/**
 * Step 5 (Hybrid Offline Pipeline):
 * Xuất file chuẩn hóa cuối cùng:
 *   - tools/oxford_3000_vocabulary.xlsx (đúng 9 cột chuẩn Hiến pháp, 4 sheet A1, A2, B1, B2)
 *   - tools/topic_semantic_map.json (đồng bộ khóa sheet|id|word|pos -> topic)
 *   - tools/audio_url_map.json (URL tĩnh .mp3 Oxford theo word||level||pos để seeder nạp vào cột audio_url)
 */

const fs = require('fs');
const path = require('path');
const ExcelJS = require('../../back-end/node_modules/exceljs');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'pipeline_out');
const FINAL_JSON_PATH = path.join(OUT_DIR, 'step3_final.json');

const TARGET_XLSX_PATH = path.join(ROOT, 'oxford_3000_vocabulary.xlsx');
const TARGET_SEMANTIC_MAP_PATH = path.join(ROOT, 'topic_semantic_map.json');
const TARGET_AUDIO_MAP_PATH = path.join(ROOT, 'audio_url_map.json');

const HEADERS = [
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

async function main() {
  if (!fs.existsSync(FINAL_JSON_PATH)) {
    throw new Error(`Thiếu ${FINAL_JSON_PATH}. Hãy chạy step3_rebalance.js trước.`);
  }

  const finalRows = JSON.parse(fs.readFileSync(FINAL_JSON_PATH, 'utf8'));
  const wb = new ExcelJS.Workbook();
  wb.creator = 'English Vocabulary Practice - Hybrid Offline Pipeline';
  wb.created = new Date();

  const semanticMap = {};
  const audioUrlMap = {};
  const sheetCounts = {};

  for (const level of LEVELS) {
    const ws = wb.addWorksheet(level);
    ws.addRow(HEADERS);

    // Style header gọn nhẹ cho dễ đọc khi mở bằng Excel
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };
    ws.columns = [
      { width: 8 },
      { width: 20 },
      { width: 12 },
      { width: 16 },
      { width: 22 },
      { width: 36 },
      { width: 55 },
      { width: 55 },
      { width: 28 },
    ];

    const lvRows = finalRows.filter((r) => r.cefr_level === level);
    sheetCounts[level] = lvRows.length;

    lvRows.forEach((r, idx) => {
      const rid = idx + 1;
      ws.addRow([
        rid,
        r.word,
        r.cefr_level,
        r.part_of_speech,
        r.phonetic,
        r.vietnamese_meaning,
        r.example_en,
        r.example_vi,
        r.final_topic,
      ]);

      semanticMap[`${level}|${rid}|${r.word}|${r.part_of_speech}`] = r.final_topic;
      if (r.audio_url) {
        const audioKey = `${r.word.toLowerCase()}||${r.cefr_level}||${r.part_of_speech}`;
        if (!audioUrlMap[audioKey]) {
          audioUrlMap[audioKey] = r.audio_url;
        }
      }
    });
  }

  await wb.xlsx.writeFile(TARGET_XLSX_PATH);
  fs.writeFileSync(TARGET_SEMANTIC_MAP_PATH, JSON.stringify(semanticMap, null, 2), 'utf8');
  fs.writeFileSync(TARGET_AUDIO_MAP_PATH, JSON.stringify(audioUrlMap, null, 2), 'utf8');

  console.log('=== HOÀN TẤT BƯỚC 5: EXPORT EXCEL CHUẨN 9 CỘT ===');
  console.log({
    excelPath: TARGET_XLSX_PATH,
    totalRows: finalRows.length,
    sheetCounts,
    semanticMapEntries: Object.keys(semanticMap).length,
    audioUrlMapEntries: Object.keys(audioUrlMap).length,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
