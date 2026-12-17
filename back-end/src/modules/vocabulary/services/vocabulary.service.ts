import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SearchVocabDto } from '../dto/search-vocab.dto';

export function escapeLikeWildcards(input: string): string {
  return input.replace(/[\\%_]/g, (match) => `\\${match}`);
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
    const hasFilter = Boolean(dto.level || dto.partOfSpeech || dto.topicId || dto.page);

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

    const filterClauses: string[] = [];
    const filterParams: unknown[] = [];

    if (dto.level) {
      filterParams.push(dto.level);
      filterClauses.push(`v.cefr_level = $${filterParams.length}`);
    }

    if (dto.partOfSpeech) {
      const posClean = dto.partOfSpeech.trim().toLowerCase().replace(/\./g, '');
      filterParams.push(posClean);
      filterClauses.push(`REPLACE(LOWER(v.part_of_speech), '.', '') = $${filterParams.length}`);
    }

    if (dto.topicId) {
      filterParams.push(dto.topicId);
      filterClauses.push(`v.topic_id = $${filterParams.length}`);
    }

    const baseSelect = `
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
        v.audio_url AS "audioUrl"
      FROM vocabularies v
    `;

    // Case 1: Browse by filters without search query
    if (!hasQuery) {
      const whereSql = filterClauses.length ? `WHERE ${filterClauses.join(' AND ')}` : '';
      const countRows = await this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM vocabularies v ${whereSql};`,
        filterParams,
      );
      const total = Number(countRows[0]?.total ?? 0);

      const rows = await this.dataSource.query(
        `
        ${baseSelect}
        ${whereSql}
        ORDER BY v.cefr_level ASC, v.word ASC, v.part_of_speech ASC, v.sense_number ASC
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

    // Case 2: Search with query q (1: English prefix OR Vietnamese unaccent meaning)
    const params = [...filterParams];
    const pPrefixIdx = params.push(`${escapedQ}%`);
    const pViContainsIdx = params.push(`%${escapedUnaccentedQ}%`);

    const searchPredicate = `(LOWER(v.word) LIKE $${pPrefixIdx} ESCAPE '\\' OR immutable_unaccent(LOWER(v.vietnamese_meaning)) LIKE $${pViContainsIdx} ESCAPE '\\')`;
    const allClauses = [...filterClauses, searchPredicate];
    const whereSql = `WHERE ${allClauses.join(' AND ')}`;

    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM vocabularies v ${whereSql};`,
      params,
    );
    let total = Number(countRows[0]?.total ?? 0);

    let rows = await this.dataSource.query(
      `
      ${baseSelect}
      ${whereSql}
      ORDER BY
        CASE WHEN LOWER(v.word) LIKE $${pPrefixIdx} ESCAPE '\\' THEN 0 ELSE 1 END ASC,
        LENGTH(v.word) ASC,
        v.word ASC,
        v.cefr_level ASC,
        v.part_of_speech ASC,
        v.sense_number ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
      `,
      [...params, limit, offset],
    );

    // Case 3: Gentle English spelling typo fallback via pg_trgm (only pure ASCII letters >= 4 chars)
    if (rows.length === 0 && /^[a-z]{4,30}$/.test(normalizedQ)) {
      const trgmParams = [...filterParams];
      const pExactIdx = trgmParams.push(normalizedQ);
      const trgmClauses = [...filterClauses, `similarity(LOWER(v.word), $${pExactIdx}) >= 0.45`];
      const trgmWhere = `WHERE ${trgmClauses.join(' AND ')}`;

      const trgmCount = await this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM vocabularies v ${trgmWhere};`,
        trgmParams,
      );
      total = Number(trgmCount[0]?.total ?? 0);

      rows = await this.dataSource.query(
        `
        ${baseSelect}
        ${trgmWhere}
        ORDER BY similarity(LOWER(v.word), $${pExactIdx}) DESC, LENGTH(v.word) ASC, v.word ASC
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
        v.audio_url AS "audioUrl"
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
        sw.vocabulary_id AS "vocabularyId",
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        COALESCE(v.phonetic, '') AS phonetic,
        v.vietnamese_meaning AS "vietnameseMeaning",
        sw.created_at AS "savedAt"
      FROM user_saved_words sw
      INNER JOIN vocabularies v ON v.id = sw.vocabulary_id
      WHERE sw.user_id = $1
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
