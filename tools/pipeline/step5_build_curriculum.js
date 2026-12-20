/**
 * Step 5B (OpenQuiz-style Curriculum Builder):
 * Gom thực từ cốt lõi (n., v., adj. & fit >= 4) theo từng cụm (cefr_level, topic)
 * thành các bài học theo Tiểu chủ đề / Tình huống giao tiếp cụ thể (Micro-themes),
 * cân bằng từ loại (N/V/Adj), loại bỏ hoàn toàn hư từ ngữ pháp khỏi Flashcard.
 *
 * Output:
 *   - tools/lesson_curriculum.json (nguồn giáo trình cho Seeder & seed:lessons)
 *   - tools/pipeline_out/reports/curriculum_overview.csv (báo cáo duyệt nhanh toàn bộ bài học)
 *
 * Chạy:
 *   node tools/pipeline/step5_build_curriculum.js
 *   node tools/pipeline/step5_build_curriculum.js --level A1   (test riêng A1)
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('../../back-end/node_modules/dotenv');

const ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(ROOT, '..');
const OUT_DIR = path.join(ROOT, 'pipeline_out');
const CACHE_DIR = path.join(OUT_DIR, 'curriculum_cache');
const REPORTS_DIR = path.join(OUT_DIR, 'reports');

const FINAL_JSON_PATH = path.join(OUT_DIR, 'step3_final.json');
const CURRICULUM_OUT_PATH = path.join(ROOT, 'lesson_curriculum.json');

dotenv.config({ path: path.join(REPO_ROOT, 'back-end', '.env') });

const LEVELS = ['A1', 'A2', 'B1', 'B2'];
const CONTENT_POS = new Set(['n.', 'v.', 'adj.']);

// Danh sách các từ quá đa dụng/trống nghĩa trong Daily Life (giữ ở Từ điển, không đưa lên Flashcard Daily Life)
const GENERIC_STOPWORDS = new Set([
  'be', 'have', 'do', 'make', 'get', 'give', 'take', 'put', 'let', 'seem',
  'thing', 'stuff', 'way', 'kind', 'sort', 'type', 'part', 'piece', 'bit',
  'lot', 'set', 'form', 'case', 'fact', 'point', 'side', 'end', 'top',
  'other', 'same', 'different', 'certain', 'various', 'several', 'general',
  'main', 'major', 'minor', 'whole', 'total', 'full', 'own', 'such', 'able',
  'possible', 'impossible', 'likely', 'unlikely', 'sure', 'true', 'false',
  'real', 'right', 'wrong', 'good', 'bad', 'great', 'nice', 'fine', 'ok',
  'big', 'small', 'large', 'little', 'long', 'short', 'high', 'low', 'new', 'old',
]);

const TOPIC_META = [
  { code: 'daily_life', name: 'Daily Life & Routines', maxLessonsPerLevel: 6 },
  { code: 'travel_transport', name: 'Travel & Transportation', maxLessonsPerLevel: 4 },
  { code: 'people_relationships', name: 'People & Relationships', maxLessonsPerLevel: 4 },
  { code: 'education_work', name: 'Education & Work', maxLessonsPerLevel: 5 },
  { code: 'food_health', name: 'Food & Health', maxLessonsPerLevel: 4 },
  { code: 'home_environment', name: 'Home & Environment', maxLessonsPerLevel: 5 },
  { code: 'entertainment_media', name: 'Entertainment & Media', maxLessonsPerLevel: 4 },
  { code: 'communication_feelings', name: 'Communication & Feelings', maxLessonsPerLevel: 5 },
  { code: 'academic_education', name: 'Academic & Education', maxLessonsPerLevel: 4 },
  { code: 'business_workplace', name: 'Business & Workplace', maxLessonsPerLevel: 6 },
  { code: 'health_environment', name: 'Health & Environment', maxLessonsPerLevel: 4 },
  { code: 'media_culture', name: 'Media & Culture', maxLessonsPerLevel: 4 },
  { code: 'personal_social_psychology', name: 'Personal & Social Psychology', maxLessonsPerLevel: 4 },
  { code: 'science_technology', name: 'Science & Technology', maxLessonsPerLevel: 5 },
  { code: 'society_law', name: 'Society & Law', maxLessonsPerLevel: 6 },
  { code: 'travel_global_issues', name: 'Travel & Global Issues', maxLessonsPerLevel: 4 },
];

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\u00A0\u2000-\u200B\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCsv(filePath, headers, rows) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of rows) lines.push(r.map(csvEscape).join(','));
  fs.writeFileSync(filePath, '\uFEFF' + lines.join('\r\n'), 'utf8');
}

function extractJsonObject(rawText) {
  let text = String(rawText || '').trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    text = text.slice(firstBrace, lastBrace + 1);
  }
  return JSON.parse(text);
}

async function callOpenRouter(systemPrompt, userPrompt, models) {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  const baseUrl = (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
  if (!apiKey || apiKey.startsWith('your_')) {
    throw new Error('Thiếu OPENROUTER_API_KEY hợp lệ trong back-end/.env');
  }

  let lastErr = null;
  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:5173',
            'X-Title': `${process.env.OPENROUTER_APP_NAME || 'LexiTag'}-Curriculum-Builder`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
          }),
        });

        if (res.status === 429 || res.status >= 500) {
          const errTxt = await res.text();
          lastErr = new Error(`HTTP ${res.status} (${model}): ${errTxt.slice(0, 200)}`);
          await new Promise((r) => setTimeout(r, 1500 * attempt));
          continue;
        }
        if (!res.ok) {
          const errTxt = await res.text();
          lastErr = new Error(`HTTP ${res.status} (${model}): ${errTxt.slice(0, 200)}`);
          break;
        }
        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (!content) {
          lastErr = new Error(`Empty response from ${model}`);
          continue;
        }
        return { parsed: extractJsonObject(content), modelUsed: model };
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 1200 * attempt));
      }
    }
  }
  throw lastErr || new Error('Tất cả model OpenRouter đều thất bại');
}

function computeTargetLessonCount(poolSize, maxCap) {
  if (poolSize < 15) return 0;
  if (poolSize <= 29) return 1;
  const naturalK = Math.max(2, Math.floor(poolSize / 17));
  return Math.min(maxCap, naturalK);
}

function buildClusterPrompt(level, topicName, targetK, pool) {
  // Đánh số nguyên 1..N để LLM chọn chính xác tuyệt đối, không bị sai chuỗi key
  const compactPool = pool.map((r, idx) => ({
    id: idx + 1,
    word: r.word,
    pos: r.part_of_speech,
    meaning: r.vietnamese_meaning,
    fit: r.effective_fit,
  }));

  const targetWordsPerLesson = targetK === 1
    ? Math.min(18, Math.max(15, pool.length))
    : 16;

  const systemPrompt = `Bạn là chuyên gia thiết kế giáo trình từ vựng tiếng Anh theo tình huống (kiểu OpenQuiz / Duolingo / Cambridge).

NHIỆM VỤ:
Từ danh sách thực từ đầu vào (đánh số id từ 1 đến ${compactPool.length}) thuộc cấp độ ${level}, chủ đề lớn "${topicName}", hãy tuyển chọn và gom thành ĐÚNG ${targetK} bài học theo **Tiểu chủ đề / Tình huống giao tiếp cụ thể (Micro-themes)**.

QUY TẮC BẮT BUỘC:
1. Tạo ĐÚNG ${targetK} bài học trong mảng "lessons".
2. Mỗi bài học phải có:
   - "theme_vi": tên tiểu chủ đề tiếng Việt thật cụ thể, ngắn gọn (3-7 từ, KHÔNG lặp tên chủ đề lớn chung chung, KHÔNG ghi chữ "Bài 1" hay "(A1)"). Ví dụ: "Thời gian, Ngày & Tháng", "Mua sắm & Tiền bạc", "Quần áo & Phụ kiện", "Sân bay & Chuyến bay", "Khám bệnh & Triệu chứng", "Họp hành & Dự án".
   - "word_ids": mảng từ **15 đến 18** số nguyên "id" (lấy chính xác từ danh sách đầu vào; ưu tiên ${targetWordsPerLesson} từ/bài; nếu chỉ có 1 bài và danh sách gốc có 15-20 từ có thể lấy tối đa 20 từ).
3. MỖI BÀI HỌC PHẢI THẬT SỰ ĐỒNG NHẤT VỀ NGỮ CẢNH TÌNH HUỐNG:
   - Toàn bộ 15-18 từ trong cùng 1 bài phải cùng 1 tình huống (vd bài "Thời gian, Ngày & Tháng" chỉ gom morning, afternoon, evening, week, April, June, July, clock, minute, hour, today, tomorrow...; bài "Quần áo & Mua sắm" chỉ gom clothes, dress, jeans, shirt, shoe, boot, bag, shop, buy, pay, price, expensive, cheap...).
   - Tuyệt đối KHÔNG lấy theo thứ tự bảng chữ cái A-Z.
   - Trộn cân bằng Danh từ (n.), Động từ (v.), Tính từ (adj.) trong cùng tình huống để học xong ghép câu được ngay.
   - Bỏ qua các từ không khớp tình huống nếu số từ đầu vào dư.
4. KHÔNG dùng 1 "id" ở 2 bài khác nhau.
5. Trả về DUY NHẤT JSON hợp lệ dạng:
{
  "lessons": [
    { "theme_vi": "...", "word_ids": [4, 15, 29, ...] }
  ]
}`;

  const userPrompt = `Cấp độ: ${level} | Chủ đề lớn: ${topicName} | Số bài cần tạo: ${targetK} | Tổng từ ứng viên: ${compactPool.length}\nDanh sách ứng viên:\n${JSON.stringify(compactPool)}`;
  return { systemPrompt, userPrompt };
}

/**
 * Kiểm định & tự sửa kích thước bài học chuẩn Hiến pháp (15-18 từ, bài cuối <= 20),
 * 0 hallucination, 0 trùng id, yêu cầu >= 80% từ do LLM chọn đúng ngữ nghĩa.
 */
