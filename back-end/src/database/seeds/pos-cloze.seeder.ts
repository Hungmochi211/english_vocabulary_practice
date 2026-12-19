import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { seedTopics } from './topic.seeder';

export interface PosDatasetForm {
  partOfSpeech: 'n.' | 'v.' | 'adj.' | 'adv.';
  word: string;
  vietnameseMeaning: string;
  sourceType: 'oxford_3000' | 'extension';
  sourceTag: string;
  morphologicalSuffix: string | null;
}

export interface PosDatasetItem {
  sourceOrder: number;
  questionCode: string;
  rootWord: string;
  coreMeaningVi: string;
  topicCode: string;
  topicName: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  hasHomographForms: boolean;
  targetPos: 'n.' | 'v.' | 'adj.' | 'adv.';
  targetWord: string;
  sentenceTemplate: string;
  completedSentence: string;
  translationVi: string;
  explanationVi: string;
  grammarClueTag: string | null;
  requiresPosLabel: boolean;
  capitalizeOptions: boolean;
  forms: PosDatasetForm[];
}

export interface PosDatasetPayload {
  version: string;
  source: string;
  items: PosDatasetItem[];
}

export interface SeedPosClozeResult {
  totalFamilies: number;
  totalForms: number;
  totalQuestions: number;
  linkedOxfordForms: number;
  unlinkedOxfordForms: number;
  extensionForms: number;
  warnings: string[];
}

interface VocabLookupRow {
  id: number;
  wordLower: string;
  partOfSpeech: string;
  cefrLevel: string;
  senseNumber: number;
}

function extractPreferredLevels(sourceTag: string): string[] {
  const matches = sourceTag.match(/\b(A1|A2|B1|B2)\b/g);
  return matches ?? [];
}

function resolveVocabularyId(
  vocabByWordPos: Map<string, VocabLookupRow[]>,
  form: PosDatasetForm,
): number | null {
  if (form.sourceType !== 'oxford_3000') {
    return null;
  }
  const key = `${form.word.trim().toLowerCase()}||${form.partOfSpeech}`;
  const candidates = vocabByWordPos.get(key);
  if (!candidates || candidates.length === 0) {
    return null;
  }

  const preferredLevels = extractPreferredLevels(form.sourceTag);
  if (preferredLevels.length > 0) {
    const levelMatch = candidates.find((c) => preferredLevels.includes(c.cefrLevel));
    if (levelMatch) return levelMatch.id;
  }

  return candidates[0].id;
}

export function resolvePosClozeJsonPath(explicitPath?: string): string {
  const candidates = [
    explicitPath,
    path.resolve(__dirname, '../../../../tools/pos_cloze_254.json'),
    '/tools/pos_cloze_254.json',
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    `[POS_SEED_ERROR] Không tìm thấy file tools/pos_cloze_254.json (đã thử: ${candidates.join(', ')})`,
  );
}

