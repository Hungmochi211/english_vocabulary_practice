import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { GoogleGenAI, Type } from '@google/genai';
import { getAiConfig } from '../../../config/ai.config';
import { VALID_PARTS_OF_SPEECH } from '../../vocabulary/entities/vocabulary.entity';
import { DocxMarkedTerm } from './docx-highlight-parser.service';

export const EXTRACTION_TIMEOUT_MS = 30_000;
export const MAX_SUGGESTED_WORDS = 20;

export interface RawExtractedWord {
  word: string;
  partOfSpeech: string;
  topicCode: string;
  aiMeaningVi: string;
  phonetic: string;
  userNote: string | null;
  contextSentence: string | null;
  confidence: number;
}

export interface RawExtractionPayload {
  suggestedTitle: string;
  detectedImportKind?: 'reading_passage' | 'vocabulary_list';
  warnings: string[];
  annotated: RawExtractedWord[];
  suggested: RawExtractedWord[];
}

export interface MultimodalExtractionInput {
  buffer: Buffer;
  mimeType: string;
  targetLevel: string;
  topicCodes: string[];
  importKind?: 'auto' | 'reading_passage' | 'vocabulary_list';
}

export interface TextExtractionInput {
  plainText: string;
  markedTerms: DocxMarkedTerm[];
  targetLevel: string;
  topicCodes: string[];
  allowAnnotated: boolean;
  importKind?: 'auto' | 'reading_passage' | 'vocabulary_list';
}

interface OpenRouterRuntimeConfig {
  apiKey: string;
  baseUrl: string;
  models: string[];
  siteUrl: string;
  appName: string;
}

