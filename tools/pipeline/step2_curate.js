/**
 * Step 3 (Hybrid Offline Pipeline): Batch LLM Curator (Offline)
 * - Đọc: tools/pipeline_out/step1_candidates.json
 * - Gọi OpenRouter (hoặc Gemini) theo batch với JSON Output có kiểm định cứng
 * - Cache từng mục theo `key` trong tools/pipeline_out/cache/curated_items.jsonl (rớt mạng chạy tiếp ngay)
 * - Xuất file gộp: tools/pipeline_out/step2_curated.json
 *
 * Ví dụ chạy:
 *   # Test nhanh 30 từ (gồm các ca từng bị lỗi nặng ở bản cũ):
 *   node tools/pipeline/step2_curate.js --sample 30
 *
 *   # Chạy tiếp thêm 500 từ chưa có trong cache:
 *   node tools/pipeline/step2_curate.js --limit 500
 *
 *   # Chạy toàn bộ 4.537 từ (bỏ qua các từ đã cache):
 *   node tools/pipeline/step2_curate.js
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('../../back-end/node_modules/dotenv');

const ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(ROOT, '..');
const OUT_DIR = path.join(ROOT, 'pipeline_out');
const CACHE_DIR = path.join(OUT_DIR, 'cache');
const CANDIDATES_PATH = path.join(OUT_DIR, 'step1_candidates.json');
const CACHE_JSONL_PATH = path.join(CACHE_DIR, 'curated_items.jsonl');
const MERGED_OUT_PATH = path.join(OUT_DIR, 'step2_curated.json');

dotenv.config({ path: path.join(REPO_ROOT, 'back-end', '.env') });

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

const TOPIC_GUIDELINES = `
Danh sách ĐÚNG 16 chủ đề hợp lệ (PHẢI giữ nguyên chính xác từng ký tự tên tiếng Anh):
1. Daily Life & Routines: sinh hoạt hàng ngày, thời gian, lịch trình, mua sắm thường nhật, đồ vật phổ thông, hành động/trạng thái/tính từ/từ chức năng tổng quát (nơi đặt chuẩn cho từ đa dụng như a, able, act, against, bend, clear, establish nếu không thuộc chủ đề chuyên biệt nào).
2. Travel & Transportation: phương tiện, giao thông, sân bay, nhà ga, khách sạn, hành trình, định hướng đi lại (passport, flight, station, abroad, ticket, vehicle). KHÔNG nhét từ chung như flash, against, export.
3. People & Relationships: gia đình, bạn bè, độ tuổi, nhân thân, hôn nhân, mối quan hệ xã hội thường ngày (adult, parent, neighbor, marry, friendship).
4. Education & Work: trường học phổ thông, học sinh/giáo viên, lớp học, thi cử, nghề nghiệp cơ bản, công việc văn phòng thường ngày (teacher, exam, homework, job, salary, colleague).
5. Food & Health: đồ ăn, thức uống, nấu nướng, nhà hàng, cơ thể người, bệnh thường gặp, khám chữa bệnh cơ bản (apple, cook, meal, doctor, fever, injured, medicine). KHÔNG nhét bend, store.
6. Home & Environment: nhà ở, phòng ốc, nội thất, đồ gia dụng, việc nhà, thời tiết, động vật, cây cối, thiên nhiên thường nhật (kitchen, furniture, rain, forest, garden, pet).
7. Entertainment & Media: phim ảnh, âm nhạc, thể thao, trò chơi, sách truyện, truyền hình giải trí, sở thích (concert, movie, football, actor, novel, hobby).
8. Communication & Feelings: giao tiếp, nói/viết/nghe, ngôn ngữ, cảm xúc, thái độ, đồng tình/phản đối, từ nối/thán từ hội thoại (admit, advise, happy, angry, agree, reply, actually).
9. Academic & Education: học thuật bậc cao, nghiên cứu, lập luận, phương pháp, phân tích, khái niệm đại học/khoa học xã hội (academic, thesis, hypothesis, analyze, curriculum, theory, evaluate).
10. Business & Workplace: kinh doanh, tài chính, thương mại, xuất nhập khẩu, quản trị, doanh nghiệp, hợp đồng, đầu tư, marketing (profit, contract, export, import, trade, budget, negotiate, corporate).
11. Health & Environment: y học chuyên sâu, dịch tễ, sức khỏe cộng đồng, biến đổi khí hậu, sinh thái, bảo tồn, ô nhiễm, năng lượng sạch (cancer, infection, climate, pollution, recycle, vaccine, ecosystem). KHÔNG nhét establish, reduction, track.
12. Media & Culture: báo chí, truyền thông đại chúng, nghệ thuật, văn hóa, di sản, truyền thống, bản sắc xã hội (journalism, broadcast, heritage, sculpture, tradition, exhibition, festival).
13. Personal & Social Psychology: tâm lý học, nhân cách, nhận thức, hành vi, động lực, áp lực tâm lý, tương tác xã hội chiều sâu (anxiety, empathy, identity, perception, motivation, prejudice, self-esteem).
14. Science & Technology: khoa học tự nhiên (vật lý, hóa học, sinh học), công nghệ số, phần mềm, phần cứng, kỹ thuật, dữ liệu, phát minh (chemical, algorithm, software, device, frequency, experiment, satellite).
15. Society & Law: pháp luật, tội phạm, tòa án, chính phủ, chính sách, quyền công dân, thể chế, vấn đề xã hội (accuse, court, justice, policy, crime, citizen, parliament, regulation, abandon).
16. Travel & Global Issues: toàn cầu hóa, quan hệ quốc tế, biên giới, di cư, tị nạn, khủng hoảng toàn cầu, cứu trợ nhân đạo, ngoại giao (border, global, refugee, crisis, diplomatic, poverty, aid, international).
`.trim();

const SPOT_CHECK_WORDS = [
  'abandon', 'abroad', 'admit', 'advise', 'academic', 'against',
  'bend', 'born', 'clear', 'drink', 'establish', 'export',
  'flash', 'grey', 'reduction', 'store', 'track', 'trade',
];

const IRREGULAR_FORMS = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  go: ['went', 'gone', 'going', 'goes'],
  do: ['did', 'done', 'does', 'doing'],
  have: ['has', 'had', 'having'],
  get: ['got', 'gotten', 'getting'],
  make: ['made', 'making'],
  take: ['took', 'taken', 'taking'],
  see: ['saw', 'seen', 'seeing'],
  come: ['came', 'coming'],
  buy: ['bought', 'buying'],
  bring: ['brought', 'bringing'],
  think: ['thought', 'thinking'],
  teach: ['taught', 'teaching'],
  catch: ['caught', 'catching'],
  drink: ['drank', 'drunk', 'drinking', 'drinks'],
  eat: ['ate', 'eaten', 'eating'],
  run: ['ran', 'running'],
  write: ['wrote', 'written', 'writing'],
  speak: ['spoke', 'spoken', 'speaking'],
  break: ['broke', 'broken', 'breaking'],
  choose: ['chose', 'chosen', 'choosing'],
  drive: ['drove', 'driven', 'driving'],
  fall: ['fell', 'fallen', 'falling'],
  feel: ['felt', 'feeling'],
  find: ['found', 'finding'],
  fly: ['flew', 'flown', 'flying'],
  forget: ['forgot', 'forgotten', 'forgetting'],
  give: ['gave', 'given', 'giving'],
  grow: ['grew', 'grown', 'growing'],
  hear: ['heard', 'hearing'],
  hold: ['held', 'holding'],
  keep: ['kept', 'keeping'],
  know: ['knew', 'known', 'knowing'],
  leave: ['left', 'leaving'],
  lose: ['lost', 'losing'],
  meet: ['met', 'meeting'],
  pay: ['paid', 'paying'],
  read: ['read', 'reading'],
  ride: ['rode', 'ridden', 'riding'],
  ring: ['rang', 'rung', 'ringing'],
  rise: ['rose', 'risen', 'rising'],
  say: ['said', 'saying'],
  sell: ['sold', 'selling'],
  send: ['sent', 'sending'],
  sing: ['sang', 'sung', 'singing'],
  sit: ['sat', 'sitting'],
  sleep: ['slept', 'sleeping'],
  spend: ['spent', 'spending'],
  stand: ['stood', 'standing'],
  steal: ['stole', 'stolen', 'stealing'],
  swim: ['swam', 'swum', 'swimming'],
  tell: ['told', 'telling'],
  understand: ['understood', 'understanding'],
  wear: ['wore', 'worn', 'wearing'],
  win: ['won', 'winning'],
  foot: ['feet'],
  tooth: ['teeth'],
  man: ['men'],
  woman: ['women'],
  child: ['children'],
  person: ['people'],
  mouse: ['mice'],
  life: ['lives'],
  wife: ['wives'],
  knife: ['knives'],
  leaf: ['leaves'],
  good: ['better', 'best'],
  bad: ['worse', 'worst'],
  far: ['farther', 'further'],
  i: ['i', "i'm", "i've", "i'd", "i'll", 'me', 'my'],
  a: ['a', 'an'],
};

function sanitizeText(raw) {
  return String(raw || '')
    .replace(/[\u00A0\u2000-\u200B\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordMatchesSentence(word, sentence) {
  const s = sentence.toLowerCase();
  const w = word.toLowerCase().trim();
  if (!w) return false;
  if (s.includes(w)) return true;

  const irr = IRREGULAR_FORMS[w];
  if (irr && irr.some((f) => new RegExp(`\\b${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s))) {
    return true;
  }

  // Xử lý từ kết thúc bằng -y -> -ies / -ied (vd cry -> cries/cried, try -> tries/tried)
  const firstToken = w.split(/[\s-]+/)[0];
  if (firstToken.length >= 3 && firstToken.endsWith('y')) {
    const yBase = firstToken.slice(0, -1);
    if (s.includes(yBase + 'ies') || s.includes(yBase + 'ied')) return true;
  }

  // Stem mềm cho các từ chia đuôi (-ed, -ing, -es, -ies, -er, -est)
  if (firstToken.length >= 4) {
    const stem = firstToken.slice(0, firstToken.length - 1);
    if (s.includes(stem)) return true;
  }
  if (firstToken.length >= 5) {
    const stem2 = firstToken.slice(0, firstToken.length - 2);
    if (s.includes(stem2)) return true;
  }
  return false;
}

function parseArgs(argv) {
  const args = {
    sample: 0,
    limit: 0,
    batchSize: 30,
    concurrency: 4,
    model: '',
    force: false,
    dryRun: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sample' && argv[i + 1]) args.sample = Number(argv[++i]);
    else if (a === '--limit' && argv[i + 1]) args.limit = Number(argv[++i]);
    else if (a === '--batch-size' && argv[i + 1]) args.batchSize = Number(argv[++i]);
    else if (a === '--concurrency' && argv[i + 1]) args.concurrency = Number(argv[++i]);
    else if (a === '--model' && argv[i + 1]) args.model = String(argv[++i]);
    else if (a === '--force') args.force = true;
    else if (a === '--dry-run') args.dryRun = true;
  }
  return args;
}

function loadCache(filePath) {
  const map = new Map();
  if (!fs.existsSync(filePath)) return map;
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj && obj.key) map.set(obj.key, obj);
    } catch {
      // Bỏ qua dòng hỏng nếu bị ngắt đột ngột
    }
  }
  return map;
}

function appendCache(filePath, items) {
  if (!items.length) return;
  const payload = items.map((it) => JSON.stringify(it)).join('\n') + '\n';
  fs.appendFileSync(filePath, payload, 'utf8');
}

function buildPrompt(batch) {
  const compactItems = batch.map((c) => ({
    key: c.key,
    word: c.word,
    level: c.cefr_level,
    pos: c.part_of_speech,
    ox_example_en: c.ox_example_en || '',
    meaning_hint: c.old_meaning || c.av_meaning_hint || '',
  }));

  const systemPrompt = `Bạn là chuyên gia biên soạn từ điển tiếng Anh sư phạm theo chuẩn CEFR (Oxford/Cambridge) cho người học Việt Nam.

${TOPIC_GUIDELINES}

QUY TẮC BẮT BUỘC:
1. Với mỗi mục đầu vào, trả về ĐÚNG "key" ban đầu.
2. Phân loại "best_topic" (thuộc đúng 16 chủ đề trên) dựa trên NGHĨA PHỔ BIẾN NHẤT của (word + pos) ở cấp độ CEFR đó.
3. Chấm "topic_fit" từ 1 đến 5:
   - 5: từ lõi trực tiếp của chủ đề đó (vd passport -> Travel, cancer -> Health & Environment, profit -> Business).
   - 4: từ liên quan rõ ràng, tự nhiên khi học trong chủ đề đó.
   - 3: liên quan gián tiếp.
   - 1 hoặc 2: từ tổng quát/trừu tượng/chức năng không thuộc chủ đề hẹp nào -> đặt best_topic = "Daily Life & Routines" hoặc "Communication & Feelings" nếu hợp hơn, tuyệt đối KHÔNG ép vào chủ đề hẹp.
4. Chọn "fallback_topic" (khác best_topic, thuộc 16 chủ đề) + "fallback_fit" (1..5). Nếu không có chủ đề phụ hợp lý thì cho fallback_fit = 1 hoặc 2.
5. "vietnamese_meaning": ngắn gọn, tự nhiên, CHÍNH XÁC theo đúng từ loại "pos" (vd academic [n.] phải là "học giả", KHÔNG được ghi "học thuật"; viết đúng chính tả tiếng Việt, tối đa 1-3 nghĩa phổ biến nhất, cách nhau bởi dấu phẩy).
6. "example_en":
   - NẾU "ox_example_en" đã có sẵn, là câu hoàn chỉnh, dùng đúng từ loại "pos", khớp nghĩa "vietnamese_meaning" và phù hợp cấp độ CEFR -> GIỮ NGUYÊN "ox_example_en".
   - NẾU "ox_example_en" rỗng, hoặc dùng sai từ loại/lệch nghĩa -> viết 1 câu tiếng Anh tự nhiên, rõ ngữ cảnh (context clue), độ dài 6-18 từ, bắt buộc chứa từ gốc (hoặc dạng chia đúng từ loại), kết thúc bằng dấu . ? hoặc !.
7. "example_vi": dịch câu "example_en" sang tiếng Việt tự nhiên, khớp chính xác nghĩa của "vietnamese_meaning".
8. Trả về DUY NHẤT JSON hợp lệ dạng: { "items": [ { "key", "best_topic", "topic_fit", "fallback_topic", "fallback_fit", "vietnamese_meaning", "example_en", "example_vi" } ] }. Không bọc markdown, không giải thích thêm.`;

  const userPrompt = `Xử lý chính xác ${compactItems.length} mục sau:\n${JSON.stringify(compactItems)}`;
  return { systemPrompt, userPrompt };
}

function extractJsonObject(rawText) {
  let text = String(rawText || '').trim();
  // Gỡ markdown fence nếu model lỡ bọc ```json ... ```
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
            'X-Title': `${process.env.OPENROUTER_APP_NAME || 'LexiTag'}-Offline-Curator`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.15,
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
          lastErr = new Error(`HTTP ${res.status} (${model}): ${errTxt.slice(0, 240)}`);
          break; // Sang fallback model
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

function validateAndMergeItem(rawItem, candidate) {
  if (!rawItem || typeof rawItem !== 'object') return { ok: false, reason: 'not_object' };
  const bestTopic = sanitizeText(rawItem.best_topic);
  const fallbackTopic = sanitizeText(rawItem.fallback_topic);
  const topicFit = Number(rawItem.topic_fit);
  const fallbackFit = Number(rawItem.fallback_fit);
  const meaning = sanitizeText(rawItem.vietnamese_meaning).slice(0, 255);
  let exampleEn = sanitizeText(rawItem.example_en);
  const exampleVi = sanitizeText(rawItem.example_vi);

  if (!STANDARD_TOPIC_SET.has(bestTopic)) return { ok: false, reason: `invalid_best_topic:${bestTopic}` };
  if (!STANDARD_TOPIC_SET.has(fallbackTopic)) return { ok: false, reason: `invalid_fallback_topic:${fallbackTopic}` };
  if (!Number.isInteger(topicFit) || topicFit < 1 || topicFit > 5) return { ok: false, reason: `invalid_topic_fit:${topicFit}` };
  if (!Number.isInteger(fallbackFit) || fallbackFit < 1 || fallbackFit > 5) return { ok: false, reason: `invalid_fallback_fit:${fallbackFit}` };
  if (!meaning || meaning.length < 1) return { ok: false, reason: 'empty_meaning' };
  if (!exampleEn || exampleEn.length < 10) return { ok: false, reason: 'empty_example_en' };
  if (!/[.!?]["']?$/.test(exampleEn)) exampleEn = exampleEn + '.';
  if (!wordMatchesSentence(candidate.word, exampleEn)) {
    return { ok: false, reason: `example_missing_word:${candidate.word}` };
  }
  if (!exampleVi || exampleVi.length < 5) return { ok: false, reason: 'empty_example_vi' };

  let finalBestTopic = bestTopic;
  let finalTopicFit = topicFit;
  let finalFallbackTopic = fallbackTopic;
  let finalFallbackFit = fallbackFit;
  if (finalFallbackFit > finalTopicFit) {
    finalBestTopic = fallbackTopic;
    finalTopicFit = fallbackFit;
    finalFallbackTopic = bestTopic;
    finalFallbackFit = topicFit;
  }

  // KHÓA CỨNG 5 trường gốc từ Oxford — tuyệt đối không lấy từ LLM
  return {
    ok: true,
    item: {
      key: candidate.key,
      word: candidate.word,
      cefr_level: candidate.cefr_level,
      part_of_speech: candidate.part_of_speech,
      phonetic: candidate.phonetic,
      audio_url: candidate.audio_url,
      best_topic: finalBestTopic,
      topic_fit: finalTopicFit,
      fallback_topic: finalFallbackTopic,
      fallback_fit: finalFallbackFit,
      vietnamese_meaning: meaning,
      example_en: exampleEn,
      example_vi: exampleVi,
      old_topic: candidate.old_topic || '',
      old_meaning: candidate.old_meaning || '',
      kept_oxford_example: candidate.ox_example_en
        ? exampleEn.toLowerCase() === candidate.ox_example_en.toLowerCase()
        : false,
    },
  };
}

function selectTargetCandidates(candidates, args, cache) {
  if (args.sample > 0) {
    // Luôn ưu tiên đưa các từ spot-check (từng bị lệch chủ đề/lỗi nghĩa) vào mẫu test
    const picked = [];
    const pickedKeys = new Set();
    for (const w of SPOT_CHECK_WORDS) {
      const found = candidates.find((c) => c.word.toLowerCase() === w && !pickedKeys.has(c.key));
      if (found) {
        picked.push(found);
        pickedKeys.add(found.key);
      }
    }
    // Bổ sung thêm đều các cấp A1, A2, B1, B2 cho đủ args.sample
    const step = Math.max(1, Math.floor(candidates.length / Math.max(1, args.sample - picked.length)));
    for (let i = 0; i < candidates.length && picked.length < args.sample; i += step) {
      const c = candidates[i];
      if (!pickedKeys.has(c.key)) {
        picked.push(c);
        pickedKeys.add(c.key);
      }
    }
    return args.force ? picked : picked.filter((c) => !cache.has(c.key));
  }

  let todo = args.force ? candidates : candidates.filter((c) => !cache.has(c.key));
  if (args.limit > 0) todo = todo.slice(0, args.limit);
  return todo;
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

async function main() {
  const args = parseArgs(process.argv);
  if (!fs.existsSync(CANDIDATES_PATH)) {
    throw new Error(`Không tìm thấy ${CANDIDATES_PATH}. Hãy chạy step1_prepare.js trước.`);
  }
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const candidates = JSON.parse(fs.readFileSync(CANDIDATES_PATH, 'utf8'));
  const candidateMap = new Map(candidates.map((c) => [c.key, c]));
  const cache = loadCache(CACHE_JSONL_PATH);

  const primaryModel = (args.model || process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite').trim();
  const fallbackModels = (process.env.OPENROUTER_FALLBACK_MODELS || 'google/gemini-2.0-flash-001,openai/gpt-4o-mini')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const models = Array.from(new Set([primaryModel, ...fallbackModels]));

  const todo = selectTargetCandidates(candidates, args, cache);

  console.log(`=== BƯỚC 3: BATCH LLM CURATOR ===`);
  console.log(`Tổng ứng viên: ${candidates.length} | Đã cache: ${cache.size} | Cần xử lý lượt này: ${todo.length}`);
  console.log(`Models: ${models.join(' -> ')} | Batch size: ${args.batchSize} | Concurrency: ${args.concurrency}`);

  if (args.dryRun) {
    console.log('[DRY-RUN] Không gọi API. Dừng tại đây.');
    return;
  }

  if (todo.length > 0) {
    const batches = [];
    for (let i = 0; i < todo.length; i += args.batchSize) {
      batches.push(todo.slice(i, i + args.batchSize));
    }

    let okCount = 0;
    let failCount = 0;
    const failedKeys = [];
    const startTs = Date.now();

    await runPool(batches, args.concurrency, async (batch, bIdx) => {
      const { systemPrompt, userPrompt } = buildPrompt(batch);
      try {
        const { parsed, modelUsed } = await callOpenRouter(systemPrompt, userPrompt, models);
        const rawList = Array.isArray(parsed?.items) ? parsed.items : [];
        const byKey = new Map(rawList.map((x) => [x?.key, x]));

        const validItems = [];
        const batchRejects = [];
        for (const cand of batch) {
          const rawItem = byKey.get(cand.key);
          const check = validateAndMergeItem(rawItem, cand);
          if (check.ok) {
            validItems.push(check.item);
            cache.set(cand.key, check.item);
          } else {
            batchRejects.push(`${cand.word}(${check.reason})`);
            failedKeys.push(cand.key);
          }
        }

        appendCache(CACHE_JSONL_PATH, validItems);
        okCount += validItems.length;
        failCount += batchRejects.length;

        const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
        console.log(
          `[Batch ${bIdx + 1}/${batches.length}] model=${modelUsed} | OK=${validItems.length}/${batch.length} | Tổng=${okCount}/${todo.length} (${elapsed}s)` +
            (batchRejects.length ? ` | Reject: ${batchRejects.slice(0, 4).join(', ')}` : ''),
        );
      } catch (err) {
        failCount += batch.length;
        batch.forEach((c) => failedKeys.push(c.key));
        console.error(`[Batch ${bIdx + 1}/${batches.length}] LỖI: ${err.message}`);
      }
    });

    // Tự động retry 1 lượt nhỏ cho các từ bị reject/rớt trong lượt đầu (tối đa 120 từ)
    if (failedKeys.length > 0 && failedKeys.length <= 120) {
      const retryCands = failedKeys
        .map((k) => candidateMap.get(k))
        .filter((c) => c && !cache.has(c.key));
      if (retryCands.length > 0) {
        console.log(`\n-> Tự động retry ${retryCands.length} từ bị reject ở lượt 1...`);
        for (let i = 0; i < retryCands.length; i += 15) {
          const miniBatch = retryCands.slice(i, i + 15);
          const { systemPrompt, userPrompt } = buildPrompt(miniBatch);
          try {
            const { parsed } = await callOpenRouter(systemPrompt, userPrompt, models);
            const rawList = Array.isArray(parsed?.items) ? parsed.items : [];
            const byKey = new Map(rawList.map((x) => [x?.key, x]));
            const recovered = [];
            for (const cand of miniBatch) {
              const check = validateAndMergeItem(byKey.get(cand.key), cand);
              if (check.ok) {
                recovered.push(check.item);
                cache.set(cand.key, check.item);
              }
            }
            appendCache(CACHE_JSONL_PATH, recovered);
            console.log(`   Retry recovered ${recovered.length}/${miniBatch.length}`);
          } catch (err) {
            console.error(`   Retry error: ${err.message}`);
          }
        }
      }
    }
  }

  // Xuất file gộp theo thứ tự ổn định từ step1_candidates.json
  const merged = [];
  for (const c of candidates) {
    const item = cache.get(c.key);
    if (item) {
      if (item.fallback_fit > item.topic_fit) {
        const tmpT = item.best_topic;
        const tmpF = item.topic_fit;
        item.best_topic = item.fallback_topic;
        item.topic_fit = item.fallback_fit;
        item.fallback_topic = tmpT;
        item.fallback_fit = tmpF;
      }
      merged.push(item);
    }
  }
  fs.writeFileSync(MERGED_OUT_PATH, JSON.stringify(merged, null, 2), 'utf8');

  console.log(`\n=== HOÀN TẤT BƯỚC 3 ===`);
  console.log(`Đã lưu ${merged.length}/${candidates.length} từ đã chấm điểm vào ${MERGED_OUT_PATH}`);
  if (merged.length < candidates.length) {
    console.log(`Còn thiếu ${candidates.length - merged.length} từ — chạy lại lệnh 'node tools/pipeline/step2_curate.js' để chạy tiếp phần còn lại.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