export async function seedPosClozeBank(
  dataSource: DataSource,
  jsonPath?: string,
): Promise<SeedPosClozeResult> {
  const resolvedPath = resolvePosClozeJsonPath(jsonPath);
  const raw = fs.readFileSync(resolvedPath, 'utf8');
  const payload = JSON.parse(raw) as PosDatasetPayload;

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('[POS_SEED_ERROR] File JSON bộ đề POS rỗng hoặc sai cấu trúc.');
  }

  // Ensure standard 16 topics exist
  await seedTopics(dataSource);

  const topicRows: Array<{ id: number; code: string; name: string }> =
    await dataSource.query(`SELECT id, code, name FROM topics;`);
  const topicIdByCode = new Map<string, number>();
  for (const t of topicRows) {
    topicIdByCode.set(t.code, Number(t.id));
  }

  // Build in-memory lookup map from vocabularies (read-only; NEVER mutates vocabularies)
  const vocabRows: VocabLookupRow[] = await dataSource.query(`
    SELECT
      id,
      LOWER(word) AS "wordLower",
      part_of_speech AS "partOfSpeech",
      cefr_level::text AS "cefrLevel",
      sense_number AS "senseNumber"
    FROM vocabularies
    WHERE part_of_speech IN ('n.', 'v.', 'adj.', 'adv.')
    ORDER BY sense_number ASC, id ASC;
  `);

  const vocabByWordPos = new Map<string, VocabLookupRow[]>();
  for (const row of vocabRows) {
    const key = `${row.wordLower}||${row.partOfSpeech}`;
    const list = vocabByWordPos.get(key) ?? [];
    list.push({
      id: Number(row.id),
      wordLower: row.wordLower,
      partOfSpeech: row.partOfSpeech,
      cefrLevel: row.cefrLevel,
      senseNumber: Number(row.senseNumber),
    });
    vocabByWordPos.set(key, list);
  }

  let linkedOxfordForms = 0;
  let unlinkedOxfordForms = 0;
  let extensionForms = 0;
  const warnings: string[] = [];

  await dataSource.transaction(async (manager) => {
    for (const item of payload.items) {
      const topicId = topicIdByCode.get(item.topicCode);
      if (!topicId) {
        throw new Error(
          `[POS_SEED_ERROR] Không tìm thấy chủ đề "${item.topicCode}" cho ${item.questionCode}`,
        );
      }

      // 1. Upsert word_families
      const familyRows: Array<{ id: number }> = await manager.query(
        `
        INSERT INTO word_families (
          root_word, core_meaning_vi, topic_id, cefr_level,
          has_homograph_forms, source_order, updated_at
        )
        VALUES ($1, $2, $3, $4::cefr_level_enum, $5, $6, NOW())
        ON CONFLICT (root_word) DO UPDATE
        SET core_meaning_vi = EXCLUDED.core_meaning_vi,
            topic_id = EXCLUDED.topic_id,
            cefr_level = EXCLUDED.cefr_level,
            has_homograph_forms = EXCLUDED.has_homograph_forms,
            source_order = EXCLUDED.source_order,
            updated_at = NOW()
        RETURNING id;
        `,
        [
          item.rootWord.trim().toLowerCase(),
          item.coreMeaningVi.trim(),
          topicId,
          item.cefrLevel,
          Boolean(item.hasHomographForms),
          item.sourceOrder,
        ],
      );
      const wordFamilyId = Number(familyRows[0].id);

      // 2. Upsert 4 word_family_forms
      let targetFormId: number | null = null;
      for (const form of item.forms) {
        const cleanWord = form.word.trim().toLowerCase();
        const vocabId = resolveVocabularyId(vocabByWordPos, form);

        if (form.sourceType === 'oxford_3000') {
          if (vocabId !== null) {
            linkedOxfordForms += 1;
          } else {
            unlinkedOxfordForms += 1;
            warnings.push(
              `[OX_LINK_MISS] ${item.questionCode}: "${cleanWord}" (${form.partOfSpeech}, ${form.sourceTag}) chưa khớp bản ghi trong vocabularies`,
            );
          }
        } else {
          extensionForms += 1;
        }

        const formRows: Array<{ id: number }> = await manager.query(
          `
          INSERT INTO word_family_forms (
            word_family_id, part_of_speech, word, vietnamese_meaning,
            source_type, source_tag, vocabulary_id, morphological_suffix
          )
          VALUES ($1, $2::pos_core_enum, $3, $4, $5::word_form_source_enum, $6, $7, $8)
          ON CONFLICT (word_family_id, part_of_speech) DO UPDATE
          SET word = EXCLUDED.word,
              vietnamese_meaning = EXCLUDED.vietnamese_meaning,
              source_type = EXCLUDED.source_type,
              source_tag = EXCLUDED.source_tag,
              vocabulary_id = EXCLUDED.vocabulary_id,
              morphological_suffix = EXCLUDED.morphological_suffix
          RETURNING id;
          `,
          [
            wordFamilyId,
            form.partOfSpeech,
            cleanWord,
            form.vietnameseMeaning.trim(),
            form.sourceType,
            form.sourceTag.trim(),
            vocabId,
            form.morphologicalSuffix ?? null,
          ],
        );

        const formId = Number(formRows[0].id);
        if (form.partOfSpeech === item.targetPos) {
          targetFormId = formId;
        }
      }

      if (targetFormId === null) {
        throw new Error(
          `[POS_SEED_ERROR] Không xác định được target_form_id cho ${item.questionCode}`,
        );
      }

      // 3. Upsert pos_cloze_questions
      await manager.query(
        `
        INSERT INTO pos_cloze_questions (
          question_code, word_family_id, target_form_id, target_pos,
          topic_id, cefr_level, sentence_template, completed_sentence,
          translation_vi, explanation_vi, grammar_clue_tag,
          requires_pos_label, capitalize_options, source_type, is_active, updated_at
        )
        VALUES (
          $1, $2, $3, $4::pos_core_enum,
          $5, $6::cefr_level_enum, $7, $8,
          $9, $10, $11,
          $12, $13, 'curated_254', TRUE, NOW()
        )
        ON CONFLICT (question_code) DO UPDATE
        SET word_family_id = EXCLUDED.word_family_id,
            target_form_id = EXCLUDED.target_form_id,
            target_pos = EXCLUDED.target_pos,
            topic_id = EXCLUDED.topic_id,
            cefr_level = EXCLUDED.cefr_level,
            sentence_template = EXCLUDED.sentence_template,
            completed_sentence = EXCLUDED.completed_sentence,
            translation_vi = EXCLUDED.translation_vi,
            explanation_vi = EXCLUDED.explanation_vi,
            grammar_clue_tag = EXCLUDED.grammar_clue_tag,
            requires_pos_label = EXCLUDED.requires_pos_label,
            capitalize_options = EXCLUDED.capitalize_options,
            updated_at = NOW();
        `,
        [
          item.questionCode,
          wordFamilyId,
          targetFormId,
          item.targetPos,
          topicId,
          item.cefrLevel,
          item.sentenceTemplate,
          item.completedSentence,
          item.translationVi,
          item.explanationVi,
          item.grammarClueTag ?? null,
          Boolean(item.requiresPosLabel),
          Boolean(item.capitalizeOptions),
        ],
      );
    }
  });

  const [counts] = await dataSource.query(`
    SELECT
      (SELECT COUNT(*)::int FROM word_families) AS "totalFamilies",
      (SELECT COUNT(*)::int FROM word_family_forms) AS "totalForms",
      (SELECT COUNT(*)::int FROM pos_cloze_questions) AS "totalQuestions";
  `);

  return {
    totalFamilies: Number(counts.totalFamilies),
    totalForms: Number(counts.totalForms),
    totalQuestions: Number(counts.totalQuestions),
    linkedOxfordForms,
    unlinkedOxfordForms,
    extensionForms,
    warnings,
  };
}
