import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../../config/redis.config';
import {
  AI_PROVIDER_PORT,
  AiProviderPort,
} from '../ai-chat/providers/ai-provider.interface';
import { AiQuotaService, AiQuotaStatusDto } from '../ai-chat/services/ai-quota.service';
import { CorePartOfSpeech } from './entities/word-family.entity';

const POS_AI_CACHE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days = 2,592,000s

export interface SocraticHintPayload {
  tier: 1 | 2;
  syntacticClue: string;
  socraticQuestion: string;
  suffixTip: string | null;
}

export interface AiHintResponseDto {
  questionId: number;
  tier: 1 | 2;
  cached: boolean;
  fallbackMode?: boolean;
  hint: SocraticHintPayload;
  quota: AiQuotaStatusDto;
}

export interface MistakeDiagnosisPayload {
  whySelectedWrong: string;
  correctRuleFormula: string;
  exampleWithSelectedWord: {
    en: string;
    vi: string;
  };
}

export interface AiExplainMistakeResponseDto {
  questionId: number;
  selectedFormId: number;
  expectedFormId: number;
  cached: boolean;
  fallbackMode?: boolean;
  diagnosis: MistakeDiagnosisPayload;
  quota: AiQuotaStatusDto;
}

export interface WordFamilyFormBreakdown {
  partOfSpeech: CorePartOfSpeech;
  word: string;
  pattern: string;
  meaningVi: string;
}

export interface WordFamilyMapPayload {
  rootAnalysis: string;
  formsBreakdown: WordFamilyFormBreakdown[];
  nuanceWarnings: string[];
}

