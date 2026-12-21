import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AppModule, configureNestApp } from '../../src/app.module';

describe('Reading Import Commit E2E (T026 — US2)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let token: string;
  let defaultTopicId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    const topics = await dataSource.query('SELECT id FROM topics ORDER BY id ASC LIMIT 1');
    defaultTopicId = Number(topics[0]?.id ?? 1);

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `commit_e2e_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Commit Tester',
      })
      .expect(201);
    token = reg.body.data.accessToken;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('rejects empty items array with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sourceTitle: 'Empty Test',
        sourceType: 'txt',
        items: [],
      })
      .expect(400);
  });

  it('commits items, merges duplicates across sets, replays identical clientRequestId, and returns 409 on payload mismatch', async () => {
    const clientRequestId = randomUUID();
    const payload = {
      clientRequestId,
      sourceTitle: 'IELTS Passage 1',
      sourceType: 'docx',
      items: [
        {
          word: 'mitigate',
          partOfSpeech: 'v.',
          topicId: defaultTopicId,
          origin: 'annotated',
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
          vietnameseMeaning: 'làm giảm nhẹ',
          userNote: 'note bài 1',
          contextSentence: 'Mitigate climate risk.',
        },
      ],
    };

    const first = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(201);

    expect(first.body.success).toBe(true);
    expect(first.body.data.createdCount).toBe(1);
    expect(first.body.data.mergedCount).toBe(0);
    expect(first.body.data.lessonChunks).toHaveLength(1);

    // Replay same clientRequestId & payload -> returns same importSetId
    const replay = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${token}`)
      .send(payload)
      .expect(201);
    expect(replay.body.data.importSetId).toBe(first.body.data.importSetId);

    // Same clientRequestId with different payload -> 409 Conflict
    await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...payload, sourceTitle: 'Changed Title' })
      .expect(409);

    // Second reading set with same word+pos -> mergedCount = 1
    const second = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sourceTitle: 'IELTS Passage 2',
        sourceType: 'pdf',
        items: [
          {
            word: 'mitigate',
            partOfSpeech: 'v.',
            topicId: defaultTopicId,
            origin: 'annotated',
            phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
            vietnameseMeaning: 'nghĩa khác không ghi đè',
            userNote: 'note bài 2',
            contextSentence: 'Policies mitigate harm.',
          },
        ],
      })
      .expect(201);

    expect(second.body.data.createdCount).toBe(0);
    expect(second.body.data.mergedCount).toBe(1);
  });
});
