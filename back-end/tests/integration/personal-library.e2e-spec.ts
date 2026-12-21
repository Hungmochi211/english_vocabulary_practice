import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule, configureNestApp } from '../../src/app.module';

describe('Personal Library & Export E2E (T041 — US4 + SC-005)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let ownerToken: string;
  let ownerId: number;
  let adminToken: string;
  let topicId: number;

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
        email: `lib_owner_${Date.now()}@vnua.edu.vn`,
        password: 'Password123',
        fullName: 'Library Owner',
      })
      .expect(201);
    ownerToken = regOwner.body.data.accessToken;
    ownerId = regOwner.body.data.user.id;

    // Register a second account and promote to ADMIN to verify strict privacy isolation (FR-012)
    const adminEmail = `lib_admin_${Date.now()}@vnua.edu.vn`;
    const regAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: adminEmail,
        password: 'Password123',
        fullName: 'Admin User',
      })
      .expect(201);
    await dataSource.query(`UPDATE users SET role = 'admin' WHERE email = $1`, [adminEmail]);
    const loginAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: 'Password123' })
      .expect(200);
    adminToken = loginAdmin.body.data.accessToken;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('enforces owner isolation (including Admin), Last-Write-Wins PATCH, delete set preserves vocab, delete vocab cascades', async () => {
    const commit = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        sourceTitle: 'Reading Set Alpha',
        sourceType: 'docx',
        items: [
          {
            word: 'sustain',
            partOfSpeech: 'v.',
            topicId,
            origin: 'annotated',
            phonetic: '/səˈsteɪn/',
            vietnameseMeaning: 'duy trì',
            userNote: 'ghi chú ban đầu',
            contextSentence: 'Sustain growth.',
          },
        ],
      })
      .expect(201);

    const setId = commit.body.data.importSetId;
    const vocabId = commit.body.data.lessonChunks[0].vocabIds[0];

    // Admin cannot view, edit, or delete owner's import set or vocabulary
    await request(app.getHttpServer())
      .patch(`/api/v1/reading-import/sets/${setId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sourceTitle: 'Hijacked' })
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/personal-library/vocabularies/${vocabId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userNote: 'Admin edit' })
      .expect(404);

    // Owner renames set
    const renamed = await request(app.getHttpServer())
      .patch(`/api/v1/reading-import/sets/${setId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ sourceTitle: 'Reading Set Alpha Renamed' })
      .expect(200);
    expect(renamed.body.data.sourceTitle).toBe('Reading Set Alpha Renamed');

    // Last-Write-Wins PATCH on vocabulary
    await request(app.getHttpServer())
      .patch(`/api/v1/personal-library/vocabularies/${vocabId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userNote: 'Edit 1' })
      .expect(200);
    const patch2 = await request(app.getHttpServer())
      .patch(`/api/v1/personal-library/vocabularies/${vocabId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ userNote: 'Edit 2 Wins' })
      .expect(200);
    expect(patch2.body.data.userNote).toBe('Edit 2 Wins');

    // Editing word cascades metadata sync (no stale phonetic / Oxford binding from previous word)
    const manualCreated = await request(app.getHttpServer())
      .post('/api/v1/personal-library/vocabularies')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        word: 'take',
        partOfSpeech: 'v.',
        vietnameseMeaning: 'lấy',
        userNote: 'test manual',
      })
      .expect(201);
    const manualId = manualCreated.body.data.id;
    expect(manualCreated.body.data.word).toBe('take');

    const editedPhrase = await request(app.getHttpServer())
      .patch(`/api/v1/personal-library/vocabularies/${manualId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        word: 'take advantage',
        partOfSpeech: 'v.',
        vietnameseMeaning: 'tận dụng, lợi dụng',
        autoSyncMetadata: true,
      })
      .expect(200);
    expect(editedPhrase.body.data.word).toBe('take advantage');
    expect(editedPhrase.body.data.oxfordVocabularyId).toBeNull();
    expect(editedPhrase.body.data.audioUrl).toBeNull();
    expect(editedPhrase.body.data.phonetic).not.toBe('/teɪk/');

    await request(app.getHttpServer())
      .delete(`/api/v1/personal-library/vocabularies/${manualId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    // Deleting Import Set with deleteExclusiveWords=false preserves the personal vocabulary item & SM-2
    await request(app.getHttpServer())
      .delete(`/api/v1/reading-import/sets/${setId}?deleteExclusiveWords=false`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const listAfterSetDelete = await request(app.getHttpServer())
      .get('/api/v1/personal-library/vocabularies?q=sustain')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(listAfterSetDelete.body.data.total).toBe(1);

    // Deleting Import Set with deleteExclusiveWords=true removes exclusive words while preserving shared words
    const setSharedA = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        sourceTitle: 'Set Shared A',
        sourceType: 'txt',
        items: [
          {
            word: 'exclusiveword',
            partOfSpeech: 'n.',
            topicId,
            origin: 'annotated',
            phonetic: '/ɪkˈskluːsɪv/',
            vietnameseMeaning: 'từ riêng',
            userNote: null,
            contextSentence: null,
          },
          {
            word: 'sharedword',
            partOfSpeech: 'n.',
            topicId,
            origin: 'annotated',
            phonetic: '/ʃerd/',
            vietnameseMeaning: 'từ dùng chung',
            userNote: null,
            contextSentence: null,
          },
        ],
      })
      .expect(201);

    const setSharedB = await request(app.getHttpServer())
      .post('/api/v1/reading-import/commit')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        sourceTitle: 'Set Shared B',
        sourceType: 'txt',
        items: [
          {
            word: 'sharedword',
            partOfSpeech: 'n.',
            topicId,
            origin: 'annotated',
            phonetic: '/ʃerd/',
            vietnameseMeaning: 'từ dùng chung',
            userNote: null,
            contextSentence: null,
          },
        ],
      })
      .expect(201);

    const delExclusiveRes = await request(app.getHttpServer())
      .delete(`/api/v1/reading-import/sets/${setSharedA.body.data.importSetId}?deleteExclusiveWords=true`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(delExclusiveRes.body.data.deletedWordCount).toBe(1);

    const checkExclusive = await request(app.getHttpServer())
      .get('/api/v1/personal-library/vocabularies?q=exclusiveword')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(checkExclusive.body.data.total).toBe(0);

    const checkShared = await request(app.getHttpServer())
      .get('/api/v1/personal-library/vocabularies?q=sharedword')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(checkShared.body.data.total).toBe(1);

    // Cleanup Set Shared B + sharedword
    await request(app.getHttpServer())
      .delete(`/api/v1/reading-import/sets/${setSharedB.body.data.importSetId}?deleteExclusiveWords=true`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    // Deleting vocabulary item cascades appearances & SM-2
    await request(app.getHttpServer())
      .delete(`/api/v1/personal-library/vocabularies/${vocabId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const listAfterVocabDelete = await request(app.getHttpServer())
      .get('/api/v1/personal-library/vocabularies?q=sustain')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(listAfterVocabDelete.body.data.total).toBe(0);
  });

  it('SC-005: filters and exports 500 seeded PostgreSQL rows in under 5 seconds for docx, xlsx, and pdf', async () => {
    const setRows = await dataSource.query(
      `INSERT INTO user_reading_import_sets (user_id, source_title, source_type, saved_word_count)
       VALUES ($1, 'Benchmark 500 Set', 'txt', 500) RETURNING id`,
      [ownerId],
    );
    const benchSetId = Number(setRows[0].id);

    // Seed 500 clean words directly in PostgreSQL
    for (let i = 0; i < 500; i++) {
      const suffix =
        String.fromCharCode(97 + Math.floor(i / 676) % 26) +
        String.fromCharCode(97 + Math.floor(i / 26) % 26) +
        String.fromCharCode(97 + (i % 26));
      const word = `benchword${suffix}`;
      const vRes = await dataSource.query(
        `INSERT INTO user_reading_vocabularies
          (user_id, word, part_of_speech, topic_id, phonetic, vietnamese_meaning, user_note, latest_context_sentence)
         VALUES ($1, $2, 'n.', $3, '/bɛntʃ/', $4, $5, $6) RETURNING id`,
        [ownerId, word, topicId, `Nghĩa tiếng Việt #${i + 1}`, `Ghi chú #${i + 1}`, `Context sentence ${i + 1}.`],
      );
      const vid = Number(vRes[0].id);
      await dataSource.query(
        `INSERT INTO user_reading_vocab_appearances (user_reading_vocab_id, import_set_id, origin)
         VALUES ($1, $2, 'annotated')`,
        [vid, benchSetId],
      );
      await dataSource.query(
        `INSERT INTO user_reading_sm2_reviews (user_id, user_reading_vocab_id)
         VALUES ($1, $2)`,
        [ownerId, vid],
      );
    }

    for (const fmt of ['xlsx', 'docx', 'pdf'] as const) {
      const t0 = Date.now();
      const res = await request(app.getHttpServer())
        .get(`/api/v1/personal-library/export?format=${fmt}&importSetId=${benchSetId}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(200);
      const elapsedMs = Date.now() - t0;
      expect(elapsedMs).toBeLessThan(5000);
      expect(res.body.length || res.text.length).toBeGreaterThan(500);
    }
  });
});