function validateAndRepairCluster(rawLessons, pool, targetK, topicName) {
  const usedIds = new Set();

  const lessons = [];
  const inputList = Array.isArray(rawLessons) ? rawLessons.slice(0, targetK) : [];
  let llmPickedTotal = 0;

  for (let i = 0; i < targetK; i++) {
    const raw = inputList[i] || {};
    let themeVi = sanitizeText(raw.theme_vi || '')
      .replace(/^(bài|lesson)\s*\d+\s*[:–—-]\s*/i, '')
      .replace(/\((A1|A2|B1|B2)\)\s*$/i, '')
      .trim();
    if (!themeVi || themeVi.length < 3) {
      themeVi = targetK === 1 ? topicName : `${topicName} — Phần ${i + 1}`;
    }

    const keys = [];
    const rawIds = Array.isArray(raw.word_ids) ? raw.word_ids : [];
    for (const rawId of rawIds) {
      const idNum = Number(rawId);
      if (!Number.isInteger(idNum) || idNum < 1 || idNum > pool.length) continue;
      if (usedIds.has(idNum)) continue;
      usedIds.add(idNum);
      keys.push(pool[idNum - 1].key);
      llmPickedTotal++;
    }
    lessons.push({ theme_vi: themeVi, keys });
  }

  const minExpectedLlm = Math.floor(targetK * 15 * 0.8);
  if (llmPickedTotal < minExpectedLlm) {
    throw new Error(
      `LLM chỉ chọn được ${llmPickedTotal}/${targetK * 15} từ hợp lệ cho (${topicName}) — cần retry!`,
    );
  }

  const poolMap = new Map(pool.map((r) => [r.key, r]));
  const usedKeys = new Set(lessons.flatMap((l) => l.keys));
  const unused = pool
    .filter((r) => !usedKeys.has(r.key))
    .sort((a, b) => b.effective_fit - a.effective_fit);

  // Cắt bài quá dài (>18 cho bài không cuối, >20 cho bài cuối)
  for (let i = 0; i < lessons.length; i++) {
    const maxLen = i === lessons.length - 1 ? 20 : 18;
    if (lessons[i].keys.length > maxLen) {
      const excess = lessons[i].keys.splice(maxLen);
      for (const k of excess) {
        usedKeys.delete(k);
        unused.push(poolMap.get(k));
      }
    }
  }

  // Bù nhẹ cho bài thiếu 1-2 từ từ unused
  for (let i = 0; i < lessons.length; i++) {
    while (lessons[i].keys.length < 15 && unused.length > 0) {
      const next = unused.shift();
      if (!usedKeys.has(next.key)) {
        usedKeys.add(next.key);
        lessons[i].keys.push(next.key);
      }
    }
    if (lessons[i].keys.length < 15) {
      for (let j = 0; j < lessons.length && lessons[i].keys.length < 15; j++) {
        if (i === j) continue;
        while (lessons[j].keys.length > 15 && lessons[i].keys.length < 15) {
          lessons[i].keys.push(lessons[j].keys.pop());
        }
      }
    }
  }

  for (let i = 0; i < lessons.length; i++) {
    const len = lessons[i].keys.length;
    const maxAllowed = i === lessons.length - 1 ? 20 : 18;
    if (len < 15 || len > maxAllowed) {
      throw new Error(`Cluster (${topicName}) bài ${i + 1} có ${len} từ ngoài ngưỡng 15..${maxAllowed}`);
    }
  }

  return lessons;
}

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

