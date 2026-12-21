import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';
import { AppModule, configureNestApp } from '../../src/app.module';
import { GeminiExtractorService } from '../../src/modules/reading-import/services/gemini-extractor.service';

describe('Reading Import Extract E2E (T017 — US1)', () => {
  let app: INestApplication;
  let token: string;
  const mockGemini = {
    extractFromMultimodal: jest.fn(),
    extractFromText: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GeminiExtractorService)
      .useValue(mockGemini)
      .compile();

    app = moduleFixture.createNestApplication();
    configureNestApp(app);
    await app.init();

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: `extract_e2e_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Extract Tester',
      })
      .expect(201);
    token = reg.body.data.accessToken;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('rejects unauthenticated upload with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/reading-import/extract')
      .attach('file', Buffer.from('Hello world reading passage'), 'sample.txt')
      .expect(401);
  });

  it('rejects invalid file format with 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/reading-import/extract')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('MZ\x90\x00'), 'bad.exe')
      .expect(400);

    expect(res.body.success).toBe(false);
  });

  it('returns 200 structured draft preview for TXT upload', async () => {
    mockGemini.extractFromText.mockResolvedValue({
      suggestedTitle: 'Sample Reading',
      warnings: [],
      annotated: [],
      suggested: [
        {
          word: 'policy',
          partOfSpeech: 'n.',
          topicCode: 'daily_life',
          aiMeaningVi: 'chính sách',
          phonetic: '/ˈpɒl.ə.si/',
          userNote: null,
          contextSentence: 'New policy helps students.',
          confidence: 0.92,
        },
      ],
    });

    const res = await request(app.getHttpServer())
      .post('/api/v1/reading-import/extract')
      .set('Authorization', `Bearer ${token}`)
      .field('targetLevel', 'B1')
      .attach('file', Buffer.from('New policy helps students learn faster.'), 'sample.txt')
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.sourceType).toBe('txt');
    expect(res.body.data.annotatedItems).toEqual([]);
    expect(res.body.data.suggestedItems.length).toBe(1);
    expect(res.body.data.suggestedItems[0].word).toBe('policy');
  });

  it('returns 503 when Gemini extractor times out or fails', async () => {
    mockGemini.extractFromText.mockRejectedValue(
      new ServiceUnavailableException({
        code: 'AI_EXTRACTION_TIMEOUT',
        message: 'Quá thời gian phân tích bài đọc (30 giây).',
      }),
    );

    await request(app.getHttpServer())
      .post('/api/v1/reading-import/extract')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('Reading passage text'), 'sample.txt')
      .expect(503);
  });
});
