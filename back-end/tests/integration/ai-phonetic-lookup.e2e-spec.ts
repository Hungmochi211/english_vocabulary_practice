import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import Redis from 'ioredis';
import { AppModule, configureNestApp } from '../../src/app.module';
import { REDIS_CLIENT } from '../../src/config/redis.config';
import { AI_PROVIDER_PORT } from '../../src/modules/ai-chat/providers/ai-provider.interface';
import { MockAiProvider } from '../helpers/mock-ai.provider';

describe('AI Vietnamese Phonetic Lookup E2E (T015 — US1B-AS1..5)', () => {
  let app: INestApplication;
  let redis: Redis;
  let mockAi: MockAiProvider;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    mockAi = new MockAiProvider();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AI_PROVIDER_PORT)
      .useValue(mockAi)
      .compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();

    redis = app.get(REDIS_CLIENT);
    await redis.flushdb();

    const regA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `phonetic_a_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Learner Phonetic A',
      })
      .expect(201);
    tokenA = regA.body.data.accessToken;

    const regB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `phonetic_b_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Learner Phonetic B',
      })
      .expect(201);
    tokenB = regB.body.data.accessToken;
  });

  beforeEach(async () => {
    mockAi.reset();
    await redis.flushdb();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('Rejects unauthenticated request with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .send({ query: 'vi zít' })
      .expect(401);
  });

  it('US1B-AS1: "vi zít" returns visit at rank #1 grounded in Oxford 3000 with multi-POS entries', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: 'vi zít' })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.matchStrategy).toBe('ai_phonetic');
    expect(res.body.data.cached).toBe(false);
    expect(res.body.data.quota.dailyUsed).toBe(1);
    expect(res.body.data.quota.dailyLimit).toBe(30);
    expect(res.body.data.quota.minuteLimit).toBe(5);
    expect(res.body.data.results.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.results.length).toBeLessThanOrEqual(5);

    const top = res.body.data.results[0];
    expect(top.rank).toBe(1);
    expect(top.word.toLowerCase()).toBe('visit');
    expect(top.inOxford3000).toBe(true);
    expect(top.entries.length).toBeGreaterThanOrEqual(2);
    const posList = top.entries.map((e: { partOfSpeech: string }) => e.partOfSpeech);
    expect(posList.some((p: string) => p.startsWith('v'))).toBe(true);
    expect(posList.some((p: string) => p.startsWith('n'))).toBe(true);
  });

  it('US1B-AS3: Ambiguous Vietnamese phonetic "đì sai" returns deterministically ranked list (decide/design/desire)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: 'đì sai' })
      .expect(200);

    const words = res.body.data.results.map((r: { word: string }) => r.word.toLowerCase());
    expect(words).toContain('decide');
    expect(words).toContain('design');
    expect(words).toContain('desire');
    // high similarity (decide/design) must precede medium similarity (desire)
    expect(words.indexOf('decide')).toBeLessThan(words.indexOf('desire'));
    expect(words.indexOf('design')).toBeLessThan(words.indexOf('desire'));
  });

  it('US1B-AS4: Garbage input "12345@@@" returns empty list [] without calling AI', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: '12345@@@' })
      .expect(200);

    expect(res.body.data.results).toEqual([]);
    expect(mockAi.phoneticCalls).toBe(0);
  });

  it('US1B-AS5 & SC-005: Redis cache hit across learners completes in < 300ms and does NOT consume daily quota', async () => {
    // Learner A populates cache (1 AI call)
    await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: 'vi zít' })
      .expect(200);
    expect(mockAi.phoneticCalls).toBe(1);

    // Learner B queries with extra spaces & uppercase -> cache HIT
    const start = Date.now();
    const resB = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ query: '  VI   ZÍT  ' })
      .expect(200);
    const elapsedMs = Date.now() - start;

    expect(resB.body.data.cached).toBe(true);
    expect(resB.body.data.quota.dailyUsed).toBe(0);
    expect(resB.body.data.quota.dailyRemaining).toBe(30);
    expect(resB.body.data.results[0].word.toLowerCase()).toBe('visit');
    expect(mockAi.phoneticCalls).toBe(1);
    expect(elapsedMs).toBeLessThan(300);
  });

  it('FR-006: Enforces 5 requests/minute anti-spam limit (6th returns 429)', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/ai-chat/phonetic-lookup')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ query: 'vi zít' })
        .expect(200);
    }

    const res6 = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: 'vi zít' })
      .expect(429);

    expect(res6.body.success).toBe(false);
    expect(res6.body.error.code).toBe('AI_RATE_LIMIT_EXCEEDED');
  });

  it('FR-008: Returns friendly 503 fallback when Gemini provider fails without leaking secrets', async () => {
    mockAi.failNextWithUnavailable = true;

    const res = await request(app.getHttpServer())
      .post('/api/v1/ai-chat/phonetic-lookup')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ query: 'in vai rờ mần' })
      .expect(503);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('AI_SERVICE_UNAVAILABLE');
    expect(JSON.stringify(res.body)).not.toContain('GEMINI_API_KEY');
  });
});
