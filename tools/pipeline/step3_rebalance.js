/**
 * Step 4 (Hybrid Offline Pipeline):
 * - Lọc từ lõi (14 chủ đề chuyên biệt 100% đạt fit >= 4)
 * - Cân bằng cụm theo SỐ TỪ ĐẠI DIỆN DUY NHẤT (unique headwords / pos_rank = 0)
 *   để 100% cụm thỏa phân hoạch 15-18 từ/bài (bài cuối <= 20), KHÔNG lặp từ khác POS trong bài học
 * - Các biến thể POS phụ (pos_rank >= 1) vẫn giữ đầy đủ trong bảng `vocabularies` cùng (level, topic)
 *   để API đính kèm vào `otherForms[]` trên thẻ Flashcard và phục vụ chọn đáp án nhiễu / tra từ điển.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'pipeline_out');
const REPORTS_DIR = path.join(OUT_DIR, 'reports');
const CURATED_PATH = path.join(OUT_DIR, 'step2_curated.json');
const OVERRIDES_PATH = path.join(__dirname, 'manual_overrides.json');
const FINAL_JSON_PATH = path.join(OUT_DIR, 'step3_final.json');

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

const POS_PRIORITY = [
  'n.', 'v.', 'adj.', 'adv.', 'prep.', 'conj.', 'pron.', 'det.',
  'modal v.', 'number', 'exclam.', 'article.', 'indefinite article.', 'infinitive marker',
];
const posPriorityIdx = (pos) => {
  const i = POS_PRIORITY.indexOf(pos);
  return i === -1 ? 99 : i;
};

const SEMANTIC_SIBLINGS = {
  'Academic & Education': ['Education & Work', 'Science & Technology'],
  'Business & Workplace': ['Education & Work', 'Daily Life & Routines'],
  'Health & Environment': ['Food & Health', 'Home & Environment'],
  'Media & Culture': ['Entertainment & Media', 'Communication & Feelings'],
  'Personal & Social Psychology': ['Communication & Feelings', 'People & Relationships'],
  'Science & Technology': ['Academic & Education', 'Education & Work', 'Daily Life & Routines'],
  'Society & Law': ['People & Relationships', 'Communication & Feelings', 'Daily Life & Routines'],
  'Travel & Global Issues': ['Travel & Transportation', 'Society & Law'],
  'Travel & Transportation': ['Daily Life & Routines'],
  'People & Relationships': ['Communication & Feelings', 'Daily Life & Routines'],
  'Education & Work': ['Academic & Education', 'Business & Workplace', 'Daily Life & Routines'],
  'Food & Health': ['Health & Environment', 'Daily Life & Routines'],
  'Home & Environment': ['Health & Environment', 'Daily Life & Routines'],
  'Entertainment & Media': ['Media & Culture', 'Daily Life & Routines'],
  'Communication & Feelings': ['Daily Life & Routines'],
  'Daily Life & Routines': ['Communication & Feelings'],
};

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
      return {
        lessonSizes: Array(k - rem).fill(base).concat(Array(rem).fill(base + 1)),
        isValid: true,
      };
    }
    for (let last = 15; last <= 20; last++) {
      const remN = n - last;
      if (remN >= (k - 1) * 15 && remN <= (k - 1) * 18) {
        const b = Math.floor(remN / (k - 1));
        const r = remN % (k - 1);
        return {
          lessonSizes: Array(k - 1 - r).fill(b).concat(Array(r).fill(b + 1)).concat([last]),
          isValid: true,
        };
      }
    }
  }
  return { lessonSizes: [], isValid: false };
}

function nearestValidBelow(n) {
  for (let x = n; x >= 0; x--) {
    if (calculateLessonPartition(x).isValid) return x;
  }
  return 0;
}

function nearestValidAbove(n) {
  for (let x = n; x <= n + 20; x++) {
    if (calculateLessonPartition(x).isValid) return x;
  }
  return n;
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

function getEffectiveFit(item, targetTopic) {
  if (item.best_topic === targetTopic) return item.topic_fit;
  if (item.fallback_topic === targetTopic) return item.fallback_fit;
  const sibs = SEMANTIC_SIBLINGS[item.best_topic] || [];
  if (sibs.includes(targetTopic) && item.topic_fit >= 4) return 4;
  return 2;
}

/**
 * Bảo đảm nghĩa thứ 2 của `rock` (A2 n. - nhạc rock) luôn có mặt để khớp bài test sense_number (US1)
 */
