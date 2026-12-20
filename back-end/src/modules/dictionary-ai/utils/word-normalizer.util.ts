import { VALID_PARTS_OF_SPEECH } from '../../vocabulary/entities/vocabulary.entity';
import type { AiContextualWordClassificationResult } from '../../ai-chat/providers/ai-provider.interface';
import type { EstimatedCefrLevel } from '../entities/extended-vocabulary.entity';

export interface NormalizedLookupToken {
  normalized: string;
  isContraction: boolean;
  strippedPossessive: boolean;
}

export interface ValidatedExtendedEntry {
  word: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  estimatedCefr: EstimatedCefrLevel;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  contextualNoteVi: string | null;
  exampleEn: string;
  exampleVi: string;
  topicId: number;
  confidenceScore: number;
}

const VALID_POS_SET = new Set<string>(VALID_PARTS_OF_SPEECH);
const PHONETIC_REGEX = /^\/[^*]+\/$/;
const CLEAN_WORD_REGEX = /^[a-z]+(?:[-' ][a-z]+)*$/;
const CLEAN_TOKEN_REGEX = /^[a-z]+(?:-[a-z]+)*$/;
const CONTRACTION_REGEX = /^[a-z]+(?:'t|'re|'ve|'ll|'d|'m|s's?)$|^(?:let's|it's|that's|what's|who's|there's|here's|he's|she's|can't|won't|shan't)$/i;

const IRREGULAR_LEMMAS: Readonly<Record<string, string>> = {
  was: 'be',
  were: 'be',
  been: 'be',
  am: 'be',
  is: 'be',
  are: 'be',
  has: 'have',
  had: 'have',
  went: 'go',
  gone: 'go',
  saw: 'see',
  seen: 'see',
  took: 'take',
  taken: 'take',
  made: 'make',
  found: 'find',
  thought: 'think',
  bought: 'buy',
  brought: 'bring',
  caught: 'catch',
  taught: 'teach',
  felt: 'feel',
  kept: 'keep',
  left: 'leave',
  lost: 'lose',
  met: 'meet',
  paid: 'pay',
  said: 'say',
  sold: 'sell',
  sent: 'send',
  spent: 'spend',
  stood: 'stand',
  told: 'tell',
  understood: 'understand',
  won: 'win',
  wrote: 'write',
  written: 'write',
  began: 'begin',
  begun: 'begin',
  broke: 'break',
  broken: 'break',
  chose: 'choose',
  chosen: 'choose',
  came: 'come',
  did: 'do',
  done: 'do',
  drew: 'draw',
  drove: 'drive',
  ate: 'eat',
  eaten: 'eat',
  fell: 'fall',
  flew: 'fly',
  forgot: 'forget',
  gave: 'give',
  given: 'give',
  grew: 'grow',
  heard: 'hear',
  held: 'hold',
  knew: 'know',
  known: 'know',
  ran: 'run',
  sang: 'sing',
  sat: 'sit',
  slept: 'sleep',
  spoke: 'speak',
  spoken: 'speak',
  swam: 'swim',
  wore: 'wear',
  children: 'child',
  people: 'person',
  men: 'man',
  women: 'woman',
  feet: 'foot',
  teeth: 'tooth',
  mice: 'mouse',
};

const TRICKY_NO_STEM_WORDS = new Set<string>([
  'hardly',
  'lately',
  'nearly',
  'really',
  'only',
  'early',
  'friendly',
  'lovely',
  'likely',
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'news',
  'series',
  'species',
  'business',
  'process',
  'progress',
  'address',
  'success',
  'access',
  'less',
  'this',
  'his',
  'its',
  'us',
  'as',
  'yes',
  'morning',
  'evening',
  'building',
  'meeting',
  'training',
  'meaning',
  'feeling',
  'nothing',
  'something',
  'everything',
  'anything',
  'during',
]);

export function sanitizeCleanLemma(raw: string): string {
  return raw
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeLookupToken(raw: string): NormalizedLookupToken | null {
  if (typeof raw !== 'string') return null;

  let cleaned = raw
    .replace(/\u00A0/g, ' ')
    .trim()
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9']+$/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/'$/g, '')
    .toLowerCase();

  if (!cleaned) return null;

  // Reject any digits, underscores, parentheses, or non-ASCII letters
  if (/[^a-z'-]/.test(cleaned)) {
    return null;
  }

  // Handle common contractions first (do not treat as dictionary headword)
  if (cleaned.includes("'")) {
    if (cleaned.endsWith("'s") && cleaned.length >= 4) {
      const stem = cleaned.slice(0, -2);
      const isCommonPronounContraction = new Set(['it', 'he', 'she', 'that', 'what', 'who', 'there', 'here', 'let']).has(stem);
      if (isCommonPronounContraction) {
        return { normalized: cleaned, isContraction: true, strippedPossessive: false };
      }
      if (CLEAN_TOKEN_REGEX.test(stem)) {
        return { normalized: stem, isContraction: false, strippedPossessive: true };
      }
    }
    if (CONTRACTION_REGEX.test(cleaned)) {
      return { normalized: cleaned, isContraction: true, strippedPossessive: false };
    }
    return null;
  }

  if (!CLEAN_TOKEN_REGEX.test(cleaned)) {
    return null;
  }

  return { normalized: cleaned, isContraction: false, strippedPossessive: false };
}

/**
 * Conservative English inflection candidates strictly for exact DB lookup.
 * Never strips -ly to avoid mapping distinct adverbs (e.g. hardly -> hard).
 */
export function buildLocalStemCandidates(word: string): string[] {
  const lower = word.trim().toLowerCase();
  if (!lower || lower.length < 3 || TRICKY_NO_STEM_WORDS.has(lower)) {
    return [];
  }

  const out = new Set<string>();
  const irregular = IRREGULAR_LEMMAS[lower];
  if (irregular && irregular !== lower) {
    out.add(irregular);
    return Array.from(out);
  }

  if (lower.endsWith('ies') && lower.length > 4) {
    out.add(`${lower.slice(0, -3)}y`);
  }
  if (lower.endsWith('es') && lower.length > 4) {
    out.add(lower.slice(0, -2));
    out.add(lower.slice(0, -1));
  } else if (
    lower.endsWith('s') &&
    lower.length > 3 &&
    !lower.endsWith('ss') &&
    !lower.endsWith('us') &&
    !lower.endsWith('is')
  ) {
    out.add(lower.slice(0, -1));
  }

  if (lower.endsWith('ied') && lower.length > 4) {
    out.add(`${lower.slice(0, -3)}y`);
  } else if (lower.endsWith('ed') && lower.length > 4) {
    const baseEd = lower.slice(0, -2);
    out.add(baseEd);
    out.add(lower.slice(0, -1)); // created -> create
    if (baseEd.length >= 3 && baseEd[baseEd.length - 1] === baseEd[baseEd.length - 2]) {
      out.add(baseEd.slice(0, -1)); // stopped -> stop
    }
  }

  if (lower.endsWith('ing') && lower.length > 5) {
    const baseIng = lower.slice(0, -3);
    out.add(baseIng);
    out.add(`${baseIng}e`); // making -> make
    if (baseIng.length >= 3 && baseIng[baseIng.length - 1] === baseIng[baseIng.length - 2]) {
      out.add(baseIng.slice(0, -1)); // running -> run
    }
  }

  out.delete(lower);
  return Array.from(out).filter((c) => c.length >= 2 && CLEAN_TOKEN_REGEX.test(c));
}

export function mapEstimatedCefrToEnum(rawCefr: string): {
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  estimatedCefr: EstimatedCefrLevel;
} {
  const upper = (rawCefr ?? 'B2').trim().toUpperCase();
  if (upper === 'A1' || upper === 'A2' || upper === 'B1' || upper === 'B2') {
    return { cefrLevel: upper, estimatedCefr: upper };
  }
  if (upper === 'C1' || upper === 'C2') {
    return { cefrLevel: 'B2', estimatedCefr: upper };
  }
  return { cefrLevel: 'B2', estimatedCefr: 'B2' };
}

export function validateClassifiedEntry(
  raw: Omit<AiContextualWordClassificationResult, 'modelName' | 'tokensUsed'>,
  topicByCode: ReadonlyMap<string, number>,
  fallbackTopicId?: number | null,
): { valid: true; entry: ValidatedExtendedEntry } | { valid: false; reason: string } {
  const word = sanitizeCleanLemma(raw.lemma ?? '');
  if (!word || word.length > 100 || !CLEAN_WORD_REGEX.test(word) || /[0-9()]/.test(word)) {
    return { valid: false, reason: 'invalid_lemma' };
  }

  const partOfSpeech = (raw.partOfSpeech ?? '').trim();
  if (!VALID_POS_SET.has(partOfSpeech)) {
    return { valid: false, reason: 'invalid_pos' };
  }

  const rawPhonetic = (raw.phonetic ?? '').replace(/\u00A0/g, ' ').replace(/\*/g, '').trim();
  if (!rawPhonetic) {
    return { valid: false, reason: 'missing_phonetic' };
  }
  let phonetic = rawPhonetic;
  if (!phonetic.startsWith('/')) phonetic = `/${phonetic}`;
  if (!phonetic.endsWith('/')) phonetic = `${phonetic}/`;
  if (!PHONETIC_REGEX.test(phonetic) || phonetic.length > 100) {
    return { valid: false, reason: 'invalid_phonetic' };
  }

  const vietnameseMeaning = (raw.vietnameseMeaning ?? '').replace(/\u00A0/g, ' ').trim();
  if (!vietnameseMeaning || vietnameseMeaning.length > 255 || /data:audio|data:image/i.test(vietnameseMeaning)) {
    return { valid: false, reason: 'invalid_meaning' };
  }

  const exampleEn = (raw.exampleEn ?? '').replace(/\u00A0/g, ' ').trim();
  const exampleVi = (raw.exampleVi ?? '').replace(/\u00A0/g, ' ').trim();
  if (!exampleEn || !exampleVi) {
    return { valid: false, reason: 'missing_example' };
  }

  const resolvedTopicId =
    topicByCode.get((raw.topicCode ?? '').trim()) ??
    (fallbackTopicId && fallbackTopicId > 0 ? fallbackTopicId : null) ??
    topicByCode.get('daily_life') ??
    Array.from(topicByCode.values())[0];

  if (!resolvedTopicId) {
    return { valid: false, reason: 'missing_topic' };
  }

  const { cefrLevel, estimatedCefr } = mapEstimatedCefrToEnum(raw.estimatedCefr);
  const confidenceScore = Number.isFinite(raw.confidence)
    ? Math.min(1, Math.max(0, Number(raw.confidence.toFixed(2))))
    : 0.8;

  const contextualNoteVi =
    typeof raw.contextualNoteVi === 'string' && raw.contextualNoteVi.trim()
      ? raw.contextualNoteVi.replace(/\u00A0/g, ' ').trim().slice(0, 400)
      : null;

  return {
    valid: true,
    entry: {
      word,
      cefrLevel,
      estimatedCefr,
      partOfSpeech,
      phonetic,
      vietnameseMeaning,
      contextualNoteVi,
      exampleEn,
      exampleVi,
      topicId: resolvedTopicId,
      confidenceScore,
    },
  };
}