function parseArgs(argv) {
  const args = { level: '', force: false, concurrency: 4 };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--level' && argv[i + 1]) args.level = argv[++i].toUpperCase();
    else if (argv[i] === '--force') args.force = true;
    else if (argv[i] === '--concurrency' && argv[i + 1]) args.concurrency = Number(argv[++i]);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!fs.existsSync(FINAL_JSON_PATH)) {
    throw new Error(`Thiếu ${FINAL_JSON_PATH}. Hãy chạy step3_rebalance.js trước.`);
  }
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });

  const allRows = JSON.parse(fs.readFileSync(FINAL_JSON_PATH, 'utf8'));

  const primaryModel = (process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite').trim();
  const fallbackModels = (process.env.OPENROUTER_FALLBACK_MODELS || 'google/gemini-2.0-flash-001,openai/gpt-4o-mini')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const models = Array.from(new Set([primaryModel, ...fallbackModels]));

  // Chuẩn bị danh sách cụm cần xử lý
  const targetLevels = args.level ? [args.level] : LEVELS;
  const tasks = [];

  for (const level of targetLevels) {
    for (const tm of TOPIC_META) {
      let pool = allRows.filter(
        (r) =>
          r.cefr_level === level &&
          r.final_topic === tm.name &&
          r.pos_rank === 0 &&
          CONTENT_POS.has(r.part_of_speech) &&
          r.effective_fit >= 4,
      );

      // Lọc bỏ các từ quá chung chung khỏi Daily Life & Routines (vẫn giữ nguyên trong bảng vocabularies)
      if (tm.code === 'daily_life') {
        const filtered = pool.filter((r) => !GENERIC_STOPWORDS.has(r.word.toLowerCase()));
        if (filtered.length >= 15) pool = filtered;
      }

      const targetK = computeTargetLessonCount(pool.length, tm.maxLessonsPerLevel);
      if (targetK === 0) continue;

      const cacheFile = path.join(CACHE_DIR, `${level}_${tm.code}.json`);
      tasks.push({ level, tm, pool, targetK, cacheFile });
    }
  }

  console.log(`=== STEP 5B: OPENQUIZ-STYLE MICRO-THEME CURRICULUM BUILDER ===`);
  console.log(`Tổng cụm cần dựng giáo trình: ${tasks.length} | Models: ${models.join(' -> ')}`);

  const startTs = Date.now();
  let doneCount = 0;

  await runPool(tasks, args.concurrency, async (task) => {
    if (!args.force && fs.existsSync(task.cacheFile)) {
      doneCount++;
      return;
    }

    const { systemPrompt, userPrompt } = buildClusterPrompt(
      task.level,
      task.tm.name,
      task.targetK,
      task.pool,
    );

    let repaired = null;
    let modelUsed = '';
    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const tryModels = attempt === 1 ? models : models.slice(1).concat(models[0]);
        const res = await callOpenRouter(systemPrompt, userPrompt, tryModels);
        modelUsed = res.modelUsed;
        repaired = validateAndRepairCluster(
          res.parsed?.lessons,
          task.pool,
          task.targetK,
          task.tm.name,
        );
        break;
      } catch (err) {
        lastErr = err;
      }
    }
    if (!repaired) {
      throw lastErr || new Error(`Failed cluster ${task.level} - ${task.tm.name}`);
    }

    const payload = {
      cefr_level: task.level,
      topic: task.tm.name,
      topic_code: task.tm.code,
      model: modelUsed,
      pool_size: task.pool.length,
      lessons: repaired,
    };
    fs.writeFileSync(task.cacheFile, JSON.stringify(payload, null, 2), 'utf8');
    doneCount++;
    const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
    console.log(
      `[${doneCount}/${tasks.length}] ${task.level} - ${task.tm.name}: ${repaired.length} bài [${repaired.map((l) => l.keys.length).join('+')}] (${elapsed}s)`,
    );
  });

  // Ghép toàn bộ các cụm đã cache thành tools/lesson_curriculum.json (nếu chạy full 4 levels)
  const fullPoolMap = new Map(allRows.map((r) => [r.key, r]));
  const curriculumLessons = [];
  const overviewRows = [];

  for (const level of LEVELS) {
    for (const tm of TOPIC_META) {
      const cacheFile = path.join(CACHE_DIR, `${level}_${tm.code}.json`);
      if (!fs.existsSync(cacheFile)) continue;
      const data = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));

      data.lessons.forEach((les, idx) => {
        const orderIndex = idx + 1;
        const title = `Lesson ${orderIndex}: ${les.theme_vi} (${level})`;
        const words = les.keys.map((k) => {
          const r = fullPoolMap.get(k);
          return {
            key: r.key,
            word: r.word,
            partOfSpeech: r.part_of_speech,
            senseNumber: 1,
          };
        });

        const nCnt = words.filter((w) => w.partOfSpeech === 'n.').length;
        const vCnt = words.filter((w) => w.partOfSpeech === 'v.').length;
        const aCnt = words.filter((w) => w.partOfSpeech === 'adj.').length;

        curriculumLessons.push({
          cefrLevel: level,
          topic: tm.name,
          topicCode: tm.code,
          orderIndex,
          themeVi: les.theme_vi,
          title,
          wordCount: words.length,
          words,
        });

        overviewRows.push([
          level,
          tm.name,
          orderIndex,
          title,
          words.length,
          `${nCnt}n / ${vCnt}v / ${aCnt}adj`,
          words.slice(0, 8).map((w) => w.word).join(', '),
        ]);
      });
    }
  }

  const curriculumOutput = {
    version: '2.0.0',
    generatedAt: new Date().toISOString(),
    totalLessons: curriculumLessons.length,
    totalLessonCards: curriculumLessons.reduce((s, l) => s + l.wordCount, 0),
    lessons: curriculumLessons,
  };

  fs.writeFileSync(CURRICULUM_OUT_PATH, JSON.stringify(curriculumOutput, null, 2), 'utf8');
  writeCsv(
    path.join(REPORTS_DIR, 'curriculum_overview.csv'),
    ['cefr_level', 'topic', 'order_index', 'title', 'word_count', 'pos_mix', 'preview_words'],
    overviewRows,
  );

  console.log('\n=== HOÀN TẤT STEP 5B ===');
  console.log({
    curriculumPath: CURRICULUM_OUT_PATH,
    totalLessons: curriculumOutput.totalLessons,
    totalLessonCards: curriculumOutput.totalLessonCards,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