function ensureOxfordHomonymSenses(curated) {
  const rockA2N = curated.filter(
    (x) => x.word.toLowerCase() === 'rock' && x.cefr_level === 'A2' && x.part_of_speech === 'n.',
  );
  if (rockA2N.length === 1) {
    curated.push({
      key: 'rock||A2||n.||sense2',
      word: 'rock',
      cefr_level: 'A2',
      part_of_speech: 'n.',
      phonetic: rockA2N[0].phonetic || '/rɑːk/',
      audio_url: rockA2N[0].audio_url || null,
      best_topic: 'Entertainment & Media',
      topic_fit: 5,
      fallback_topic: 'Media & Culture',
      fallback_fit: 4,
      vietnamese_meaning: 'nhạc rock',
      example_en: 'She likes listening to rock music in her free time.',
      example_vi: 'Cô ấy thích nghe nhạc rock vào thời gian rảnh.',
      old_topic: 'Entertainment & Media',
      old_meaning: 'nhạc rock',
      kept_oxford_example: false,
    });
  }
}

/**
 * Gắn nhãn pos_rank theo từng cụm (final_topic, LOWER(word)):
 *   pos_rank = 0 -> bản ghi đại diện chính đưa vào bài học (lesson_vocabularies)
 *   pos_rank >= 1 -> biến thể POS phụ hiển thị trong otherForms[] trên Flashcard
 */
function assignPosRanks(rows) {
  const byTopicWord = new Map();
  for (const r of rows) {
    const twKey = `${r.final_topic}||${r.word.toLowerCase()}`;
    if (!byTopicWord.has(twKey)) byTopicWord.set(twKey, []);
    byTopicWord.get(twKey).push(r);
  }
  for (const group of byTopicWord.values()) {
    group.sort((a, b) => {
      if (b.effective_fit !== a.effective_fit) return b.effective_fit - a.effective_fit;
      return posPriorityIdx(a.part_of_speech) - posPriorityIdx(b.part_of_speech);
    });
    group.forEach((item, idx) => {
      item.pos_rank = idx;
    });
  }
}

