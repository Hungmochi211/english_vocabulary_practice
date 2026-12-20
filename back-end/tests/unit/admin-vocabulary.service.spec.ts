import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../../src/modules/audit/audit.service';
import { CefrLevel } from '../../src/modules/vocabulary/entities/vocabulary.entity';
import { AdminVocabularyService } from '../../src/modules/vocabulary/services/admin-vocabulary.service';

describe('AdminVocabularyService (CRUD Từ vựng & Bài học)', () => {
  let dataSource: { query: jest.Mock };
  let auditService: { log: jest.Mock };
  let service: AdminVocabularyService;

  beforeEach(() => {
    dataSource = { query: jest.fn() };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    service = new AdminVocabularyService(
      dataSource as unknown as DataSource,
      auditService as unknown as AuditService,
    );
  });

  it('tạo từ vựng mới hợp lệ và ghi audit log ADMIN_VOCAB_CREATED', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 1 }]) // ensureTopicExists
      .mockResolvedValueOnce([{ max_sense: 0 }]) // max sense_number
      .mockResolvedValueOnce([
        {
          id: 5001,
          word: 'sunrise',
          cefrLevel: 'A2',
          partOfSpeech: 'n.',
          senseNumber: 1,
          phonetic: '/ˈsʌnraɪz/',
          vietnameseMeaning: 'bình minh',
          exampleEn: 'We watched the sunrise from the hill.',
          exampleVi: 'Chúng tôi ngắm bình minh từ trên đồi.',
          topicId: 1,
          audioUrl: null,
        },
      ]);

    const created = await service.createVocabulary(
      3,
      {
        word: 'sunrise',
        cefrLevel: CefrLevel.A2,
        partOfSpeech: 'n.',
        phonetic: '/ˈsʌnraɪz/',
        vietnameseMeaning: 'bình minh',
        exampleEn: 'We watched the sunrise from the hill.',
        exampleVi: 'Chúng tôi ngắm bình minh từ trên đồi.',
        topicId: 1,
      },
      '127.0.0.1',
    );

    expect(created.id).toBe(5001);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 3,
        action: 'ADMIN_VOCAB_CREATED',
        targetType: 'vocabulary',
        targetId: 5001,
      }),
    );
  });

  it('xóa từ vựng tự động đồng bộ lại word_count cho các bài học chứa từ đó', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ lessonId: 12 }]) // affectedLessons
      .mockResolvedValueOnce([{ id: 5001 }]) // DELETE vocabularies RETURNING id
      .mockResolvedValueOnce([{ wordCount: 15 }]); // syncLessonWordCount

    const res = await service.deleteVocabulary(3, 5001, '127.0.0.1');

    expect(res).toEqual({ deletedId: 5001 });
    expect(dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE lessons'),
      [12],
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ADMIN_VOCAB_DELETED',
        targetId: 5001,
      }),
    );
  });

  it('chặn thêm từ trùng đã có sẵn trong bài học (409 VOCABULARY_ALREADY_IN_LESSON)', async () => {
    dataSource.query
      .mockResolvedValueOnce([{ id: 1 }]) // lesson exists
      .mockResolvedValueOnce([{ id: 10 }]) // vocab exists
      .mockResolvedValueOnce([{ id: 99 }]); // already in lesson_vocabularies

    await expect(
      service.addVocabularyToLesson(3, 1, { vocabularyId: 10 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('ném 404 LESSON_NOT_FOUND khi xóa bài học không tồn tại', async () => {
    dataSource.query.mockResolvedValueOnce([]);
    await expect(service.deleteLesson(3, 999999)).rejects.toBeInstanceOf(NotFoundException);
  });
});