function getOpenRouterConfig(mode: 'multimodal' | 'text' = 'text'): OpenRouterRuntimeConfig {
  const apiKey = (process.env.OPENROUTER_API_KEY ?? '').trim();
  const baseUrl = (process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1')
    .trim()
    .replace(/\/+$/, '');
  const textPrimary = (process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash-lite').trim();
  const visionPrimary = (process.env.OPENROUTER_VISION_MODEL ?? 'openai/gpt-4.1-mini').trim();
  const primary = mode === 'multimodal' ? visionPrimary : textPrimary;
  const fallbacks = (process.env.OPENROUTER_FALLBACK_MODELS ?? 'openai/gpt-4o-mini')
    .split(',')
    .map((m) => m.trim())
    .filter((m) => Boolean(m) && m !== 'google/gemini-2.0-flash-001' && m !== 'google/gemini-2.5-flash');
  const ordered =
    mode === 'multimodal'
      ? [primary, textPrimary, ...fallbacks]
      : [primary, ...fallbacks];
  const models = Array.from(new Set(ordered.filter(Boolean)));

  return {
    apiKey,
    baseUrl,
    models,
    siteUrl: (process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173').trim(),
    appName: (process.env.OPENROUTER_APP_NAME ?? 'LexiTag').trim(),
  };
}

const POS_ALIAS_MAP: Readonly<Record<string, string>> = {
  noun: 'n.',
  n: 'n.',
  'n.': 'n.',
  verb: 'v.',
  v: 'v.',
  'v.': 'v.',
  adjective: 'adj.',
  adj: 'adj.',
  'adj.': 'adj.',
  adverb: 'adv.',
  adv: 'adv.',
  'adv.': 'adv.',
  preposition: 'prep.',
  prep: 'prep.',
  'prep.': 'prep.',
  conjunction: 'conj.',
  conj: 'conj.',
  'conj.': 'conj.',
  pronoun: 'pron.',
  pron: 'pron.',
  'pron.': 'pron.',
  determiner: 'det.',
  det: 'det.',
  'det.': 'det.',
  modal: 'modal v.',
  'modal verb': 'modal v.',
  'modal v.': 'modal v.',
  number: 'number',
  exclamation: 'exclam.',
  'exclam.': 'exclam.',
  article: 'article',
};

const VALID_POS_SET = new Set<string>(VALID_PARTS_OF_SPEECH);

export function normalizePartOfSpeech(raw: string | null | undefined): string {
  const key = (raw ?? '').trim().toLowerCase();
  if (VALID_POS_SET.has(key)) return key;
  if (key in POS_ALIAS_MAP) return POS_ALIAS_MAP[key];
  return 'n.';
}

function describeTargetLevel(targetLevel: string): string {
  switch (targetLevel) {
    case 'C1':
      return 'CEFR C1 (Advanced academic, nuanced verbs/adjectives, and sophisticated collocations)';
    case 'C2':
      return 'CEFR C2 (Proficiency-level rare academic vocabulary, precise idioms, and formal register)';
    case 'TOEIC_500':
      return 'TOEIC 500+ (practical workplace, office communication, and everyday business vocabulary)';
    case 'TOEIC_700':
      return 'TOEIC 700+ (intermediate-upper business, contracts, HR, finance, logistics, and Part 5-7 collocations)';
    case 'TOEIC_850':
      return 'TOEIC 850+ (advanced corporate, legal/financial clauses, executive correspondence, and high-score Part 7 vocabulary)';
    case 'IELTS_5_5':
      return 'IELTS 5.5+ (core academic reading vocabulary and common paraphrasing verbs/nouns)';
    case 'IELTS_6_5':
      return 'IELTS 6.5+ (Academic Word List, strong topic-specific vocabulary, and key Reading passage paraphrases)';
    case 'IELTS_7_5':
      return 'IELTS 7.5+ Academic (Band 7.5–8.5 C1/C2 academic lexis, precise hedging/argumentation terms, and subtle collocations)';
    default:
      return `CEFR ${targetLevel}`;
  }
}

function buildItemSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      word: { type: Type.STRING, description: 'Clean English lemma or multiword phrase, lowercase' },
      partOfSpeech: { type: Type.STRING, description: 'One of n., v., adj., adv., prep., conj., pron., det., modal v.' },
      topicCode: { type: Type.STRING, description: 'Closest matching topic code from allowed list' },
      aiMeaningVi: { type: Type.STRING, description: 'Concise Vietnamese meaning matching the reading context' },
      phonetic: { type: Type.STRING, description: 'IPA pronunciation enclosed in slashes like /ˈmɪt.ɪ.ɡeɪt/' },
      userNote: { type: Type.STRING, nullable: true, description: 'Handwritten or user note near the marked word if visible, else null' },
      contextSentence: { type: Type.STRING, nullable: true, description: 'Original English sentence containing the word' },
      confidence: { type: Type.NUMBER, description: 'Recognition confidence between 0 and 1' },
    },
    required: ['word', 'partOfSpeech', 'topicCode', 'aiMeaningVi', 'phonetic', 'confidence'],
  };
}

function buildResponseSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      suggestedTitle: { type: Type.STRING },
      detectedImportKind: { type: Type.STRING, description: 'Either reading_passage or vocabulary_list' },
      warnings: { type: Type.ARRAY, items: { type: Type.STRING } },
      annotated: { type: Type.ARRAY, items: buildItemSchema() },
      suggested: { type: Type.ARRAY, items: buildItemSchema() },
    },
    required: ['suggestedTitle', 'warnings', 'annotated', 'suggested'],
  };
}

const COMPACT_JSON_INSTRUCTION = [
  'Output STRICT MINIFIED single-line JSON (no markdown fences, no indentation, no newlines).',
  'Exact compact schema: {"title":"short title","kind":"reading_passage|vocabulary_list","w":[],"a":[{"w":"lowercase lemma","p":"n.|v.|adj.|adv.|prep.|conj.|modal v.","t":"topicCode","m":"short vi meaning <=45 chars","ph":"/ipa/","n":"user note or null","s":"short English sentence containing the word <=100 chars","c":0.95}],"g":[...same item fields...]}',
  'Leave "w" as [] unless a section is blurry (never echo placeholder text).',
].join('\n');

function extractFirstBalancedJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }
  return null;
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const balanced = extractFirstBalancedJsonObject(candidate);
  if (balanced) return balanced;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return candidate;
}

