import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SearchVocabDto } from '../dto/search-vocab.dto';
import { VALID_PARTS_OF_SPEECH } from '../entities/vocabulary.entity';

export function escapeLikeWildcards(input: string): string {
  return input.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function resolvePartOfSpeechCandidates(rawPos: string): string[] {
  const posClean = rawPos.trim().toLowerCase().replace(/\./g, '');
  const matched = VALID_PARTS_OF_SPEECH.filter(
    (pos) => pos.toLowerCase().replace(/\./g, '') === posClean,
  );
  if (matched.length > 0) {
    return Array.from(new Set(matched));
  }
  return Array.from(new Set([posClean, `${posClean}.`]));
}

function stripVietnameseAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

@Injectable()
export class VocabularyService {
  constructor(private readonly dataSource: DataSource) {}

  async searchVocabularies(dto: SearchVocabDto) {
    const hasQuery = typeof dto.q === 'string' && dto.q.trim().length > 0;
    const source = dto.source ?? 'all';
    const hasFilter = Boolean(
      dto.level || dto.partOfSpeech || dto.topicId || dto.page || source !== 'all',
    );

    if (!hasQuery && !hasFilter) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu gửi lên không hợp lệ',
        details: ['q should not be empty'],
      });
    }

    const normalizedQ = hasQuery ? dto.q!.trim().toLowerCase() : '';
    const unaccentedQ = hasQuery ? stripVietnameseAccents(normalizedQ) : '';
    const escapedQ = escapeLikeWildcards(normalizedQ);
    const escapedUnaccentedQ = escapeLikeWildcards(unaccentedQ);
    const limit = dto.limit ?? 20;
    const page = dto.page ?? 1;
    const offset = (page - 1) * limit;

    // Build index-friendly filter predicates to push directly into each branch of the UNION ALL
    const filterParams: unknown[] = [];
    let levelParamIdx: number | null = null;
    let posParamIdx: number | null = null;
    let topicParamIdx: number | null = null;

    if (dto.level) {
      levelParamIdx = filterParams.push(dto.level);
    }
    if (dto.partOfSpeech) {
      posParamIdx = filterParams.push(resolvePartOfSpeechCandidates(dto.partOfSpeech));
    }
    if (dto.topicId) {
      topicParamIdx = filterParams.push(dto.topicId);
    }

    const buildBranchWhere = (
      alias: 'v' | 'ev',
      extraPredicates: string[] = [],
      excludeRejected = false,
    ): string => {
      const clauses: string[] = [];
      if (excludeRejected) {
        clauses.push(`${alias}.status <> 'rejected'::extended_vocab_status_enum`);
      }
      if (levelParamIdx !== null) {
        clauses.push(`${alias}.cefr_level = $${levelParamIdx}::cefr_level_enum`);
      }
      if (posParamIdx !== null) {
        clauses.push(`${alias}.part_of_speech = ANY($${posParamIdx}::text[])`);
      }
      if (topicParamIdx !== null) {
        clauses.push(`${alias}.topic_id = $${topicParamIdx}`);
      }
      clauses.push(...extraPredicates);
      return clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    };

    const buildUnifiedCte = (
      oxPredicates: string[] = [],
      extPredicates: string[] = [],
    ): string => {
      const oxSelect = `
        SELECT
          v.id,
          v.word,
          v.cefr_level,
          v.cefr_level::text AS estimated_cefr,
          v.part_of_speech,
          v.sense_number,
          v.phonetic,
          v.vietnamese_meaning,
          v.example_en,
          v.example_vi,
          v.topic_id,
          v.audio_url,
          'oxford_3000'::text AS source_type,
          NULL::text AS verification_status,
          NULL::text AS contextual_note_vi
        FROM vocabularies v
        ${buildBranchWhere('v', oxPredicates, false)}
      `;

      const extSelect = `
        SELECT
          ev.id,
          ev.word,
          ev.cefr_level,
          ev.estimated_cefr::text AS estimated_cefr,
          ev.part_of_speech,
          ev.sense_number,
          ev.phonetic,
          ev.vietnamese_meaning,
          ev.example_en,
          ev.example_vi,
          ev.topic_id,
          ev.audio_url,
          'ai_extension'::text AS source_type,
          ev.status::text AS verification_status,
          ev.contextual_note_vi::text AS contextual_note_vi
        FROM extended_vocabularies ev
        ${buildBranchWhere('ev', extPredicates, true)}
      `;

      if (source === 'oxford_3000') {
        return `WITH unified_vocab AS (${oxSelect})`;
      }
      if (source === 'ai_extension') {
        return `WITH unified_vocab AS (${extSelect})`;
      }
      return `WITH unified_vocab AS (${oxSelect} UNION ALL ${extSelect})`;
    };

    const baseSelect = `
      SELECT
        v.id,
        v.word,
        v.cefr_level::text AS "cefrLevel",
        v.estimated_cefr AS "estimatedCefr",
        v.part_of_speech AS "partOfSpeech",
        v.sense_number AS "senseNumber",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.topic_id AS "topicId",
        t.name AS "topicName",
        v.audio_url AS "audioUrl",
        v.source_type AS "sourceType",
        v.verification_status AS "verificationStatus",
        v.contextual_note_vi AS "contextualNoteVi"
      FROM unified_vocab v
      LEFT JOIN topics t ON t.id = v.topic_id
    `;

    // Case 1: Browse by filters without search query
    if (!hasQuery) {
      const sourceCte = buildUnifiedCte();
      const countRows = await this.dataSource.query(
        `${sourceCte} SELECT COUNT(*)::int AS total FROM unified_vocab v;`,
        filterParams,
      );
      const total = Number(countRows[0]?.total ?? 0);

      const rows = await this.dataSource.query(
        `
        ${sourceCte}
        ${baseSelect}
        ORDER BY
          CASE WHEN v.source_type = 'oxford_3000' THEN 0 ELSE 1 END ASC,
          v.cefr_level ASC,
          v.word ASC,
          v.part_of_speech ASC,
          v.sense_number ASC
        LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2};
        `,
        [...filterParams, limit, offset],
      );

      if (dto.page !== undefined) {
        return {
          items: rows,
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        };
      }
      return rows;
    }

    // Case 2: Search with query q (English prefix OR Vietnamese unaccent meaning pushed into each branch)
    const params = [...filterParams];
    const pPrefixIdx = params.push(`${escapedQ}%`);
    const pViContainsIdx = params.push(`%${escapedUnaccentedQ}%`);

    const oxSearchPred = `(LOWER(v.word) LIKE $${pPrefixIdx} ESCAPE '\\' OR immutable_unaccent(LOWER(v.vietnamese_meaning)) LIKE $${pViContainsIdx} ESCAPE '\\')`;
    const extSearchPred = `(LOWER(ev.word) LIKE $${pPrefixIdx} ESCAPE '\\' OR immutable_unaccent(LOWER(ev.vietnamese_meaning)) LIKE $${pViContainsIdx} ESCAPE '\\')`;
    const searchCte = buildUnifiedCte([oxSearchPred], [extSearchPred]);

    const countRows = await this.dataSource.query(
      `${searchCte} SELECT COUNT(*)::int AS total FROM unified_vocab v;`,
      params,
    );
    let total = Number(countRows[0]?.total ?? 0);

    let rows = await this.dataSource.query(
      `
      ${searchCte}
      ${baseSelect}
      ORDER BY
        CASE WHEN LOWER(v.word) LIKE $${pPrefixIdx} ESCAPE '\\' THEN 0 ELSE 1 END ASC,
        CASE WHEN v.source_type = 'oxford_3000' THEN 0 ELSE 1 END ASC,
        LENGTH(v.word) ASC,
        v.word ASC,
        v.cefr_level ASC,
        v.part_of_speech ASC,
        v.sense_number ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
      `,
      [...params, limit, offset],
    );

    // Case 3: Gentle English spelling typo fallback via pg_trgm (pushed into each branch)
    if (rows.length === 0 && /^[a-z]{4,30}$/.test(normalizedQ)) {
      const trgmParams = [...filterParams];
      const pExactIdx = trgmParams.push(normalizedQ);
      const oxTrgmPred = `similarity(LOWER(v.word), $${pExactIdx}) >= 0.45`;
      const extTrgmPred = `similarity(LOWER(ev.word), $${pExactIdx}) >= 0.45`;
      const trgmCte = buildUnifiedCte([oxTrgmPred], [extTrgmPred]);

      const trgmCount = await this.dataSource.query(
        `${trgmCte} SELECT COUNT(*)::int AS total FROM unified_vocab v;`,
        trgmParams,
      );
      total = Number(trgmCount[0]?.total ?? 0);

      rows = await this.dataSource.query(
        `
        ${trgmCte}
        ${baseSelect}
        ORDER BY
          similarity(LOWER(v.word), $${pExactIdx}) DESC,
          CASE WHEN v.source_type = 'oxford_3000' THEN 0 ELSE 1 END ASC,
          LENGTH(v.word) ASC,
          v.word ASC
        LIMIT $${trgmParams.length + 1} OFFSET $${trgmParams.length + 2};
        `,
        [...trgmParams, limit, offset],
      );
    }

    if (dto.page !== undefined) {
      return {
        items: rows,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      };
    }

    return rows;
  }

  async findVocabularyById(id: number) {
    const rows = await this.dataSource.query(
      `
      SELECT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.sense_number AS "senseNumber",
        v.phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        v.topic_id AS "topicId",
        v.audio_url AS "audioUrl",
        'oxford_3000'::text AS "sourceType"
      FROM vocabularies v
      WHERE v.id = $1;
      `,
      [id],
    );

    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'VOCABULARY_NOT_FOUND',
        message: 'Từ vựng không tồn tại',
        details: null,
      });
    }

    return rows[0];
  }

  async listSavedWords(userId: number) {
    const rows = await this.dataSource.query(
      `
      SELECT
        COALESCE(sw.vocabulary_id, sw.extended_vocabulary_id) AS "vocabularyId",
        sw.extended_vocabulary_id AS "extendedVocabularyId",
        CASE WHEN sw.extended_vocabulary_id IS NOT NULL THEN 'ai_extension' ELSE 'oxford_3000' END AS "sourceType",
        COALESCE(v.word, ev.word) AS word,
        COALESCE(v.cefr_level::text, ev.cefr_level::text) AS "cefrLevel",
        COALESCE(ev.estimated_cefr, v.cefr_level::text) AS "estimatedCefr",
        COALESCE(v.part_of_speech, ev.part_of_speech) AS "partOfSpeech",
        COALESCE(v.phonetic, ev.phonetic, '') AS phonetic,
        COALESCE(v.vietnamese_meaning, ev.vietnamese_meaning) AS "vietnameseMeaning",
        sw.created_at AS "savedAt"
      FROM user_saved_words sw
      LEFT JOIN vocabularies v ON v.id = sw.vocabulary_id
      LEFT JOIN extended_vocabularies ev ON ev.id = sw.extended_vocabulary_id
      WHERE sw.user_id = $1
        AND (v.id IS NOT NULL OR (ev.id IS NOT NULL AND ev.status <> 'rejected'))
      ORDER BY sw.created_at DESC, sw.id DESC;
      `,
      [userId],
    );
    return rows;
  }

  async saveWord(userId: number, vocabularyId: number) {
    const vocab = await this.findVocabularyById(vocabularyId);

    const inserted = await this.dataSource.query(
      `
      INSERT INTO user_saved_words (user_id, vocabulary_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, vocabulary_id)
      DO UPDATE SET vocabulary_id = EXCLUDED.vocabulary_id
      RETURNING created_at AS "savedAt";
      `,
      [userId, vocabularyId],
    );

    return {
      vocabularyId: Number(vocab.id),
      word: String(vocab.word),
      cefrLevel: String(vocab.cefrLevel),
      partOfSpeech: String(vocab.partOfSpeech),
      phonetic: String(vocab.phonetic ?? ''),
      vietnameseMeaning: String(vocab.vietnameseMeaning),
      savedAt: inserted[0]?.savedAt ?? new Date().toISOString(),
    };
  }

  async unsaveWord(userId: number, vocabularyId: number) {
    await this.dataSource.query(
      `DELETE FROM user_saved_words WHERE user_id = $1 AND vocabulary_id = $2;`,
      [userId, vocabularyId],
    );
    return null;
  }
}