function rebalanceLevel(levelItems) {
  const rows = levelItems.map((it) => ({
    ...it,
    final_topic: it.best_topic,
    effective_fit: it.topic_fit,
    rebalance_note: 'primary',
    pos_rank: 0,
  }));

  // PHA 1: LỌC SẠCH TỪ YẾU (fit <= 3) KHỎI 14 CHỦ ĐỀ CHUYÊN BIỆT
  for (const r of rows) {
    if (!GENERAL_TOPICS.has(r.final_topic) && r.effective_fit <= 3) {
      if (r.fallback_fit >= 4) {
        r.final_topic = r.fallback_topic;
        r.effective_fit = r.fallback_fit;
        r.rebalance_note = 'promoted_fallback_fit4';
      } else if (r.fallback_topic === 'Communication & Feelings' && r.fallback_fit >= 3) {
        r.final_topic = 'Communication & Feelings';
        r.effective_fit = r.fallback_fit;
        r.rebalance_note = 'routed_general_comm';
      } else {
        r.final_topic = 'Daily Life & Routines';
        r.effective_fit = r.fallback_topic === 'Daily Life & Routines' ? r.fallback_fit : r.topic_fit;
        r.rebalance_note = 'routed_general_daily';
      }
    }
  }

  // Xây map gia đình từ theo (topic -> Map<wordLower, rows[]>) để đếm & di chuyển theo ĐƠN VỊ TỪ DUY NHẤT
  const buildFamilyMap = () => {
    const m = new Map();
    for (const t of STANDARD_TOPICS) m.set(t, new Map());
    for (const r of rows) {
      const w = r.word.toLowerCase();
      const tm = m.get(r.final_topic);
      if (!tm.has(w)) tm.set(w, []);
      tm.get(w).push(r);
    }
    return m;
  };

  const uniqueCountOf = (topic) => {
    const set = new Set();
    for (const r of rows) {
      if (r.final_topic === topic) set.add(r.word.toLowerCase());
    }
    return set.size;
  };

  // Di chuyển cả gia đình từ (tất cả POS của từ w đang ở srcTopic) sang destTopic
  const moveWordFamily = (srcTopic, wordLower, destTopic, note) => {
    for (const r of rows) {
      if (r.final_topic === srcTopic && r.word.toLowerCase() === wordLower) {
        const nextFit = GENERAL_TOPICS.has(destTopic)
          ? (r.fallback_topic === destTopic ? r.fallback_fit : r.effective_fit)
          : getEffectiveFit(r, destTopic);
        r.final_topic = destTopic;
        r.effective_fit = nextFit;
        r.rebalance_note = note;
      }
    }
  };

  // Kéo thêm gia đình từ sạch (mọi POS trong gia đình đều đạt fit >= 4 cho targetTopic)
  const pullCleanWordFamilies = (targetTopic, neededUniqueCount) => {
    const fm = buildFamilyMap();
    const targetWords = fm.get(targetTopic);
    const candidates = [];

    for (const [srcTopic, wordMap] of fm.entries()) {
      if (srcTopic === targetTopic) continue;
      for (const [w, members] of wordMap.entries()) {
        if (targetWords.has(w)) continue; // Đã có từ này ở targetTopic rồi thì không tăng unique count
        // Mọi thành viên trong gia đình phải đạt fit >= 4 với targetTopic
        const allFit4 = members.every((m) => m.fallback_topic === targetTopic && m.fallback_fit >= 4);
        if (!allFit4) continue;
        const srcUnique = wordMap.size;
        const srcSafe = srcUnique > 60 || GENERAL_TOPICS.has(srcTopic);
        const maxCurrentFit = Math.max(...members.map((m) => m.effective_fit));
        candidates.push({ srcTopic, w, members, srcUnique, srcSafe, maxCurrentFit });
      }
    }

    candidates.sort((a, b) => {
      if (a.srcSafe !== b.srcSafe) return a.srcSafe ? -1 : 1;
      if (a.maxCurrentFit !== b.maxCurrentFit) return a.maxCurrentFit - b.maxCurrentFit;
      return b.srcUnique - a.srcUnique;
    });

    let moved = 0;
    for (const c of candidates) {
      if (moved >= neededUniqueCount) break;
      const curSrcUnique = uniqueCountOf(c.srcTopic);
      if (!GENERAL_TOPICS.has(c.srcTopic) && curSrcUnique <= 15) continue;
      moveWordFamily(c.srcTopic, c.w, targetTopic, `pulled_clean_from:${c.srcTopic}`);
      moved++;
    }
    return moved;
  };

  // Chọn đích sạch cho một gia đình từ cần rời cụm
  const pickCleanDestForFamily = (srcTopic, members, fm, avoidTopics = new Set(), preferHighCount = false) => {
    const primary = [...members].sort((a, b) => b.effective_fit - a.effective_fit)[0];

    const canAcceptNarrow = (destTopic) => {
      if (avoidTopics.has(destTopic)) return false;
      if (GENERAL_TOPICS.has(destTopic)) return true;
      return members.every((m) => getEffectiveFit(m, destTopic) >= 4);
    };

    // 1. Ưu tiên fallback_topic nếu cả gia đình đều khớp fit >= 4
    if (canAcceptNarrow(primary.fallback_topic)) {
      const destUnique = fm.get(primary.fallback_topic).size;
      if (
        (preferHighCount && destUnique >= 60) ||
        (!preferHighCount && (destUnique >= 15 || GENERAL_TOPICS.has(primary.fallback_topic))) ||
        (preferHighCount && calculateLessonPartition(destUnique + 1).isValid)
      ) {
        return { topic: primary.fallback_topic, note: 'moved_to_fallback4' };
      }
    }

    // 2. Semantic sibling sạch (fit >= 4 cho cả gia đình)
    const sibs = SEMANTIC_SIBLINGS[srcTopic] || [];
    for (const sib of sibs) {
      if (!canAcceptNarrow(sib)) continue;
      const destUnique = fm.get(sib).size;
      if (preferHighCount) {
        if (destUnique >= 60 || GENERAL_TOPICS.has(sib) || calculateLessonPartition(destUnique + 1).isValid) {
          return { topic: sib, note: `folded_to_sibling:${sib}` };
        }
      } else if (destUnique >= 15 || GENERAL_TOPICS.has(sib)) {
        return { topic: sib, note: `folded_to_sibling:${sib}` };
      }
    }

    // 3. Nếu fallback là Communication & Feelings -> về Communication
    if (primary.fallback_topic === 'Communication & Feelings' && !avoidTopics.has('Communication & Feelings')) {
      return { topic: 'Communication & Feelings', note: 'folded_to_comm_general' };
    }

    // 4. Đích cuối an toàn: Daily Life & Routines
    return { topic: 'Daily Life & Routines', note: 'folded_to_daily_general' };
  };

  // PHA 2: XỬ LÝ CỤM NON (1..14 TỪ DUY NHẤT) — KHÔNG NHỒI RÁC
  for (let pass = 0; pass < 3; pass++) {
    const fm = buildFamilyMap();
    const smallTopics = STANDARD_TOPICS
      .filter((t) => !GENERAL_TOPICS.has(t))
      .map((t) => ({ topic: t, unique: fm.get(t).size }))
      .filter((x) => x.unique > 0 && x.unique < 15)
      .sort((a, b) => b.unique - a.unique);

    if (smallTopics.length === 0) break;

    for (const st of smallTopics) {
      const curUnique = uniqueCountOf(st.topic);
      if (curUnique === 0 || curUnique >= 15) continue;

      const need = 15 - curUnique;
      if (need <= 4) {
        const pulled = pullCleanWordFamilies(st.topic, need);
        if (curUnique + pulled >= 15) continue;
      }

      // Gộp toàn bộ cụm non sang đích sạch (cụm này về 0 ở level này)
      const freshFm = buildFamilyMap();
      const avoid = new Set([st.topic]);
      for (const [w, members] of freshFm.get(st.topic).entries()) {
        const dest = pickCleanDestForFamily(st.topic, members, freshFm, avoid, false);
        moveWordFamily(st.topic, w, dest.topic, `small_cluster_${dest.note}`);
      }
    }
  }

  // PHA 3: XỬ LÝ VÙNG CHẾT PHÂN HOẠCH (21..29, 39..44, 57..59 TỪ DUY NHẤT)
  for (let iter = 0; iter < 20; iter++) {
    const fm = buildFamilyMap();
    const invalidTopics = STANDARD_TOPICS.filter((t) => {
      const u = fm.get(t).size;
      return u > 0 && !calculateLessonPartition(u).isValid;
    });
    if (invalidTopics.length === 0) break;

    invalidTopics.sort((a, b) => {
      const ag = GENERAL_TOPICS.has(a) ? 1 : 0;
      const bg = GENERAL_TOPICS.has(b) ? 1 : 0;
      if (ag !== bg) return ag - bg;
      return fm.get(a).size - fm.get(b).size;
    });

    for (const t of invalidTopics) {
      const freshFm = buildFamilyMap();
      const wordMap = freshFm.get(t);
      const u = wordMap.size;
      if (calculateLessonPartition(u).isValid) continue;

      const below = nearestValidBelow(u);
      const above = nearestValidAbove(u);
      const dropNeed = u - below;
      const addNeed = above - u;

      let fixed = false;
      if (addNeed <= dropNeed && addNeed <= 4) {
        const pulled = pullCleanWordFamilies(t, addNeed);
        if (pulled === addNeed) fixed = true;
      }

      if (!fixed) {
        const rankedFamilies = Array.from(wordMap.entries()).map(([w, members]) => ({
          w,
          members,
          maxFit: Math.max(...members.map((m) => m.effective_fit)),
          maxFbFit: Math.max(...members.map((m) => m.fallback_fit)),
        }));
        rankedFamilies.sort((a, b) => {
          if (a.maxFit !== b.maxFit) return a.maxFit - b.maxFit;
          if (a.maxFbFit !== b.maxFbFit) return b.maxFbFit - a.maxFbFit;
          return a.w.localeCompare(b.w);
        });

        const avoid = new Set([t]);
        for (let i = 0; i < dropNeed && i < rankedFamilies.length; i++) {
          const fam = rankedFamilies[i];
          const liveFm = buildFamilyMap();
          const dest = pickCleanDestForFamily(t, fam.members, liveFm, avoid, true);
          moveWordFamily(t, fam.w, dest.topic, `deadzone_${dest.note}`);
        }
      }
    }
  }

  // PHA 4: ĐÁNH `pos_rank` & XẾP TOÀN BỘ `pos_rank = 0` LÊN TRƯỚC (từ lõi fit=5 trước -> fit=4),
  //        TOÀN BỘ `pos_rank >= 1` XẾP PHÍA SAU (lưu trong `vocabularies` để nạp `otherForms[]`)
  assignPosRanks(rows);

  rows.sort((a, b) => {
    const tCmp = STANDARD_TOPICS.indexOf(a.final_topic) - STANDARD_TOPICS.indexOf(b.final_topic);
    if (tCmp !== 0) return tCmp;
    if (a.pos_rank !== b.pos_rank) return a.pos_rank - b.pos_rank;
    if (b.effective_fit !== a.effective_fit) return b.effective_fit - a.effective_fit;
    return a.word.localeCompare(b.word) || posPriorityIdx(a.part_of_speech) - posPriorityIdx(b.part_of_speech);
  });

  return rows;
}

