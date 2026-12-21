import { ConflictException } from '@nestjs/common';
import {
  computeCommitPayloadHash,
  mergeUserNotes,
  ReadingImportService,
} from '../../src/modules/reading-import/services/reading-import.service';
import { CommitImportDto } from '../../src/modules/reading-import/dto/commit-import.dto';

describe('ReadingImportService - commitImport (US2)', () => {
  it('merges user notes without duplicating identical segments', () => {
    expect(mergeUserNotes('giảm nhẹ', 'giảm bớt')).toBe('giảm nhẹ | giảm bớt');
    expect(mergeUserNotes('giảm nhẹ', 'Giảm nhẹ')).toBe('giảm nhẹ');
    expect(mergeUserNotes(null, 'note mới')).toBe('note mới');
    expect(mergeUserNotes('note cũ', null)).toBe('note cũ');
  });

  it('computes identical canonical SHA-256 hash regardless of item order', () => {
    const base: CommitImportDto = {
      sourceTitle: 'Passage 1',
      sourceType: 'docx',
      items: [
        {
          word: 'mitigate',
          partOfSpeech: 'v.',
          topicId: 2,
          origin: 'annotated',
          vietnameseMeaning: 'giảm nhẹ',
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
          userNote: 'ghi chú',
          contextSentence: 'Mitigate risks.',
        },
        {
          word: 'adapt',
          partOfSpeech: 'v.',
          topicId: 2,
          origin: 'suggested',
          vietnameseMeaning: 'thích nghi',
          phonetic: '/əˈdæpt/',
          userNote: null,
          contextSentence: 'Adapt fast.',
        },
      ],
    };

    const reordered: CommitImportDto = {
      ...base,
      items: [base.items[1], base.items[0]],
    };

    expect(computeCommitPayloadHash(base)).toBe(computeCommitPayloadHash(reordered));
  });

  it('replays existing importSetId when clientRequestId matches payload hash, and throws 409 Conflict when payload differs', async () => {
    const dto: CommitImportDto = {
      clientRequestId: '11111111-1111-4111-8111-111111111111',
      sourceTitle: 'IELTS Passage 1',
      sourceType: 'image',
      items: [
        {
          word: 'mitigate',
          partOfSpeech: 'v.',
          topicId: 2,
          origin: 'annotated',
          vietnameseMeaning: 'làm giảm nhẹ',
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
        },
      ],
    };
    const expectedHash = computeCommitPayloadHash(dto);

    const importSetRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 77,
        sourceTitle: 'IELTS Passage 1',
        savedWordCount: 1,
        requestPayloadHash: expectedHash,
      }),
    };
    const appearanceRepo = {
      find: jest.fn().mockResolvedValue([{ userReadingVocabId: 901 }]),
    };

    const service = new ReadingImportService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      importSetRepo as any,
      {} as any,
      appearanceRepo as any,
    );

    const replay = await service.commitImport(10, dto);
    expect(replay.importSetId).toBe(77);
    expect(replay.lessonChunks).toEqual([{ chunkIndex: 1, wordCount: 1, vocabIds: [901] }]);

    // Mutate payload with same clientRequestId -> 409 Conflict
    const modifiedDto: CommitImportDto = {
      ...dto,
      sourceTitle: 'Different Reading Title',
    };
    await expect(service.commitImport(10, modifiedDto)).rejects.toThrow(ConflictException);
  });

  it('merges same (word, pos) keeping existing meaning & SM-2 while creating separate row for different POS', async () => {
    const savedSets: any[] = [];
    const updatedVocabs: any[] = [];
    const savedSm2: any[] = [];
    const upsertedAppearances: any[] = [];

    const mockManager = {
      getRepository: (entity: any) => {
        const name = entity.name;
        if (name === 'UserReadingImportSet') {
          return {
            create: (x: any) => x,
            save: jest.fn(async (x: any) => {
              const row = { ...x, id: 55 };
              savedSets.push(row);
              return row;
            }),
          };
        }
        if (name === 'UserReadingVocabulary') {
          return {
            findOne: jest.fn(async ({ where }: any) => {
              if (where.word === 'record' && where.partOfSpeech === 'n.') {
                return {
                  id: 301,
                  userId: 10,
                  word: 'record',
                  partOfSpeech: 'n.',
                  vietnameseMeaning: 'bản ghi cũ của người dùng',
                  userNote: 'ghi chú cũ',
                  latestContextSentence: 'Old sentence.',
                };
              }
              return null;
            }),
            update: jest.fn(async (id: number, patch: any) => {
              updatedVocabs.push({ id, patch });
            }),
          };
        }
        if (name === 'UserReadingVocabAppearance') {
          return {
            upsert: jest.fn(async (row: any) => {
              upsertedAppearances.push(row);
            }),
          };
        }
        if (name === 'UserReadingSm2Review') {
          return {
            create: (x: any) => x,
            save: jest.fn(async (row: any) => {
              savedSm2.push(row);
              return row;
            }),
          };
        }
        return {};
      },
      query: jest.fn(async () => [{ id: 302, inserted: true }]),
    };

    const dataSource = {
      transaction: jest.fn(async (cb: any) => cb(mockManager)),
    };

    const service = new ReadingImportService(
      dataSource as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { findOne: jest.fn().mockResolvedValue(null) } as any,
      {} as any,
      {} as any,
    );

    const res = await service.commitImport(10, {
      sourceTitle: 'Bài đọc 2',
      sourceType: 'docx',
      items: [
        // Same (record, n.) -> merge
        {
          word: 'record',
          partOfSpeech: 'n.',
          topicId: 1,
          origin: 'annotated',
          vietnameseMeaning: 'nghĩa mới không được ghi đè',
          userNote: 'ghi chú bài 2',
          contextSentence: 'Keep a record.',
        },
        // Different POS (record, v.) -> create new row + SM-2
        {
          word: 'record',
          partOfSpeech: 'v.',
          topicId: 1,
          origin: 'suggested',
          vietnameseMeaning: 'ghi âm, ghi lại',
          userNote: null,
          contextSentence: 'Record the interview.',
        },
      ],
    });

    expect(res.mergedCount).toBe(1);
    expect(res.createdCount).toBe(1);
    expect(updatedVocabs).toEqual([
      {
        id: 301,
        patch: {
          userNote: 'ghi chú cũ | ghi chú bài 2',
          latestContextSentence: 'Keep a record.',
        },
      },
    ]);
    // SM-2 only initialized for newly created record (v.), NOT reset for merged record (n.)
    expect(savedSm2).toHaveLength(1);
    expect(savedSm2[0].userReadingVocabId).toBe(302);
    expect(savedSm2[0].repetitions).toBe(0);
    expect(savedSm2[0].leitnerBox).toBe(1);
    expect(upsertedAppearances).toHaveLength(2);
  });
});