function tryParseOrRepairJson(rawText: string): Record<string, unknown> {
  const cleaned = stripCodeFences(rawText);
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const salvageArray = (key: string): unknown[] => {
      const idx = cleaned.indexOf(`"${key}"`);
      if (idx < 0) return [];
      const arrStart = cleaned.indexOf('[', idx);
      if (arrStart < 0) return [];
      const slice = cleaned.slice(arrStart + 1);
      const items: unknown[] = [];
      let depth = 0;
      let objStart = -1;
      let inStr = false;
      let escaped = false;
      for (let i = 0; i < slice.length; i++) {
        const ch = slice[i];
        if (inStr) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inStr = false;
          }
          continue;
        }
        if (ch === '"') {
          inStr = true;
        } else if (ch === '{') {
          if (depth === 0) objStart = i;
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0 && objStart >= 0) {
            try {
              items.push(JSON.parse(slice.slice(objStart, i + 1)));
            } catch {
              // skip malformed item
            }
            objStart = -1;
          }
        } else if (ch === ']' && depth === 0) {
          break;
        }
      }
      return items;
    };

    const annotated = salvageArray('annotated');
    const suggested = salvageArray('suggested');
    const compactA = salvageArray('a');
    const compactG = salvageArray('g');
    const mergedA = annotated.length > 0 ? annotated : compactA;
    const mergedG = suggested.length > 0 ? suggested : compactG;
    if (mergedA.length > 0 || mergedG.length > 0) {
      const titleMatch =
        cleaned.match(/"suggestedTitle"\s*:\s*"([^"]{1,200})"/) ??
        cleaned.match(/"title"\s*:\s*"([^"]{1,200})"/);
      return {
        suggestedTitle: titleMatch?.[1] ?? 'Bài đọc tiếng Anh',
        warnings: ['Một phần kết quả dài đã được rút gọn tự động để đảm bảo tốc độ xử lý.'],
        annotated: mergedA,
        suggested: mergedG,
      };
    }
    throw new Error('INVALID_AI_JSON_RESPONSE');
  }
}

function sanitizeRawList(raw: unknown, maxCount?: number): RawExtractedWord[] {
  if (!Array.isArray(raw)) return [];
  const out: RawExtractedWord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawWord = obj.word ?? obj.w;
    const word = typeof rawWord === 'string' ? rawWord : '';
    if (!word.trim()) continue;

    const rawConfVal = obj.confidence ?? obj.c;
    const rawConf =
      typeof rawConfVal === 'number' && Number.isFinite(rawConfVal)
        ? rawConfVal
        : 0.85;
    const confidence = Math.min(1, Math.max(0, Number(rawConf.toFixed(2))));

    const rawPh = obj.phonetic ?? obj.ph;
    let phonetic =
      typeof rawPh === 'string' ? rawPh.replace(/\u00A0/g, ' ').trim() : '';
    if (phonetic && !phonetic.startsWith('/')) phonetic = `/${phonetic}`;
    if (phonetic && !phonetic.endsWith('/')) phonetic = `${phonetic}/`;

    const rawPos = obj.partOfSpeech ?? obj.p;
    const rawTopic = obj.topicCode ?? obj.t;
    const rawMeaning = obj.aiMeaningVi ?? obj.m;
    const rawNote = obj.userNote ?? obj.n;
    const rawCtx = obj.contextSentence ?? obj.s;

    out.push({
      word,
      partOfSpeech: normalizePartOfSpeech(
        typeof rawPos === 'string' ? rawPos : 'n.',
      ),
      topicCode: typeof rawTopic === 'string' ? rawTopic.trim() : 'daily_life',
      aiMeaningVi:
        typeof rawMeaning === 'string' && rawMeaning.trim()
          ? rawMeaning.replace(/\u00A0/g, ' ').trim().slice(0, 255)
          : '',
      phonetic: phonetic.slice(0, 100),
      userNote:
        typeof rawNote === 'string' && rawNote.trim()
          ? rawNote.replace(/\u00A0/g, ' ').trim().slice(0, 500)
          : null,
      contextSentence:
        typeof rawCtx === 'string' && rawCtx.trim()
          ? rawCtx.replace(/\u00A0/g, ' ').trim().slice(0, 500)
          : null,
      confidence,
    });

    if (maxCount && out.length >= maxCount) break;
  }
  return out;
}

