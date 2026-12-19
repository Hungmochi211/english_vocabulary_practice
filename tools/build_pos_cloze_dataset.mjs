#!/usr/bin/env node
/**
 * Parse docs/quiz_254_four_pos_by_topic_level.md -> tools/pos_cloze_254.json
 * with strict integrity verification (254 families, 1,016 forms, 16 topics).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const SOURCE_MD = path.join(REPO_ROOT, 'docs', 'quiz_254_four_pos_by_topic_level.md');
const OUTPUT_JSON = path.join(REPO_ROOT, 'tools', 'pos_cloze_254.json');

const TOPIC_NAME_TO_CODE = {
  'Daily Life & Routines': 'daily_life',
  'Travel & Transportation': 'travel_transport',
  'People & Relationships': 'people_relationships',
  'Education & Work': 'education_work',
  'Food & Health': 'food_health',
  'Home & Environment': 'home_environment',
  'Entertainment & Media': 'entertainment_media',
  'Communication & Feelings': 'communication_feelings',
  'Academic & Education': 'academic_education',
  'Business & Workplace': 'business_workplace',
  'Health & Environment': 'health_environment',
  'Media & Culture': 'media_culture',
  'Personal & Social Psychology': 'personal_social_psychology',
  'Science & Technology': 'science_technology',
  'Society & Law': 'society_law',
  'Travel & Global Issues': 'travel_global_issues',
};

const POS_ORDER = ['n.', 'v.', 'adj.', 'adv.'];
const CLEAN_WORD_REGEX = /^[a-z]+(?:[-'][a-z]+)*$/;

function sanitizeText(raw) {
  return String(raw ?? '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferMorphologicalSuffix(word, rootWord, pos) {
  if (word === rootWord) return 'zero_derivation';
  if (pos === 'adv.') {
    if (word.endsWith('ically')) return '-ically';
    if (word.endsWith('ably') || word.endsWith('ibly')) return '-ably/-ibly';
    if (word.endsWith('ily')) return '-ily';
    if (word.endsWith('ly')) return '-ly';
  }
  if (pos === 'n.') {
    const nounSuffixes = [
      'ation', 'ition', 'tion', 'sion', 'ment', 'ness', 'ity', 'ance', 'ence',
      'ship', 'hood', 'dom', 'ism', 'ist', 'er', 'or', 'ure', 'age', 'al', 'ry', 'th',
    ];
    for (const suf of nounSuffixes) {
      if (word.endsWith(suf) && word.length > suf.length + 1) return `-${suf}`;
    }
  }
  if (pos === 'adj.') {
    const adjSuffixes = [
      'able', 'ible', 'ical', 'tive', 'sive', 'ive', 'ful', 'less', 'ous',
      'ent', 'ant', 'ary', 'ory', 'ish', 'ic', 'al', 'ed', 'ing', 'y',
    ];
    for (const suf of adjSuffixes) {
      if (word.endsWith(suf) && word.length > suf.length + 1) return `-${suf}`;
    }
  }
  if (pos === 'v.') {
    const verbSuffixes = ['ize', 'ise', 'ify', 'ate', 'en'];
    for (const suf of verbSuffixes) {
      if (word.endsWith(suf) && word.length > suf.length + 1) return `-${suf}`;
    }
  }
  return 'stem_change';
}

function inferGrammarClueTag(targetPos, sentenceTemplate, explanationVi) {
  const exp = explanationVi.toLowerCase();
  const tpl = sentenceTemplate.trim();

  if (targetPos === 'adv.') {
    if (tpl.startsWith('_____') || exp.includes('đầu câu')) {
      return 'sentence_initial_ADV';
    }
    if (exp.includes('trước tính từ') || exp.includes('trước phân từ') || exp.includes('trước trạng từ')) {
      return 'adv_modifies_ADJ_or_ADV';
    }
    if (exp.includes('giữa trợ động từ') || exp.includes('trước động từ chính') || exp.includes('trợ động từ')) {
      return 'aux_ADV_verb';
    }
    return 'verb_manner_ADV';
  }

  if (targetPos === 'n.') {
    if (exp.includes('danh từ ghép') || exp.includes('danh từ phụ')) {
      return 'compound_NOUN';
    }
    if (exp.includes('tính từ') && (exp.includes('mạo từ') || exp.includes('sở hữu') || exp.includes('giới từ'))) {
      return 'det_adj_NOUN';
    }
    if (exp.includes('chủ ngữ')) {
      return 'subject_NOUN';
    }
    return 'det_or_prep_NOUN';
  }

  if (targetPos === 'adj.') {
    if (exp.includes('động từ nối') || exp.includes('bổ ngữ')) {
      return 'linking_verb_ADJ';
    }
    if (exp.includes('sau danh từ') || exp.includes('phân từ')) {
      return 'post_noun_participle_ADJ';
    }
    return 'pre_noun_ADJ';
  }

  // targetPos === 'v.'
  if (exp.includes('khuyết thiếu') || exp.includes('trợ động từ') || exp.includes('to ')) {
    return 'modal_or_to_VERB';
  }
  return 'main_clause_VERB';
}

function parseDataset() {
  if (!fs.existsSync(SOURCE_MD)) {
    throw new Error(`Missing source file: ${SOURCE_MD}`);
  }
  const text = fs.readFileSync(SOURCE_MD, 'utf8');
  const sections = text.split(/^### 2\.\d+\.\s+/m).slice(1);

  const items = [];
  const seenRoots = new Set();
  const seenCodes = new Set();

  for (const sec of sections) {
    const topicName = sanitizeText(sec.split('\n')[0].replace(/\s*\(\d+ câu\)\s*$/, ''));
    const topicCode = TOPIC_NAME_TO_CODE[topicName];
    if (!topicCode) {
      throw new Error(`Unknown topic in markdown: "${topicName}"`);
    }

    const blocks = sec.split(/\*\*Câu (\d+)\.\*\*/).slice(1);
    for (let i = 0; i < blocks.length; i += 2) {
      const sourceOrder = Number(blocks[i]);
      const body = blocks[i + 1];
      const questionCode = `POS-${String(sourceOrder).padStart(3, '0')}`;

      if (seenCodes.has(questionCode)) {
        throw new Error(`Duplicate questionCode: ${questionCode}`);
      }
      seenCodes.add(questionCode);

      const headerMatch = body.match(/^\s*\*\(([^—]+)—([^·]+)·\s*(A1|A2|B1|B2)\)\*/);
      if (!headerMatch) {
        throw new Error(`Cannot parse header for Câu ${sourceOrder}`);
      }
      const rootWord = sanitizeText(headerMatch[1]).toLowerCase();
      const coreMeaningVi = sanitizeText(headerMatch[2]);
      const cefrLevel = headerMatch[3];

      if (!CLEAN_WORD_REGEX.test(rootWord)) {
        throw new Error(`Invalid rootWord "${rootWord}" at Câu ${sourceOrder}`);
      }
      if (seenRoots.has(rootWord)) {
        throw new Error(`Duplicate rootWord "${rootWord}" at Câu ${sourceOrder}`);
      }
      seenRoots.add(rootWord);

      const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const quoteLine = lines.find((l) => l.startsWith('>'));
      const optLine = lines.find((l) => l.startsWith('- **A.**'));
      const ansLine = lines.find((l) => l.startsWith('- **Đáp án:**'));
      const compLine = lines.find((l) => l.startsWith('- **Câu hoàn chỉnh:**'));
      const transLine = lines.find((l) => l.startsWith('- **Dịch nghĩa:**'));
      const meaningsLine = lines.find((l) => l.startsWith('- **Nghĩa 4 từ loại:**'));

      if (!quoteLine || !optLine || !ansLine || !compLine || !transLine || !meaningsLine) {
        throw new Error(`Incomplete fields at Câu ${sourceOrder}`);
      }

      const sentenceTemplate = sanitizeText(quoteLine.replace(/^>\s*/, ''));
      if (!sentenceTemplate.includes('_____')) {
        throw new Error(`Missing blank _____ at Câu ${sourceOrder}`);
      }
      const capitalizeOptions = sentenceTemplate.startsWith('_____');

      const ansMatch = ansLine.match(
        /\*\*([ABCD])\.\s*`([^`]+)`\*\*\s*\([^`]+`(n\.|v\.|adj\.|adv\.)`\)\s*—\s*\*(.+)\*\s*$/,
      );
      if (!ansMatch) {
        throw new Error(`Cannot parse answer line at Câu ${sourceOrder}: ${ansLine}`);
      }
      const targetWord = sanitizeText(ansMatch[2]).toLowerCase();
      const targetPos = ansMatch[3];
      const explanationVi = sanitizeText(ansMatch[4]);

      const completedSentence = sanitizeText(
        compLine.replace(/^- \*\*Câu hoàn chỉnh:\*\*\s*/, '').replace(/\*\*/g, ''),
      );
      const translationVi = sanitizeText(transLine.replace(/^- \*\*Dịch nghĩa:\*\*\s*/, ''));

      const formMatches = [
        ...meaningsLine.matchAll(/`([^`]+)`\s*\((n\.|v\.|adj\.|adv\.),\s*([^)]+)\):\s*([^·\r\n]+)/g),
      ];
      if (formMatches.length !== 4) {
        throw new Error(`Expected 4 forms at Câu ${sourceOrder}, found ${formMatches.length}`);
      }

      const rawForms = formMatches.map((m) => {
        const word = sanitizeText(m[1]).toLowerCase();
        const partOfSpeech = m[2];
        const sourceTag = sanitizeText(m[3]);
        const vietnameseMeaning = sanitizeText(m[4]);
        const sourceType = sourceTag.startsWith('OX') ? 'oxford_3000' : 'extension';

        if (!CLEAN_WORD_REGEX.test(word)) {
          throw new Error(`Unclean form word "${word}" at Câu ${sourceOrder}`);
        }
        return {
          partOfSpeech,
          word,
          vietnameseMeaning,
          sourceType,
          sourceTag,
          morphologicalSuffix: inferMorphologicalSuffix(word, rootWord, partOfSpeech),
        };
      });

      const forms = POS_ORDER.map((pos) => {
        const found = rawForms.find((f) => f.partOfSpeech === pos);
        if (!found) {
          throw new Error(`Missing POS "${pos}" at Câu ${sourceOrder}`);
        }
        return found;
      });

      const targetForm = forms.find(
        (f) => f.partOfSpeech === targetPos && f.word === targetWord,
      );
      if (!targetForm) {
        throw new Error(
          `Target (${targetWord}, ${targetPos}) not found in 4 forms at Câu ${sourceOrder}`,
        );
      }

      const uniqueWordsCount = new Set(forms.map((f) => f.word)).size;
      const hasHomographForms = uniqueWordsCount < 4;
      const markdownHasPosLabels = /\*\((n|v|adj|adv)\.\)\*/.test(optLine);
      if (hasHomographForms !== markdownHasPosLabels) {
        throw new Error(
          `Homograph flag mismatch at Câu ${sourceOrder}: computed=${hasHomographForms}, markdown=${markdownHasPosLabels}`,
        );
      }

      const grammarClueTag = inferGrammarClueTag(targetPos, sentenceTemplate, explanationVi);

      items.push({
        sourceOrder,
        questionCode,
        rootWord,
        coreMeaningVi,
        topicCode,
        topicName,
        cefrLevel,
        hasHomographForms,
        targetPos,
        targetWord,
        sentenceTemplate,
        completedSentence,
        translationVi,
        explanationVi,
        grammarClueTag,
        requiresPosLabel: hasHomographForms,
        capitalizeOptions,
        forms,
      });
    }
  }

  items.sort((a, b) => a.sourceOrder - b.sourceOrder);
  return items;
}

function verifyDataset(items) {
  if (items.length !== 254) {
    throw new Error(`Expected 254 questions, got ${items.length}`);
  }
  let oxCount = 0;
  let extCount = 0;
  let homographCount = 0;
  let capitalizeCount = 0;
  const topics = new Set();
  const clueTags = {};

  for (const item of items) {
    topics.add(item.topicCode);
    if (item.hasHomographForms) homographCount += 1;
    if (item.capitalizeOptions) capitalizeCount += 1;
    clueTags[item.grammarClueTag] = (clueTags[item.grammarClueTag] || 0) + 1;

    for (const f of item.forms) {
      if (f.sourceType === 'oxford_3000') oxCount += 1;
      else extCount += 1;
    }
  }

  if (topics.size !== 16) throw new Error(`Expected 16 topics, got ${topics.size}`);
  if (oxCount !== 510 || extCount !== 506) {
    throw new Error(`Unexpected OX/ext split: ox=${oxCount}, ext=${extCount}`);
  }
  if (homographCount !== 84) {
    throw new Error(`Expected 84 homograph questions, got ${homographCount}`);
  }
  if (capitalizeCount !== 5) {
    throw new Error(`Expected 5 sentence-initial questions, got ${capitalizeCount}`);
  }

  return {
    totalQuestions: items.length,
    totalForms: oxCount + extCount,
    oxfordForms: oxCount,
    extensionForms: extCount,
    topicsCount: topics.size,
    homographCount,
    capitalizeCount,
    grammarClueTagDistribution: clueTags,
  };
}

const verifyOnly = process.argv.includes('--verify');
const items = parseDataset();
const summary = verifyDataset(items);

if (!verifyOnly) {
  const payload = {
    version: '1.0.0',
    source: 'docs/quiz_254_four_pos_by_topic_level.md',
    generatedAt: new Date().toISOString(),
    summary,
    items,
  };
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`[POS_DATASET_BUILT] Wrote ${OUTPUT_JSON}`);
} else {
  console.log('[POS_DATASET_VERIFY_ONLY] Passed all assertions.');
}
console.log(JSON.stringify(summary, null, 2));
