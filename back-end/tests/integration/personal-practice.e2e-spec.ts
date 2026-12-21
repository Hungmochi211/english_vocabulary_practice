import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule, configureNestApp } from '../../src/app.module';

describe('Personal Practice E2E (T034 — US3)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let tokenOwner: string;
  let tokenOther: string;
  let topicId: number;
  let importSetId: number;
  let vocabId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    const topics = await dataSource.query('SELECT id FROM topics ORDER BY id ASC LIMIT 1');
    topicId = Number(topics[0]?.id ?? 1);

    const regOwner = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `practice_owner_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Practice Owner',
      })
      .expect(201);
    tokenOwner = regOwner.body.data.accessToken;

    const regOther = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `practice_other_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Practice Other',
      })
      .expect(201);
    tokenOther = regOther.body.data.accessToken;

    const committed = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({
        sourceTitle: 'Practice Source Set',
        sourceType: 'txt',
        items: [
          {
            word: 'mitigate',
            partOfSpeech: 'v.',
            topicId,
            origin: 'annotated',
            phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
            vietnameseMeaning: 'làm giảm nhẹ',
            userNote: 'ghi chú riêng',
            contextSentence: 'Mitigate climate risks.',
          },
        ],
      })
      .expect(201);

    importSetId = committed.body.data.importSetId;
    vocabId = committed.body.data.lessonChunks[0].vocabIds[0];
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('denies another user access to practice-plan with 404', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/reading-import/sets/${importSetId}/practice-plan`)
      .set('Authorization', `Bearer ${tokenOther}`)
      .expect(404);
  });

  it('creates practice session with passingThresholdPercent=80 and persists SM-2 on submit', async () => {
    const plan = await request(app.getHttpServer())
      .get(`/api/v1/reading-import/sets/${importSetId}/practice-plan`)
      .set('Authorization', `Bearer ${tokenOwner}`)
      .expect(200);
    expect(plan.body.data.totalWords).toBe(1);

    const session = await request(app.getHttpServer())
      .post('/api/v1/personal-library/practice/session')
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({ importSetId, chunkIndex: 1 })
      .expect(200);

    expect(session.body.data.passingThresholdPercent).toBe(80);
    expect(session.body.data.flashcards).toHaveLength(1);
    expect(session.body.data.questions).toHaveLength(1);

    const submit = await request(app.getHttpServer())
      .post('/api/v1/personal-library/practice/submit')
      .set('Authorization', `Bearer ${tokenOwner}`)
      .send({
        userReadingVocabId: vocabId,
        exerciseType: 'typing',
        answer: 'mitgiate',
      })
      .expect(200);

    expect(submit.body.data.evaluation).toBe('near_match');
    expect(submit.body.data.countsAsCorrect).toBe(true);
    expect(submit.body.data.sm2.repetitions).toBe(1);
  });
});