export interface AiWordFamilyMapResponseDto {
  wordFamilyId: number;
  rootWord: string;
  cached: boolean;
  fallbackMode?: boolean;
  familyMap: WordFamilyMapPayload;
  quota: AiQuotaStatusDto;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function redactAnswerWord(text: string, expectedWord: string): string {
  const cleanWord = expectedWord.trim();
  if (!cleanWord || !text) return text;
  const regex = new RegExp(`\\b${escapeRegExp(cleanWord)}\\b`, 'gi');
  return text.replace(regex, '[...]');
}

/**
 * Deterministic guardrail: prevents Socratic Hints from accidentally leaking the target word.
 * For homograph families (e.g. "back" in all 4 options), we also strip explicit POS-answer reveals.
 */
export function sanitizeSocraticHintNoAnswerLeak(
  rawHint: SocraticHintPayload,
  expectedWord: string,
  requiresPosLabel: boolean,
): SocraticHintPayload {
  if (requiresPosLabel) {
    // Homograph questions share the same spelling across options; do not redact the root word itself
    // if mentioned generically, but redact explicit "đáp án là ..." / "chọn ..." reveals
    const scrubReveal = (s: string) =>
      s.replace(/đáp án(?:\s+đúng)?\s*(?:là|:)\s*[^\.,;!?]+/gi, 'từ loại phù hợp với vị trí này');
    return {
      tier: rawHint.tier,
      syntacticClue: scrubReveal(rawHint.syntacticClue),
      socraticQuestion: scrubReveal(rawHint.socraticQuestion),
      suffixTip: rawHint.suffixTip ? scrubReveal(rawHint.suffixTip) : null,
    };
  }

  return {
    tier: rawHint.tier,
    syntacticClue: redactAnswerWord(rawHint.syntacticClue, expectedWord),
    socraticQuestion: redactAnswerWord(rawHint.socraticQuestion, expectedWord),
    suffixTip: rawHint.suffixTip ? redactAnswerWord(rawHint.suffixTip, expectedWord) : null,
  };
}

function buildFallbackSocraticHint(
  tier: 1 | 2,
  sentenceTemplate: string,
  grammarClueTag: string | null,
  requiresPosLabel: boolean,
): SocraticHintPayload {
  const clueMap: Record<string, string> = {
    det_adj_NOUN: 'Chú ý cụm từ đứng ngay trước chỗ trống gồm mạo từ/từ hạn định và tính từ.',
    compound_NOUN: 'Chú ý danh từ phụ đứng ngay trước chỗ trống tạo thành cụm danh từ ghép.',
    subject_NOUN: 'Vị trí chỗ trống đang đóng vai trò trung tâm của cụm chủ ngữ.',
    det_or_prep_NOUN: 'Chú ý mạo từ hoặc giới từ đứng ngay trước chỗ trống.',
    modal_or_to_VERB: 'Chú ý trợ động từ khuyết thiếu (must/can/will/should) hoặc "to" ngay trước chỗ trống.',
    main_clause_VERB: 'Mệnh đề chính cần một động từ chia theo chủ ngữ đứng trước chỗ trống.',
    pre_noun_ADJ: 'Chú ý danh từ đứng ngay sau chỗ trống đang cần một từ bổ nghĩa.',
    linking_verb_ADJ: 'Chú ý động từ nối (be/become/sound/seem/feel) đứng trước chỗ trống.',
    post_noun_participle_ADJ: 'Chú ý cụm danh từ phía trước và giới từ phía sau cần tính từ/phân từ bổ nghĩa.',
    sentence_initial_ADV: 'Chỗ trống đứng đầu câu trước dấu phẩy để bày tỏ thái độ nhận xét cho cả mệnh đề.',
    adv_modifies_ADJ_or_ADV: 'Chỗ trống đứng ngay trước một tính từ hoặc trạng từ khác để chỉ mức độ.',
    aux_ADV_verb: 'Chỗ trống chen giữa trợ động từ và động từ chính.',
    verb_manner_ADV: 'Chỗ trống bổ nghĩa về cách thức/mức độ cho hành động của động từ trong câu.',
  };

  const syntacticClue =
    (grammarClueTag && clueMap[grammarClueTag]) ||
    `Hãy quan sát kỹ 2–3 từ đứng liền trước và liền sau chỗ trống trong câu: "${sentenceTemplate}".`;

  const socraticQuestion =
    tier === 1
      ? 'Theo vị trí ngữ pháp này, chỗ trống cần một Danh từ, Động từ, Tính từ hay Trạng từ?'
      : requiresPosLabel
        ? 'Các phương án có cùng mặt chữ — hãy xác định chức năng ngữ pháp (chủ ngữ/tân ngữ, hành động, bổ nghĩa danh từ, hay bổ nghĩa động từ/tính từ) để chọn đúng nhãn từ loại.'
        : 'Hãy quan sát đuôi từ (hậu tố như -tion/-ment/-ness cho danh từ, -able/-ive/-al cho tính từ, -ly cho trạng từ) để loại trừ 3 phương án còn lại.';

  return {
    tier,
    syntacticClue,
    socraticQuestion,
    suffixTip:
      tier === 2
        ? requiresPosLabel
          ? 'Mẹo từ đồng mặt chữ: Đọc câu theo khung Chủ ngữ + Động từ + Tân ngữ/Bổ ngữ rồi đối chiếu nhãn (n./v./adj./adv.).'
          : 'Mẹo hậu tố: Danh từ thường mang đuôi -tion/-ment/-ity/-ness; Tính từ -able/-ive/-al/-ful/-ous; Trạng từ -ly.'
        : null,
  };
}

@Injectable()
export class PosAiTutorService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(AI_PROVIDER_PORT) private readonly aiProvider: AiProviderPort,
    private readonly quotaService: AiQuotaService,
  ) {}

  private async loadQuestionContext(questionId: number) {
    const qRows = await this.dataSource.query(
      `
      SELECT
        q.id AS "questionId",
        q.question_code AS "questionCode",
        q.word_family_id AS "wordFamilyId",
        wf.root_word AS "rootWord",
        wf.core_meaning_vi AS "coreMeaningVi",
        q.target_form_id AS "expectedFormId",
        q.target_pos::text AS "expectedPos",
        q.cefr_level::text AS "cefrLevel",
        t.name AS "topicName",
        q.sentence_template AS "sentenceTemplate",
        q.completed_sentence AS "completedSentence",
        q.translation_vi AS "translationVi",
        q.explanation_vi AS "explanationVi",
        q.grammar_clue_tag AS "grammarClueTag",
        q.requires_pos_label AS "requiresPosLabel"
      FROM pos_cloze_questions q
      INNER JOIN word_families wf ON wf.id = q.word_family_id
      INNER JOIN topics t ON t.id = q.topic_id
      WHERE q.id = $1 AND q.is_active = TRUE
      LIMIT 1;
      `,
      [questionId],
    );

    if (qRows.length === 0) {
      throw new NotFoundException({
        code: 'POS_QUESTION_NOT_FOUND',
        message: 'Không tìm thấy câu hỏi điền từ loại.',
        details: null,
      });
    }

    const q = qRows[0];
    const forms: Array<{
      id: number;
      partOfSpeech: CorePartOfSpeech;
      word: string;
      vietnameseMeaning: string;
      sourceTag: string;
      morphologicalSuffix: string | null;
      phonetic: string | null;
    }> = await this.dataSource.query(
      `
      SELECT
        f.id,
        f.part_of_speech::text AS "partOfSpeech",
        f.word,
        f.vietnamese_meaning AS "vietnameseMeaning",
        f.source_tag AS "sourceTag",
        f.morphological_suffix AS "morphologicalSuffix",
        v.phonetic
      FROM word_family_forms f
      LEFT JOIN vocabularies v ON v.id = f.vocabulary_id
      WHERE f.word_family_id = $1
      ORDER BY f.id ASC;
      `,
      [q.wordFamilyId],
    );

    return { question: q, forms };
  }

  /**
   * 1. Progressive Socratic Hint (2 tiers) — NEVER reveals target word, Redis cached 30 days.
   */
  async getSocraticHint(
    userId: number,
    questionId: number,
    tier: 1 | 2 = 1,
  ): Promise<AiHintResponseDto> {
    await this.quotaService.consumeMinuteLimit(userId);

    const cacheKey = `ai:pos:hint:${questionId}:${tier}`;
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw) as SocraticHintPayload;
        const quota = await this.quotaService.getQuotaStatus(userId);
        return {
          questionId,
          tier,
          cached: true,
          hint: parsed,
          quota,
        };
      } catch {
        // Proceed to regenerate on corrupted cache entry
      }
    }

    const { question, forms } = await this.loadQuestionContext(questionId);
    const expectedForm = forms.find((f) => Number(f.id) === Number(question.expectedFormId));
    const expectedWord = expectedForm?.word ?? question.rootWord;

    await this.quotaService.assertDailyQuotaAvailable(userId);

    const systemInstruction = [
      'Bạn là gia sư ngữ pháp tiếng Anh theo phương pháp Socratic cho sinh viên Việt Nam.',
      'QUY TẮC TUYỆT ĐỐI: KHÔNG BAO GIỜ tiết lộ trực tiếp từ đáp án đúng hay chữ cái phương án đúng.',
      'Chỉ trả về JSON hợp lệ duy nhất dạng:',
      '{"syntacticClue":"...","socraticQuestion":"...","suffixTip":"... hoặc null"}',
      tier === 1
        ? 'Nấc 1: Chỉ chỉ ra 2-3 từ neo cú pháp quanh chỗ trống _____ và đặt 1 câu hỏi gợi mở để học viên tự suy ra từ loại cần điền (suffixTip đặt null).'
        : 'Nấc 2: Gợi ý sâu hơn về chức năng ngữ pháp và dấu hiệu hậu tố hình thái (hoặc cách phân biệt từ đồng mặt chữ) giúp học viên tự loại trừ, vẫn KHÔNG nêu tên từ đúng.',
    ].join('\n');

    const userPrompt = JSON.stringify({
      sentenceTemplate: question.sentenceTemplate,
      cefrLevel: question.cefrLevel,
      grammarClueTag: question.grammarClueTag,
      requiresPosLabel: Boolean(question.requiresPosLabel),
      optionsSummary: forms.map((f) => ({
        word: f.word,
        pos: f.partOfSpeech,
        suffix: f.morphologicalSuffix,
      })),
    });

    let aiText = '';
    let fallbackMode = false;
    try {
      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction,
        history: [{ role: 'user', content: userPrompt }],
        allowedTools: [],
      });
      aiText = aiRes.text ?? '';
      await this.quotaService.consumeDailyQuota(userId);
    } catch {
      fallbackMode = true;
    }

    let hint: SocraticHintPayload;
    if (fallbackMode) {
      hint = buildFallbackSocraticHint(
        tier,
        question.sentenceTemplate,
        question.grammarClueTag,
        Boolean(question.requiresPosLabel),
      );
    } else {
      try {
        const parsed = JSON.parse(stripJsonCodeFence(aiText)) as Record<string, unknown>;
        const syntacticClue =
          typeof parsed.syntacticClue === 'string' && parsed.syntacticClue.trim()
            ? parsed.syntacticClue.trim()
            : '';
        const socraticQuestion =
          typeof parsed.socraticQuestion === 'string' && parsed.socraticQuestion.trim()
            ? parsed.socraticQuestion.trim()
            : '';
        const suffixTip =
          typeof parsed.suffixTip === 'string' && parsed.suffixTip.trim()
            ? parsed.suffixTip.trim()
            : null;

        if (!syntacticClue || !socraticQuestion) {
          throw new Error('Incomplete hint JSON');
        }
        hint = { tier, syntacticClue, socraticQuestion, suffixTip };
      } catch {
        hint = buildFallbackSocraticHint(
          tier,
          question.sentenceTemplate,
          question.grammarClueTag,
          Boolean(question.requiresPosLabel),
        );
      }
    }

    hint = sanitizeSocraticHintNoAnswerLeak(hint, expectedWord, Boolean(question.requiresPosLabel));
    if (!fallbackMode) {
      await this.redis.set(cacheKey, JSON.stringify(hint), 'EX', POS_AI_CACHE_TTL_SECONDS);
    }

    const quota = await this.quotaService.getQuotaStatus(userId);
    return {
      questionId,
      tier,
      cached: false,
      fallbackMode,
      hint,
      quota,
    };
  }

  /**
   * 2. Contrastive Mistake Diagnosis — explains specifically WHY selectedFormId is wrong vs expectedFormId.
   */
  async explainMistake(
    userId: number,
    questionId: number,
    selectedFormId: number,
  ): Promise<AiExplainMistakeResponseDto> {
    await this.quotaService.consumeMinuteLimit(userId);

    const { question, forms } = await this.loadQuestionContext(questionId);
    const expectedForm = forms.find((f) => Number(f.id) === Number(question.expectedFormId));
    const selectedForm = forms.find((f) => Number(f.id) === Number(selectedFormId));

    if (!selectedForm) {
      throw new BadRequestException({
        code: 'INVALID_SELECTED_FORM',
        message: 'Phương án bạn chọn không thuộc họ từ của câu hỏi này.',
        details: null,
      });
    }
    if (!expectedForm || Number(selectedForm.id) === Number(expectedForm.id)) {
      throw new BadRequestException({
        code: 'SELECTED_FORM_IS_CORRECT',
        message: 'Phương án này là đáp án đúng, không phải lỗi sai để phân tích đối chiếu.',
        details: null,
      });
    }

    const cacheKey = `ai:pos:mistake:${questionId}:${selectedFormId}`;
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw) as MistakeDiagnosisPayload;
        const quota = await this.quotaService.getQuotaStatus(userId);
        return {
          questionId,
          selectedFormId,
          expectedFormId: Number(expectedForm.id),
          cached: true,
          diagnosis: parsed,
          quota,
        };
      } catch {
        // regenerate below
      }
    }

    await this.quotaService.assertDailyQuotaAvailable(userId);

    const systemInstruction = [
      'Bạn là giảng viên tiếng Anh giải thích lỗi chọn sai từ loại (Word Form / POS) ngắn gọn, dễ hiểu bằng tiếng Việt.',
      'Trả về JSON hợp lệ duy nhất dạng:',
      '{"whySelectedWrong":"...","correctRuleFormula":"...","exampleWithSelectedWord":{"en":"...","vi":"..."}}',
      '1. whySelectedWrong: Giải thích trực diện vì sao từ học viên chọn sai ngữ pháp/chức năng ở đúng chỗ trống này.',
      '2. correctRuleFormula: Công thức ngữ pháp neo ngắn gọn (VD: "a/an + adj + [NOUN]").',
      '3. exampleWithSelectedWord: 1 câu tiếng Anh tự nhiên đúng ngữ pháp sử dụng CHÍNH từ học viên vừa chọn sai + dịch tiếng Việt.',
    ].join('\n');

    const userPrompt = JSON.stringify({
      sentenceTemplate: question.sentenceTemplate,
      completedSentence: question.completedSentence,
      translationVi: question.translationVi,
      baseExplanationVi: question.explanationVi,
      expectedForm: {
        word: expectedForm.word,
        pos: expectedForm.partOfSpeech,
        meaningVi: expectedForm.vietnameseMeaning,
      },
      selectedWrongForm: {
        word: selectedForm.word,
        pos: selectedForm.partOfSpeech,
        meaningVi: selectedForm.vietnameseMeaning,
      },
    });

    let aiText = '';
    let fallbackMode = false;
    try {
      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction,
        history: [{ role: 'user', content: userPrompt }],
        allowedTools: [],
      });
      aiText = aiRes.text ?? '';
      await this.quotaService.consumeDailyQuota(userId);
    } catch {
      fallbackMode = true;
    }

    const fallbackDiagnosis: MistakeDiagnosisPayload = {
      whySelectedWrong: `Bạn chọn "${selectedForm.word}" (${selectedForm.partOfSpeech}: ${selectedForm.vietnameseMeaning}), nhưng vị trí chỗ trống cần ${expectedForm.partOfSpeech} ("${expectedForm.word}"). ${question.explanationVi}`,
      correctRuleFormula: `Cần ${expectedForm.partOfSpeech} tại chỗ trống — ${question.grammarClueTag ?? 'xem cấu trúc quanh _____'}.`,
      exampleWithSelectedWord: {
        en: `Use "${selectedForm.word}" (${selectedForm.partOfSpeech}) in a slot that requires its part of speech.`,
        vi: `Từ "${selectedForm.word}" (${selectedForm.partOfSpeech}) mang nghĩa "${selectedForm.vietnameseMeaning}".`,
      },
    };

    let diagnosis: MistakeDiagnosisPayload;
    if (fallbackMode) {
      diagnosis = fallbackDiagnosis;
    } else {
      try {
        const parsed = JSON.parse(stripJsonCodeFence(aiText)) as Record<string, any>;
        const whySelectedWrong =
          typeof parsed.whySelectedWrong === 'string' && parsed.whySelectedWrong.trim()
            ? parsed.whySelectedWrong.trim()
            : '';
        const correctRuleFormula =
          typeof parsed.correctRuleFormula === 'string' && parsed.correctRuleFormula.trim()
            ? parsed.correctRuleFormula.trim()
            : '';
        const exEn =
          typeof parsed.exampleWithSelectedWord?.en === 'string' &&
          parsed.exampleWithSelectedWord.en.trim()
            ? parsed.exampleWithSelectedWord.en.trim()
            : '';
        const exVi =
          typeof parsed.exampleWithSelectedWord?.vi === 'string' &&
          parsed.exampleWithSelectedWord.vi.trim()
            ? parsed.exampleWithSelectedWord.vi.trim()
            : '';

        if (!whySelectedWrong || !correctRuleFormula || !exEn || !exVi) {
          throw new Error('Incomplete diagnosis JSON');
        }

        diagnosis = {
          whySelectedWrong,
          correctRuleFormula,
          exampleWithSelectedWord: { en: exEn, vi: exVi },
        };
      } catch {
        diagnosis = fallbackDiagnosis;
      }
    }

    if (!fallbackMode) {
      await this.redis.set(cacheKey, JSON.stringify(diagnosis), 'EX', POS_AI_CACHE_TTL_SECONDS);
    }

    const quota = await this.quotaService.getQuotaStatus(userId);
    return {
      questionId,
      selectedFormId,
      expectedFormId: Number(expectedForm.id),
      cached: false,
      fallbackMode,
      diagnosis,
      quota,
    };
  }

  /**
   * 3. Word Family & Suffix Map Coach — visualizes 4 POS derivations and homograph nuance warnings.
   */
  async getWordFamilyMap(
    userId: number,
    wordFamilyId: number,
  ): Promise<AiWordFamilyMapResponseDto> {
    await this.quotaService.consumeMinuteLimit(userId);

    const familyRows = await this.dataSource.query(
      `
      SELECT
        wf.id,
        wf.root_word AS "rootWord",
        wf.core_meaning_vi AS "coreMeaningVi",
        wf.cefr_level::text AS "cefrLevel",
        wf.has_homograph_forms AS "hasHomographForms",
        t.name AS "topicName"
      FROM word_families wf
      INNER JOIN topics t ON t.id = wf.topic_id
      WHERE wf.id = $1
      LIMIT 1;
      `,
      [wordFamilyId],
    );

    if (familyRows.length === 0) {
      throw new NotFoundException({
        code: 'WORD_FAMILY_NOT_FOUND',
        message: 'Không tìm thấy họ từ yêu cầu.',
        details: null,
      });
    }
    const family = familyRows[0];

    const cacheKey = `ai:pos:family_map:${wordFamilyId}`;
    const cachedRaw = await this.redis.get(cacheKey);
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw) as WordFamilyMapPayload;
        const quota = await this.quotaService.getQuotaStatus(userId);
        return {
          wordFamilyId,
          rootWord: String(family.rootWord),
          cached: true,
          familyMap: parsed,
          quota,
        };
      } catch {
        // regenerate below
      }
    }

    const forms: Array<{
      partOfSpeech: CorePartOfSpeech;
      word: string;
      vietnameseMeaning: string;
      sourceTag: string;
      morphologicalSuffix: string | null;
      phonetic: string | null;
    }> = await this.dataSource.query(
      `
      SELECT
        f.part_of_speech::text AS "partOfSpeech",
        f.word,
        f.vietnamese_meaning AS "vietnameseMeaning",
        f.source_tag AS "sourceTag",
        f.morphological_suffix AS "morphologicalSuffix",
        v.phonetic
      FROM word_family_forms f
      LEFT JOIN vocabularies v ON v.id = f.vocabulary_id
      WHERE f.word_family_id = $1
      ORDER BY f.id ASC;
      `,
      [wordFamilyId],
    );

    await this.quotaService.assertDailyQuotaAvailable(userId);

    const systemInstruction = [
      'Bạn là chuyên gia từ vựng học phân tích Bản đồ Họ từ tiếng Anh (4 từ loại n./v./adj./adv.) cho sinh viên Việt Nam.',
      'Trả về JSON hợp lệ duy nhất dạng:',
      '{"rootAnalysis":"...","formsBreakdown":[{"partOfSpeech":"n.","word":"...","pattern":"...","meaningVi":"..."}],"nuanceWarnings":["..."]}',
      'Chỉ dùng đúng 4 từ được cung cấp, KHÔNG bịa từ ngoài danh sách. Nếu có từ đồng mặt chữ hoặc đổi nghĩa mạnh (như fast v.=nhịn ăn), bắt buộc nêu trong nuanceWarnings.',
    ].join('\n');

    let aiText = '';
    let fallbackMode = false;
    try {
      const aiRes = await this.aiProvider.generateChatTurn({
        systemInstruction,
        history: [
          {
            role: 'user',
            content: JSON.stringify({
              rootWord: family.rootWord,
              coreMeaningVi: family.coreMeaningVi,
              cefrLevel: family.cefrLevel,
              hasHomographForms: Boolean(family.hasHomographForms),
              forms,
            }),
          },
        ],
        allowedTools: [],
      });
      aiText = aiRes.text ?? '';
      await this.quotaService.consumeDailyQuota(userId);
    } catch {
      fallbackMode = true;
    }

    const fallbackFamilyMap: WordFamilyMapPayload = {
      rootAnalysis: `Họ từ gốc "${family.rootWord}" (${family.coreMeaningVi}, ${family.cefrLevel}) gồm đủ 4 dạng Danh – Động – Tính – Trạng.`,
      formsBreakdown: forms.map((f) => ({
        partOfSpeech: f.partOfSpeech,
        word: f.word,
        pattern:
          f.morphologicalSuffix && f.morphologicalSuffix !== 'zero_derivation'
            ? `hậu tố ${f.morphologicalSuffix}`
            : 'dạng gốc',
        meaningVi: f.vietnameseMeaning,
      })),
      nuanceWarnings: family.hasHomographForms
        ? [
            `Họ từ "${family.rootWord}" có các từ loại đồng mặt chữ — cần dựa vào vị trí ngữ pháp trong câu để phân biệt chức năng từ loại.`,
          ]
        : [],
    };

    let familyMap: WordFamilyMapPayload;
    if (fallbackMode) {
      familyMap = fallbackFamilyMap;
    } else {
      try {
        const parsed = JSON.parse(stripJsonCodeFence(aiText)) as Record<string, any>;
        const rootAnalysis =
          typeof parsed.rootAnalysis === 'string' && parsed.rootAnalysis.trim()
            ? parsed.rootAnalysis.trim()
            : '';
        const rawBreakdown = Array.isArray(parsed.formsBreakdown) ? parsed.formsBreakdown : [];
        const formsBreakdown: WordFamilyFormBreakdown[] = rawBreakdown
          .filter(
            (item: any) =>
              item &&
              typeof item.word === 'string' &&
              ['n.', 'v.', 'adj.', 'adv.'].includes(item.partOfSpeech),
          )
          .map((item: any) => ({
            partOfSpeech: item.partOfSpeech as CorePartOfSpeech,
            word: String(item.word).trim(),
            pattern: String(item.pattern ?? '').trim(),
            meaningVi: String(item.meaningVi ?? '').trim(),
          }));
        const nuanceWarnings = Array.isArray(parsed.nuanceWarnings)
          ? parsed.nuanceWarnings
              .filter((w: unknown) => typeof w === 'string' && w.trim().length > 0)
              .map((w: string) => w.trim())
              .slice(0, 4)
          : [];

        if (!rootAnalysis || formsBreakdown.length === 0) {
          throw new Error('Incomplete familyMap JSON');
        }
        familyMap = { rootAnalysis, formsBreakdown, nuanceWarnings };
      } catch {
        familyMap = fallbackFamilyMap;
      }
    }

    if (!fallbackMode) {
      await this.redis.set(cacheKey, JSON.stringify(familyMap), 'EX', POS_AI_CACHE_TTL_SECONDS);
    }

    const quota = await this.quotaService.getQuotaStatus(userId);
    return {
      wordFamilyId,
      rootWord: String(family.rootWord),
      cached: false,
      fallbackMode,
      familyMap,
      quota,
    };
  }
}
