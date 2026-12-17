import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule, configureNestApp } from '../../src/app.module';

describe('Normal Vocabulary Search Upgrade E2E (T012 — FR-013 & SC-005)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('Searches by Vietnamese unaccented meaning (e.g. "moi truong") in under 300ms', async () => {
    const start = Date.now();
    const res = await request(app.getHttpServer())
      .get('/api/v1/vocabularies/search')
      .query({ q: 'moi truong', limit: 20 })
      .expect(200);
    const elapsedMs = Date.now() - start;

    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(
      res.body.data.some((v: { word: string }) => v.word.toLowerCase() === 'environment'),
    ).toBe(true);
    expect(elapsedMs).toBeLessThan(300);
  });

  it('Supports multi-criteria filtering (level, partOfSpeech, topicId) and pagination when page is passed', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vocabularies/search')
      .query({ level: 'B1', partOfSpeech: 'n', page: 1, limit: 10 })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.page).toBe(1);
    expect(res.body.data.limit).toBe(10);
    expect(Array.isArray(res.body.data.items)).toBe(true);
    expect(res.body.data.items.length).toBeGreaterThan(0);
    for (const item of res.body.data.items) {
      expect(item.cefrLevel).toBe('B1');
      expect(item.partOfSpeech.toLowerCase().replace(/\./g, '')).toBe('n');
    }
  });

  it('Suggests close English spelling via pg_trgm for mild typos like "enviroment"', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vocabularies/search')
      .query({ q: 'enviroment', limit: 10 })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(
      res.body.data.some((v: { word: string }) => v.word.toLowerCase() === 'environment'),
    ).toBe(true);
  });

  it('Returns 0 results for Vietnamese phonetic spelling ("vi zít") without calling AI', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/vocabularies/search')
      .query({ q: 'vi zít', limit: 20 })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual([]);
  });
});
