import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import {
  AdminAddLessonVocabularyDto,
  AdminCreateLessonDto,
  AdminCreateVocabularyDto,
  AdminQueryLessonsDto,
  AdminQueryVocabulariesDto,
  AdminUpdateLessonDto,
  AdminUpdateVocabularyDto,
} from '../dto/admin-vocabulary.dto';
import { escapeLikeWildcards } from './vocabulary.service';

@Injectable()
export class AdminVocabularyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  private async ensureTopicExists(topicId: number): Promise<void> {
    const rows = await this.dataSource.query(`SELECT id FROM topics WHERE id = $1 LIMIT 1;`, [topicId]);
    if (rows.length === 0) {
      throw new NotFoundException({
        code: 'TOPIC_NOT_FOUND',
        message: 'Chủ đề không tồn tại',
        details: null,
      });
    }
  }

  private async syncLessonWordCount(lessonId: number): Promise<number> {
    const rows = await this.dataSource.query(
      `
      UPDATE lessons
      SET word_count = (
        SELECT COUNT(*)::int FROM lesson_vocabularies WHERE lesson_id = $1
      )
      WHERE id = $1
      RETURNING word_count AS "wordCount";
      `,
      [lessonId],
    );
    return Number(rows[0]?.wordCount ?? 0);
  }

  // ==================== VOCABULARIES CRUD ====================

  async listVocabulariesPaginated(query: AdminQueryVocabulariesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.q?.trim()) {
      const escaped = escapeLikeWildcards(query.q.trim().toLowerCase());
      params.push(`%${escaped}%`);
      const pIdx = params.length;
      clauses.push(
        `(LOWER(v.word) LIKE $${pIdx} ESCAPE '\\' OR LOWER(v.vietnamese_meaning) LIKE $${pIdx} ESCAPE '\\')`,
      );
    }

    if (query.level) {
      params.push(query.level);
      clauses.push(`v.cefr_level = $${params.length}::cefr_level_enum`);
    }

    if (query.topicId !== undefined) {
      params.push(query.topicId);
      clauses.push(`v.topic_id = $${params.length}`);
    }

    if (query.partOfSpeech?.trim()) {
      params.push(query.partOfSpeech.trim().toLowerCase().replace(/\./g, ''));
      clauses.push(`REPLACE(LOWER(v.part_of_speech), '.', '') = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const [items, countRows] = await Promise.all([
      this.dataSource.query(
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
          t.name_vi AS "topicName",
          v.audio_url AS "audioUrl",
          v.updated_at AS "updatedAt"
        FROM vocabularies v
        INNER JOIN topics t ON t.id = v.topic_id
        ${whereSql}
        ORDER BY v.id DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, limit, offset],
      ),
      this.dataSource.query(
        `SELECT COUNT(*)::int AS total FROM vocabularies v ${whereSql};`,
        params,
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createVocabulary(
    adminId: number,
    dto: AdminCreateVocabularyDto,
    ipAddress?: string,
  ) {
    await this.ensureTopicExists(dto.topicId);

    const maxSenseRows = await this.dataSource.query(
      `
      SELECT COALESCE(MAX(sense_number), 0)::int AS max_sense
      FROM vocabularies
      WHERE LOWER(word) = LOWER($1)
        AND cefr_level = $2::cefr_level_enum
        AND part_of_speech = $3;
      `,
      [dto.word, dto.cefrLevel, dto.partOfSpeech],
    );
    const nextSense = Number(maxSenseRows[0]?.max_sense ?? 0) + 1;

    const inserted = await this.dataSource.query(
      `
      INSERT INTO vocabularies (
        word, cefr_level, part_of_speech, sense_number,
        phonetic, vietnamese_meaning, example_en, example_vi,
        topic_id, audio_url
      )
      VALUES ($1, $2::cefr_level_enum, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING
        id,
        word,
        cefr_level AS "cefrLevel",
        part_of_speech AS "partOfSpeech",
        sense_number AS "senseNumber",
        phonetic,
        vietnamese_meaning AS "vietnameseMeaning",
        example_en AS "exampleEn",
        example_vi AS "exampleVi",
        topic_id AS "topicId",
        audio_url AS "audioUrl";
      `,
      [
        dto.word,
        dto.cefrLevel,
        dto.partOfSpeech,
        nextSense,
        dto.phonetic,
        dto.vietnameseMeaning,
        dto.exampleEn,
        dto.exampleVi,
        dto.topicId,
        dto.audioUrl ?? null,
      ],
    );

    const vocab = inserted[0];
    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_VOCAB_CREATED',
      targetType: 'vocabulary',
      targetId: vocab.id,
      status: 'SUCCESS',
      ipAddress,
    });

    return vocab;
  }

  async updateVocabulary(
    adminId: number,
    vocabId: number,
    dto: AdminUpdateVocabularyDto,
    ipAddress?: string,
  ) {
    const existingRows = await this.dataSource.query(
      `SELECT id, word, cefr_level AS "cefrLevel", part_of_speech AS "partOfSpeech" FROM vocabularies WHERE id = $1 LIMIT 1;`,
      [vocabId],
    );
    if (existingRows.length === 0) {
      throw new NotFoundException({
        code: 'VOCABULARY_NOT_FOUND',
        message: 'Từ vựng không tồn tại',
        details: null,
      });
    }

    if (dto.topicId !== undefined) {
      await this.ensureTopicExists(dto.topicId);
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    const fieldMap: Array<[keyof AdminUpdateVocabularyDto, string, string?]> = [
      ['word', 'word'],
      ['cefrLevel', 'cefr_level', '::cefr_level_enum'],
      ['partOfSpeech', 'part_of_speech'],
      ['phonetic', 'phonetic'],
      ['vietnameseMeaning', 'vietnamese_meaning'],
      ['exampleEn', 'example_en'],
      ['exampleVi', 'example_vi'],
      ['topicId', 'topic_id'],
      ['audioUrl', 'audio_url'],
    ];

    for (const [dtoKey, colName, cast] of fieldMap) {
      if (dto[dtoKey] !== undefined) {
        params.push(dto[dtoKey]);
        updates.push(`${colName} = $${params.length}${cast ?? ''}`);
      }
    }

    if (updates.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Không có trường dữ liệu nào để cập nhật',
        details: null,
      });
    }

    updates.push(`updated_at = NOW()`);
    params.push(vocabId);

    try {
      const updated = await this.dataSource.query(
        `
        UPDATE vocabularies
        SET ${updates.join(', ')}
        WHERE id = $${params.length}
        RETURNING
          id,
          word,
          cefr_level AS "cefrLevel",
          part_of_speech AS "partOfSpeech",
          sense_number AS "senseNumber",
          phonetic,
          vietnamese_meaning AS "vietnameseMeaning",
          example_en AS "exampleEn",
          example_vi AS "exampleVi",
          topic_id AS "topicId",
          audio_url AS "audioUrl";
        `,
        params,
      );

      await this.auditService.log({
        actorUserId: adminId,
        action: 'ADMIN_VOCAB_UPDATED',
        targetType: 'vocabulary',
        targetId: vocabId,
        status: 'SUCCESS',
        ipAddress,
      });

      return updated[0];
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException({
          code: 'VOCABULARY_DUPLICATE',
          message: 'Bản ghi từ vựng với cùng từ, cấp độ, loại từ và số nghĩa đã tồn tại',
          details: null,
        });
      }
      throw err;
    }
  }

  async deleteVocabulary(adminId: number, vocabId: number, ipAddress?: string) {
    const affectedLessons: Array<{ lessonId: number }> = await this.dataSource.query(
      `SELECT DISTINCT lesson_id AS "lessonId" FROM lesson_vocabularies WHERE vocabulary_id = $1;`,
      [vocabId],
    );

    const deleted = await this.dataSource.query(
      `DELETE FROM vocabularies WHERE id = $1 RETURNING id;`,
      [vocabId],
    );
    const deletedRows = Array.isArray(deleted[0]) ? deleted[0] : deleted;
    if (deletedRows.length === 0) {
      throw new NotFoundException({
        code: 'VOCABULARY_NOT_FOUND',
        message: 'Từ vựng không tồn tại',
        details: null,
      });
    }

    for (const row of affectedLessons) {
      await this.syncLessonWordCount(row.lessonId);
    }

    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_VOCAB_DELETED',
      targetType: 'vocabulary',
      targetId: vocabId,
      status: 'SUCCESS',
      ipAddress,
    });

    return { deletedId: vocabId };
  }

  // ==================== LESSONS CRUD ====================

  async listLessonsPaginated(query: AdminQueryLessonsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.q?.trim()) {
      const escaped = escapeLikeWildcards(query.q.trim().toLowerCase());
      params.push(`%${escaped}%`);
      const pIdx = params.length;
      clauses.push(
        `(LOWER(l.title) LIKE $${pIdx} ESCAPE '\\' OR LOWER(t.name_vi) LIKE $${pIdx} ESCAPE '\\')`,
      );
    }

    if (query.level) {
      params.push(query.level);
      clauses.push(`l.cefr_level = $${params.length}::cefr_level_enum`);
    }

    if (query.topicId !== undefined) {
      params.push(query.topicId);
      clauses.push(`l.topic_id = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

    const [items, countRows] = await Promise.all([
      this.dataSource.query(
        `
        SELECT
          l.id,
          l.topic_id AS "topicId",
          t.name_vi AS "topicName",
          l.cefr_level AS "cefrLevel",
          l.title,
          l.order_index AS "orderIndex",
          l.word_count AS "wordCount",
          l.created_at AS "createdAt"
        FROM lessons l
        INNER JOIN topics t ON t.id = l.topic_id
        ${whereSql}
        ORDER BY l.cefr_level ASC, l.topic_id ASC, l.order_index ASC, l.id ASC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2};
        `,
        [...params, limit, offset],
      ),
      this.dataSource.query(
        `
        SELECT COUNT(*)::int AS total
        FROM lessons l
        INNER JOIN topics t ON t.id = l.topic_id
        ${whereSql};
        `,
        params,
      ),
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createLesson(adminId: number, dto: AdminCreateLessonDto, ipAddress?: string) {
    await this.ensureTopicExists(dto.topicId);

    let orderIndex = dto.orderIndex;
    if (!orderIndex) {
      const maxRows = await this.dataSource.query(
        `
        SELECT COALESCE(MAX(order_index), 0)::int AS max_order
        FROM lessons
        WHERE topic_id = $1 AND cefr_level = $2::cefr_level_enum;
        `,
        [dto.topicId, dto.cefrLevel],
      );
      orderIndex = Number(maxRows[0]?.max_order ?? 0) + 1;
    }

    try {
      const inserted = await this.dataSource.query(
        `
        INSERT INTO lessons (topic_id, cefr_level, title, order_index, word_count)
        VALUES ($1, $2::cefr_level_enum, $3, $4, 0)
        RETURNING
          id,
          topic_id AS "topicId",
          cefr_level AS "cefrLevel",
          title,
          order_index AS "orderIndex",
          word_count AS "wordCount";
        `,
        [dto.topicId, dto.cefrLevel, dto.title, orderIndex],
      );

      const lesson = inserted[0];
      await this.auditService.log({
        actorUserId: adminId,
        action: 'ADMIN_LESSON_CREATED',
        targetType: 'lesson',
        targetId: lesson.id,
        status: 'SUCCESS',
        ipAddress,
      });

      return lesson;
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException({
          code: 'LESSON_ORDER_CONFLICT',
          message: 'Thứ tự bài học (orderIndex) này đã tồn tại trong cùng chủ đề và cấp độ',
          details: null,
        });
      }
      throw err;
    }
  }

  async updateLesson(
    adminId: number,
    lessonId: number,
    dto: AdminUpdateLessonDto,
    ipAddress?: string,
  ) {
    const existing = await this.dataSource.query(
      `SELECT id FROM lessons WHERE id = $1 LIMIT 1;`,
      [lessonId],
    );
    if (existing.length === 0) {
      throw new NotFoundException({
        code: 'LESSON_NOT_FOUND',
        message: 'Bài học không tồn tại',
        details: null,
      });
    }

    if (dto.topicId !== undefined) {
      await this.ensureTopicExists(dto.topicId);
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (dto.topicId !== undefined) {
      params.push(dto.topicId);
      updates.push(`topic_id = $${params.length}`);
    }
    if (dto.cefrLevel !== undefined) {
      params.push(dto.cefrLevel);
      updates.push(`cefr_level = $${params.length}::cefr_level_enum`);
    }
    if (dto.title !== undefined) {
      params.push(dto.title);
      updates.push(`title = $${params.length}`);
    }
    if (dto.orderIndex !== undefined) {
      params.push(dto.orderIndex);
      updates.push(`order_index = $${params.length}`);
    }

    if (updates.length === 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Không có trường dữ liệu nào để cập nhật',
        details: null,
      });
    }

    params.push(lessonId);

    try {
      const updated = await this.dataSource.query(
        `
        UPDATE lessons
        SET ${updates.join(', ')}
        WHERE id = $${params.length}
        RETURNING
          id,
          topic_id AS "topicId",
          cefr_level AS "cefrLevel",
          title,
          order_index AS "orderIndex",
          word_count AS "wordCount";
        `,
        params,
      );

      await this.auditService.log({
        actorUserId: adminId,
        action: 'ADMIN_LESSON_UPDATED',
        targetType: 'lesson',
        targetId: lessonId,
        status: 'SUCCESS',
        ipAddress,
      });

      return updated[0];
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException({
          code: 'LESSON_ORDER_CONFLICT',
          message: 'Thứ tự bài học (orderIndex) bị trùng trong cùng chủ đề và cấp độ',
          details: null,
        });
      }
      throw err;
    }
  }

  async deleteLesson(adminId: number, lessonId: number, ipAddress?: string) {
    const deleted = await this.dataSource.query(
      `DELETE FROM lessons WHERE id = $1 RETURNING id;`,
      [lessonId],
    );
    const deletedRows = Array.isArray(deleted[0]) ? deleted[0] : deleted;
    if (deletedRows.length === 0) {
      throw new NotFoundException({
        code: 'LESSON_NOT_FOUND',
        message: 'Bài học không tồn tại',
        details: null,
      });
    }

    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_LESSON_DELETED',
      targetType: 'lesson',
      targetId: lessonId,
      status: 'SUCCESS',
      ipAddress,
    });

    return { deletedId: lessonId };
  }

  async addVocabularyToLesson(
    adminId: number,
    lessonId: number,
    dto: AdminAddLessonVocabularyDto,
    ipAddress?: string,
  ) {
    const [lessonRows, vocabRows] = await Promise.all([
      this.dataSource.query(`SELECT id FROM lessons WHERE id = $1 LIMIT 1;`, [lessonId]),
      this.dataSource.query(`SELECT id FROM vocabularies WHERE id = $1 LIMIT 1;`, [dto.vocabularyId]),
    ]);

    if (lessonRows.length === 0) {
      throw new NotFoundException({
        code: 'LESSON_NOT_FOUND',
        message: 'Bài học không tồn tại',
        details: null,
      });
    }
    if (vocabRows.length === 0) {
      throw new NotFoundException({
        code: 'VOCABULARY_NOT_FOUND',
        message: 'Từ vựng không tồn tại',
        details: null,
      });
    }

    const exists = await this.dataSource.query(
      `SELECT id FROM lesson_vocabularies WHERE lesson_id = $1 AND vocabulary_id = $2 LIMIT 1;`,
      [lessonId, dto.vocabularyId],
    );
    if (exists.length > 0) {
      throw new ConflictException({
        code: 'VOCABULARY_ALREADY_IN_LESSON',
        message: 'Từ vựng này đã có trong bài học',
        details: null,
      });
    }

    const maxOrderRows = await this.dataSource.query(
      `SELECT COALESCE(MAX(order_in_lesson), 0)::int AS max_order FROM lesson_vocabularies WHERE lesson_id = $1;`,
      [lessonId],
    );
    const nextOrder = Number(maxOrderRows[0]?.max_order ?? 0) + 1;

    await this.dataSource.query(
      `
      INSERT INTO lesson_vocabularies (lesson_id, vocabulary_id, order_in_lesson)
      VALUES ($1, $2, $3);
      `,
      [lessonId, dto.vocabularyId, nextOrder],
    );

    const wordCount = await this.syncLessonWordCount(lessonId);

    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_LESSON_VOCAB_ADDED',
      targetType: 'lesson',
      targetId: lessonId,
      status: 'SUCCESS',
      ipAddress,
    });

    return { lessonId, vocabularyId: dto.vocabularyId, orderInLesson: nextOrder, wordCount };
  }

  async removeVocabularyFromLesson(
    adminId: number,
    lessonId: number,
    vocabularyId: number,
    ipAddress?: string,
  ) {
    const deleted = await this.dataSource.query(
      `
      DELETE FROM lesson_vocabularies
      WHERE lesson_id = $1 AND vocabulary_id = $2
      RETURNING id;
      `,
      [lessonId, vocabularyId],
    );
    const deletedRows = Array.isArray(deleted[0]) ? deleted[0] : deleted;
    if (deletedRows.length === 0) {
      throw new NotFoundException({
        code: 'CARD_NOT_IN_LESSON',
        message: 'Từ vựng không nằm trong bài học này',
        details: null,
      });
    }

    // Đánh lại thứ tự order_in_lesson liên tục 1..N
    await this.dataSource.query(
      `
      WITH reordered AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY order_in_lesson ASC, id ASC) AS new_order
        FROM lesson_vocabularies
        WHERE lesson_id = $1
      )
      UPDATE lesson_vocabularies lv
      SET order_in_lesson = r.new_order
      FROM reordered r
      WHERE lv.id = r.id;
      `,
      [lessonId],
    );

    const wordCount = await this.syncLessonWordCount(lessonId);

    await this.auditService.log({
      actorUserId: adminId,
      action: 'ADMIN_LESSON_VOCAB_REMOVED',
      targetType: 'lesson',
      targetId: lessonId,
      status: 'SUCCESS',
      ipAddress,
    });

    return { lessonId, vocabularyId, wordCount };
  }
}