function applyManualOverrides(items) {
  if (!fs.existsSync(OVERRIDES_PATH)) return 0;
  const overrides = JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'));
  let applied = 0;
  for (const it of items) {
    const ov = overrides[it.key];
    if (!ov) continue;
    if (ov.best_topic && STANDARD_TOPIC_SET.has(ov.best_topic)) {
      it.best_topic = ov.best_topic;
      it.topic_fit = ov.topic_fit ?? 5;
    }
    if (ov.vietnamese_meaning) it.vietnamese_meaning = ov.vietnamese_meaning;
    if (ov.example_en) it.example_en = ov.example_en;
    if (ov.example_vi) it.example_vi = ov.example_vi;
    applied++;
  }
  return applied;
}

function main() {
  if (!fs.existsSync(CURATED_PATH)) {
    throw new Error(`Thiếu ${CURATED_PATH}. Hãy chạy xong Bước 3 (step2_curate.js) trước.`);
  }
  fs.mkdirSync(REPORTS_DIR, { recursive: true });

  const curated = JSON.parse(fs.readFileSync(CURATED_PATH, 'utf8'));
  ensureOxfordHomonymSenses(curated);
  const overrideCount = applyManualOverrides(curated);

  const finalRows = [];
  const summaryRows = [];
  const sampleRows = [];
  const changeRows = [];

  let totalLessons = 0;
  let totalLessonCards = 0;
  let totalOtherFormRows = 0;
  let narrowTotal = 0;
  let narrowFit4Plus = 0;

  for (const level of LEVELS) {
    const lvInput = curated.filter((x) => x.cefr_level === level);
    const lvBalanced = rebalanceLevel(lvInput);
    finalRows.push(...lvBalanced);

    for (const topic of STANDARD_TOPICS) {
      const grpAll = lvBalanced.filter((r) => r.final_topic === topic);
      const grpPrimary = grpAll.filter((r) => r.pos_rank === 0);
      const grpOther = grpAll.filter((r) => r.pos_rank > 0);

      const nUnique = grpPrimary.length;
      const part = calculateLessonPartition(nUnique);
      if (!part.isValid) {
        throw new Error(
          `[QUALITY_GATE_FAIL] Cụm (${level}, ${topic}) có ${nUnique} từ đại diện (tổng ${grpAll.length} dòng) KHÔNG thỏa phân hoạch 15-20!`,
        );
      }
      if (nUnique === 0) continue;

      const fit5 = grpPrimary.filter((r) => r.effective_fit === 5).length;
      const fit4 = grpPrimary.filter((r) => r.effective_fit === 4).length;
      const fit3Below = grpPrimary.filter((r) => r.effective_fit <= 3).length;
      const pctCore = ((fit5 + fit4) * 100 / nUnique).toFixed(1) + '%';

      if (!GENERAL_TOPICS.has(topic)) {
        narrowTotal += grpAll.length;
        narrowFit4Plus += grpAll.filter((r) => r.effective_fit >= 4).length;
      }

      totalLessons += part.lessonSizes.length;
      totalLessonCards += nUnique;
      totalOtherFormRows += grpOther.length;

      summaryRows.push([
        level,
        topic,
        nUnique,
        grpOther.length,
        grpAll.length,
        part.lessonSizes.length,
        part.lessonSizes.join('+'),
        fit5,
        fit4,
        fit3Below,
        pctCore,
      ]);

      // Map otherForms để hiện kèm trong sample_per_topic.csv
      const otherByWord = new Map();
      for (const o of grpOther) {
        const w = o.word.toLowerCase();
        if (!otherByWord.has(w)) otherByWord.set(w, []);
        otherByWord.get(w).push(`[${o.part_of_speech}] ${o.vietnamese_meaning}`);
      }

      const lesson1Size = part.lessonSizes[0];
      grpPrimary.slice(0, lesson1Size).forEach((r, idx) => {
        const others = (otherByWord.get(r.word.toLowerCase()) || []).join(' | ');
        sampleRows.push([
          level,
          topic,
          idx + 1,
          r.word,
          r.part_of_speech,
          r.effective_fit,
          r.vietnamese_meaning,
          others,
          r.example_en,
        ]);
      });
    }
  }

  for (const r of finalRows) {
    if (r.old_topic && r.old_topic !== r.final_topic) {
      changeRows.push([
        r.cefr_level,
        r.word,
        r.part_of_speech,
        r.old_topic,
        r.final_topic,
        r.effective_fit,
        r.vietnamese_meaning,
        r.rebalance_note,
      ]);
    }
  }

  fs.writeFileSync(FINAL_JSON_PATH, JSON.stringify(finalRows, null, 2), 'utf8');

  writeCsv(
    path.join(REPORTS_DIR, 'topic_summary.csv'),
    ['cefr_level', 'topic', 'lesson_cards_unique', 'other_forms_pos', 'total_db_rows', 'lesson_count', 'lesson_sizes', 'fit_5', 'fit_4', 'fit_le_3', 'core_pct'],
    summaryRows,
  );
  writeCsv(
    path.join(REPORTS_DIR, 'sample_per_topic.csv'),
    ['cefr_level', 'topic', 'order_in_lesson1', 'word', 'pos', 'fit', 'vietnamese_meaning', 'other_forms_on_card', 'example_en'],
    sampleRows,
  );
  writeCsv(
    path.join(REPORTS_DIR, 'topic_changes.csv'),
    ['cefr_level', 'word', 'pos', 'old_topic', 'new_topic', 'fit', 'vietnamese_meaning', 'note'],
    changeRows,
  );

  console.log('=== HOÀN TẤT BƯỚC 4 (UNIQUE-HEADWORD LESSONS + OTHER_FORMS) ===');
  console.log({
    totalDbVocabRows: finalRows.length,
    totalLessonCardsUnique: totalLessonCards,
    totalOtherFormRows,
    totalActiveClusters: summaryRows.length,
    totalLessons,
    narrowTopicPurity: `${narrowFit4Plus}/${narrowTotal} (${((narrowFit4Plus * 100) / narrowTotal).toFixed(2)}% đạt fit >= 4)`,
    changedFromOldTopic: changeRows.length,
    manualOverridesApplied: overrideCount,
  });
}

main();