@Injectable()
export class GeminiExtractorService {
  private readonly logger = new Logger(GeminiExtractorService.name);

  protected createClient(apiKey: string): GoogleGenAI {
    return new GoogleGenAI({ apiKey });
  }

  private async runWithTimeout<T>(promise: Promise<T>, timeoutMs = EXTRACTION_TIMEOUT_MS): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('AI_EXTRACTION_TIMEOUT')), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private parseJsonResponse(rawText: string | undefined, allowAnnotated: boolean): RawExtractionPayload {
    if (!rawText || !rawText.trim()) {
      throw new Error('EMPTY_AI_RESPONSE');
    }
    const parsed = tryParseOrRepairJson(rawText);
    const rawWarnings = Array.isArray(parsed.warnings)
      ? parsed.warnings
      : Array.isArray(parsed.w)
        ? parsed.w
        : [];
    const warnings = rawWarnings
      .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
      .slice(0, 10);

    const rawTitle = parsed.suggestedTitle ?? parsed.title;
    const rawKind = parsed.detectedImportKind ?? parsed.kind;
    const detectedImportKind: 'reading_passage' | 'vocabulary_list' | undefined =
      rawKind === 'vocabulary_list'
        ? 'vocabulary_list'
        : rawKind === 'reading_passage'
          ? 'reading_passage'
          : undefined;
    const rawAnnotated = parsed.annotated ?? parsed.a;
    const rawSuggested = parsed.suggested ?? parsed.g;

    return {
      suggestedTitle:
        typeof rawTitle === 'string' && rawTitle.trim()
          ? rawTitle.trim().slice(0, 200)
          : detectedImportKind === 'vocabulary_list'
            ? 'Danh sách từ vựng tiếng Anh'
            : 'Bài đọc tiếng Anh',
      detectedImportKind,
      warnings,
      annotated: allowAnnotated ? sanitizeRawList(rawAnnotated, 100) : [],
      suggested: sanitizeRawList(rawSuggested, MAX_SUGGESTED_WORDS),
    };
  }

  private async callOpenRouter(
    openRouter: OpenRouterRuntimeConfig,
    userContent: string | Array<Record<string, unknown>>,
    allowAnnotated: boolean,
  ): Promise<RawExtractionPayload> {
    let lastError: unknown;
    const deadline = Date.now() + EXTRACTION_TIMEOUT_MS;

    for (let i = 0; i < openRouter.models.length; i++) {
      const model = openRouter.models[i];
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 1500) {
        lastError = new Error('AI_EXTRACTION_TIMEOUT');
        break;
      }

      const hasMoreModels = i < openRouter.models.length - 1;
      const perAttemptMs = hasMoreModels ? Math.min(remainingMs, 25_000) : remainingMs;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), perAttemptMs);
      try {
        const bodyPayload: Record<string, unknown> = {
          model,
          temperature: 0.1,
          max_tokens: 4096,
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: userContent }],
        };
        if (model.startsWith('google/gemini')) {
          bodyPayload.reasoning = { enabled: false };
        }

        const res = await fetch(`${openRouter.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openRouter.apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': openRouter.siteUrl,
            'X-Title': openRouter.appName,
          },
          body: JSON.stringify(bodyPayload),
          signal: controller.signal,
        });

        if (!res.ok) {
          this.logger.warn(`OpenRouter reading extraction model=${model} returned HTTP ${res.status}`);
          lastError = new Error(`OPENROUTER_HTTP_${res.status}`);
          continue;
        }

        const data = (await res.json()) as {
          choices?: Array<{ finish_reason?: string; message?: { content?: string } }>;
        };
        const content = data?.choices?.[0]?.message?.content;
        return this.parseJsonResponse(content, allowAnnotated);
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const reason = err instanceof Error ? `${err.name}:${err.message.slice(0, 80)}` : 'unknown';
        lastError = isAbort ? new Error('AI_EXTRACTION_TIMEOUT') : err;
        this.logger.warn(
          `OpenRouter reading extraction failed (model=${model}, timeout=${isAbort}, reason=${reason})`,
        );
      } finally {
        clearTimeout(timer);
      }
    }

    throw lastError ?? new Error('OPENROUTER_ALL_MODELS_FAILED');
  }

  async extractFromMultimodal(input: MultimodalExtractionInput): Promise<RawExtractionPayload> {
    const config = getAiConfig();
    const openRouter = getOpenRouterConfig('multimodal');
    const preferOpenRouter =
      (process.env.AI_PROVIDER ?? '').trim().toLowerCase() === 'openrouter' ||
      !config.geminiApiKey;

    if (!config.geminiApiKey && !openRouter.apiKey) {
      this.logger.warn('Reading extraction unavailable: neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured');
      throw new ServiceUnavailableException({
        code: 'AI_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ phân tích AI chưa được cấu hình. Vui lòng kiểm tra khóa API và thử lại.',
      });
    }

    const topicList = input.topicCodes.join(', ');
    const importKind = input.importKind ?? 'auto';
    const promptLines = [
      'You are a fast, precise English vocabulary extractor for Vietnamese learners.',
    ];

    if (importKind === 'vocabulary_list') {
      promptLines.push(
        'The uploaded image or PDF is a VOCABULARY LIST / TABLE / FLASHCARD SHEET / NOTEBOOK (no underlines required).',
        'Set `kind` to `"vocabulary_list"`.',
        '1. `a` (up to 100 items): Extract EVERY English vocabulary word/phrase listed in the table, numbered list, or notebook. Skip table headers (STT, Word, Meaning, Loại từ...), row numbers, and decorative symbols. Keep any visible Vietnamese meaning in `m` and extra remarks in `n`. If IPA (`ph`), part of speech (`p`), Vietnamese meaning (`m`), or a short natural English context sentence (`s` containing the word) is missing in the image, fill them accurately.',
        '2. Leave `g` as `[]`.',
      );
    } else if (importKind === 'reading_passage') {
      promptLines.push(
        'Analyze the provided English reading passage image or PDF (1 to 5 pages). Set `kind` to `"reading_passage"`.',
        '1. `a` (max 20 items): FIRST scan the ENTIRE page from top to bottom margin (including passage annotations, inline notes, right margin, and bottom margin) for EVERY handwritten English-Vietnamese vocabulary note (e.g. "word: nghĩa", "word = synonym: nghĩa", or Vietnamese meaning written above/below an underlined English word) and include ALL of them with the exact handwritten Vietnamese note in `n`. Cross-check English spelling against the printed passage (fix handwriting OCR typos like "uneath" -> "unearth"). Then add remaining underlined real vocabulary words if space remains. STRICTLY EXCLUDE proper nouns (cities/countries/names like London, Paris, New York, Europe), numbers/years (450, 1900, 8000), test-taking strategy notes (e.g. "key word", "B1: gạch chân..."), and stop-words.',
        `2. \`g\` (8 to 10 items, max ${MAX_SUGGESTED_WORDS}): High-value academic/content vocabulary from the passage STRICTLY NOT already in \`a\`, tailored to target level ${describeTargetLevel(input.targetLevel)}; exclude proper nouns, numbers, and stop-words.`,
      );
    } else {
      promptLines.push(
        'Analyze the provided image or PDF (1 to 5 pages). FIRST determine whether it is:',
        '- `"vocabulary_list"`: a table, numbered list, glossary, notebook page, or flashcard list of English words (with or without meanings/IPA), OR',
        '- `"reading_passage"`: an English reading article/passage (with or without underlines/handwritten notes).',
        'Set `kind` accordingly.',
        'If `kind` is `"vocabulary_list"`: put ALL valid English vocabulary entries (up to 100 items) into `a` (skip headers like Word/STT/Meaning and row numbers; preserve visible Vietnamese meanings in `m` and extra remarks in `n`; auto-fill missing `ph`, `p`, `m`, and a short natural English sentence `s` containing the word) and leave `g` as `[]`.',
        `If \`kind\` is \`"reading_passage"\`: (1) in \`a\` (max 20 items), scan the ENTIRE page for handwritten English-Vietnamese vocabulary notes and underlined vocabulary words (exclude proper nouns, numbers, strategy notes, stop-words); (2) in \`g\` (8 to 10 items, max ${MAX_SUGGESTED_WORDS}), extract high-value academic/content vocabulary NOT in \`a\` tailored to ${describeTargetLevel(input.targetLevel)}.`,
      );
    }

    promptLines.push(
      '3. Always lemmatize inflections to clean lowercase base forms (e.g. facilitated -> facilitate, injuries -> injury, fatalities -> fatality, pioneers -> pioneer, unearthed -> unearth; no numbers, no parentheses).',
      '4. Allowed `p`: n., v., adj., adv., prep., conj., pron., det., modal v.',
      `5. Allowed \`t\`: ${topicList}.`,
      '6. If text or handwriting is blurry, set `c` < 0.75 for uncertain items and add a short Vietnamese note in `w`.',
      COMPACT_JSON_INSTRUCTION,
    );
    const prompt = promptLines.join('\n');

    const base64Data = input.buffer.toString('base64');

    try {
      if (preferOpenRouter && openRouter.apiKey) {
        const mediaPart =
          input.mimeType === 'application/pdf'
            ? {
                type: 'file',
                file: {
                  filename: 'reading.pdf',
                  file_data: `data:application/pdf;base64,${base64Data}`,
                },
              }
            : {
                type: 'image_url',
                image_url: {
                  url: `data:${input.mimeType};base64,${base64Data}`,
                },
              };

        return await this.callOpenRouter(
          openRouter,
          [{ type: 'text', text: prompt }, mediaPart],
          true,
        );
      }

      const ai = this.createClient(config.geminiApiKey);
      const response = await this.runWithTimeout(
        ai.models.generateContent({
          model: config.geminiModel,
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: input.mimeType, data: base64Data } },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: buildResponseSchema(),
            temperature: 0.1,
          },
        }),
      );

      return this.parseJsonResponse(response.text, true);
    } catch (err) {
      // Strictly never log buffer, base64, or raw document content (FR-005 / CHK033)
      const isTimeout = err instanceof Error && err.message === 'AI_EXTRACTION_TIMEOUT';
      this.logger.warn(
        `Multimodal reading extraction failed (mime=${input.mimeType}, timeout=${isTimeout})`,
      );
      throw new ServiceUnavailableException({
        code: isTimeout ? 'AI_EXTRACTION_TIMEOUT' : 'AI_SERVICE_UNAVAILABLE',
        message: isTimeout
          ? 'Quá thời gian phân tích bài đọc (30 giây). Vui lòng tải tệp lên lại và thử lại.'
          : 'Dịch vụ phân tích AI tạm thời gián đoạn. Vui lòng tải tệp lên lại sau ít phút.',
      });
    }
  }

  async extractFromText(input: TextExtractionInput): Promise<RawExtractionPayload> {
    const config = getAiConfig();
    const openRouter = getOpenRouterConfig('text');
    const preferOpenRouter =
      (process.env.AI_PROVIDER ?? '').trim().toLowerCase() === 'openrouter' ||
      !config.geminiApiKey;

    if (!config.geminiApiKey && !openRouter.apiKey) {
      this.logger.warn('Reading extraction unavailable: neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured');
      throw new ServiceUnavailableException({
        code: 'AI_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ phân tích AI chưa được cấu hình. Vui lòng kiểm tra khóa API và thử lại.',
      });
    }

    const topicList = input.topicCodes.join(', ');
    const importKind = input.importKind ?? 'auto';
    const allowAnnotatedFinal =
      importKind === 'vocabulary_list' || importKind === 'auto' ? true : input.allowAnnotated;
    const markedSummary = input.markedTerms
      .map((m, idx) => `${idx + 1}. "${m.rawTerm}" (context: "${m.contextSentence}")`)
      .join('\n');

    const promptLines = [
      'You are a fast, precise English vocabulary extractor for Vietnamese learners.',
    ];

    if (importKind === 'vocabulary_list') {
      promptLines.push(
        'The provided text is a VOCABULARY LIST / WORD TABLE (e.g. "word - meaning", numbered list, or tabular glossary).',
        'Set `kind` to `"vocabulary_list"`.',
        'Extract EVERY valid English vocabulary entry (up to 100 items) into `a` (skip header rows, row numbers, stop-words). Preserve any Vietnamese meaning in `m` and extra notes in `n`. Auto-fill missing `ph` (IPA), `p` (POS), `m` (Vietnamese meaning), and a short natural English example sentence `s` containing the word.',
        'Leave `g` as `[]`.',
      );
    } else if (importKind === 'reading_passage') {
      promptLines.push(
        'Set `kind` to `"reading_passage"`.',
        input.allowAnnotated && input.markedTerms.length > 0
          ? `User-marked terms extracted from DOCX formatting:\n${markedSummary}\nPut lemmatized, contextualized versions of these in \`a\`.`
          : 'Leave `a` as an empty array `[]`.',
        `In \`g\`, pick 8 to 12 (max ${MAX_SUGGESTED_WORDS}) high-value content vocabulary words/phrases tailored to target level ${describeTargetLevel(input.targetLevel)} from the passage NOT in \`a\`; exclude stop-words, proper nouns, numbers, and gibberish.`,
      );
    } else {
      promptLines.push(
        'FIRST detect whether the provided text is a `"vocabulary_list"` (lines/table of English words with meanings/IPA/translations) or a `"reading_passage"` (continuous English prose/article). Set `kind` accordingly.',
        'If `kind` is `"vocabulary_list"`: extract ALL valid English vocabulary entries (up to 100 items) into `a` (skip headers/numbers; preserve Vietnamese meanings in `m`, notes in `n`; fill missing `ph`, `p`, `m`, and a short natural English example sentence `s` containing the word) and leave `g` as `[]`.',
        input.allowAnnotated && input.markedTerms.length > 0
          ? `If \`kind\` is \`"reading_passage"\`: put lemmatized versions of these DOCX-marked terms in \`a\`:\n${markedSummary}\nand pick 8 to 12 (max ${MAX_SUGGESTED_WORDS}) high-value words NOT in \`a\` tailored to ${describeTargetLevel(input.targetLevel)} into \`g\`.`
          : `If \`kind\` is \`"reading_passage"\`: leave \`a\` as \`[]\` and pick 8 to 12 (max ${MAX_SUGGESTED_WORDS}) high-value words tailored to ${describeTargetLevel(input.targetLevel)} into \`g\`.`,
      );
    }

    promptLines.push(
      'Lemmatize all words to clean lowercase base forms (no numbers, no parentheses).',
      'Allowed `p`: n., v., adj., adv., prep., conj., pron., det., modal v.',
      `Allowed \`t\`: ${topicList}.`,
      COMPACT_JSON_INSTRUCTION,
      '--- CONTENT ---',
      input.plainText,
    );
    const prompt = promptLines.join('\n');

    try {
      if (preferOpenRouter && openRouter.apiKey) {
        return await this.callOpenRouter(openRouter, prompt, allowAnnotatedFinal);
      }

      const ai = this.createClient(config.geminiApiKey);
      const response = await this.runWithTimeout(
        ai.models.generateContent({
          model: config.geminiModel,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            responseMimeType: 'application/json',
            responseSchema: buildResponseSchema(),
            temperature: 0.1,
          },
        }),
      );

      return this.parseJsonResponse(response.text, allowAnnotatedFinal);
    } catch (err) {
      // Strictly never log passage text (FR-005 / CHK033)
      const isTimeout = err instanceof Error && err.message === 'AI_EXTRACTION_TIMEOUT';
      this.logger.warn(
        `Text reading extraction failed (allowAnnotated=${input.allowAnnotated}, timeout=${isTimeout})`,
      );
      throw new ServiceUnavailableException({
        code: isTimeout ? 'AI_EXTRACTION_TIMEOUT' : 'AI_SERVICE_UNAVAILABLE',
        message: isTimeout
          ? 'Quá thời gian phân tích bài đọc (30 giây). Vui lòng tải tệp lên lại và thử lại.'
          : 'Dịch vụ phân tích AI tạm thời gián đoạn. Vui lòng tải tệp lên lại sau ít phút.',
      });
    }
  }

  async lookupSingleWord(input: {
    word: string;
    partOfSpeech?: string;
    contextSentence?: string | null;
    userNote?: string | null;
    topicCodes: string[];
  }): Promise<{
    partOfSpeech: string;
    topicCode: string;
    phonetic: string;
    aiMeaningVi: string;
    contextSentence: string | null;
  } | null> {
    const config = getAiConfig();
    const openRouter = getOpenRouterConfig('text');
    const preferOpenRouter =
      (process.env.AI_PROVIDER ?? '').trim().toLowerCase() === 'openrouter' ||
      !config.geminiApiKey;

    if (!config.geminiApiKey && !openRouter.apiKey) {
      return null;
    }

    const topicList = input.topicCodes.join(', ');
    const prompt = [
      'You are a fast, precise English-Vietnamese dictionary assistant.',
      `Provide exact dictionary metadata for the English word or phrase: "${input.word}".`,
      input.partOfSpeech ? `Preferred part of speech if valid: ${input.partOfSpeech}.` : '',
      input.contextSentence ? `Context sentence: "${input.contextSentence}".` : '',
      input.userNote ? `Learner note: "${input.userNote}".` : '',
      'Allowed `p`: n., v., adj., adv., prep., conj., pron., det., modal v.',
      `Allowed \`t\`: ${topicList}.`,
      'Output STRICT MINIFIED single-line JSON: {"p":"v.","t":"topicCode","ph":"/ipa/","m":"concise Vietnamese meaning <=60 chars","s":"short natural English example sentence <=120 chars"}',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      let rawText: string | undefined;

      if (preferOpenRouter && openRouter.apiKey) {
        const model = openRouter.models[0] ?? 'google/gemini-2.5-flash-lite';
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8_000);
        try {
          const bodyPayload: Record<string, unknown> = {
            model,
            temperature: 0.1,
            max_tokens: 300,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }],
          };
          if (model.startsWith('google/gemini')) {
            bodyPayload.reasoning = { enabled: false };
          }
          const res = await fetch(`${openRouter.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${openRouter.apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': openRouter.siteUrl,
              'X-Title': openRouter.appName,
            },
            body: JSON.stringify(bodyPayload),
            signal: controller.signal,
          });
          if (!res.ok) return null;
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          rawText = data?.choices?.[0]?.message?.content;
        } finally {
          clearTimeout(timer);
        }
      } else {
        const ai = this.createClient(config.geminiApiKey);
        const response = await this.runWithTimeout(
          ai.models.generateContent({
            model: config.geminiModel,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              responseMimeType: 'application/json',
              temperature: 0.1,
            },
          }),
          8_000,
        );
        rawText = response.text;
      }

      if (!rawText) return null;
      const parsed = JSON.parse(stripCodeFences(rawText)) as Record<string, unknown>;
      const rawPh = typeof parsed.ph === 'string' ? parsed.ph.replace(/\u00A0/g, ' ').trim() : '';
      let phonetic = rawPh;
      if (phonetic && !phonetic.startsWith('/')) phonetic = `/${phonetic}`;
      if (phonetic && !phonetic.endsWith('/')) phonetic = `${phonetic}/`;

      const aiMeaningVi =
        typeof parsed.m === 'string' ? parsed.m.replace(/\u00A0/g, ' ').trim().slice(0, 255) : '';
      const rawPos = typeof parsed.p === 'string' ? parsed.p : input.partOfSpeech ?? 'n.';
      const topicCode =
        typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.trim() : 'daily_life';
      const contextSentence =
        typeof parsed.s === 'string' && parsed.s.trim()
          ? parsed.s.replace(/\u00A0/g, ' ').trim().slice(0, 500)
          : input.contextSentence ?? null;

      return {
        partOfSpeech: normalizePartOfSpeech(rawPos),
        topicCode,
        phonetic: phonetic.slice(0, 100),
        aiMeaningVi,
        contextSentence,
      };
    } catch {
      this.logger.warn('Single-word lookup fallback triggered');
      return null;
    }
  }
}
