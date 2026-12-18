import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAiChatAndSearchIndexTables1700000000004 implements MigrationInterface {
  name = 'CreateAiChatAndSearchIndexTables1700000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector;`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent;`);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION immutable_unaccent(text)
      RETURNS text
      LANGUAGE sql
      IMMUTABLE PARALLEL SAFE STRICT
      AS $$
        SELECT translate(public.unaccent('public.unaccent', $1), 'đĐ', 'dD');
      $$;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_vocab_word_trgm
      ON vocabularies USING gin (LOWER(word) gin_trgm_ops);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_vocab_vi_meaning_unaccent_trgm
      ON vocabularies USING gin (immutable_unaccent(LOWER(vietnamese_meaning)) gin_trgm_ops);
    `);

    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE chat_type_enum AS ENUM ('ai_assistant', 'admin_support');
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE chat_status_enum AS ENUM ('open', 'closed');
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE chat_sender_enum AS ENUM ('user', 'assistant', 'admin');
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE ai_feedback_type_enum AS ENUM (
            'grammar_check',
            'explanation',
            'example_generation',
            'phonetic_lookup',
            'quick_quiz',
            'study_status',
            'general'
          );
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS vocabulary_embeddings (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          vocabulary_id INT NOT NULL UNIQUE REFERENCES vocabularies(id) ON DELETE CASCADE,
          content_text TEXT NOT NULL,
          embedding vector(768) NOT NULL,
          model_name VARCHAR(80) NOT NULL DEFAULT 'gemini-embedding-001',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_vocab_embeddings_hnsw
      ON vocabulary_embeddings USING hnsw (embedding vector_cosine_ops);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS chat_conversations (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          type chat_type_enum NOT NULL DEFAULT 'ai_assistant',
          status chat_status_enum NOT NULL DEFAULT 'open',
          title VARCHAR(200) NOT NULL DEFAULT 'Hội thoại từ vựng mới',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_conversations_user_updated
      ON chat_conversations (user_id, type, updated_at DESC, id DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          conversation_id INT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
          sender chat_sender_enum NOT NULL,
          sender_user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
          content TEXT NOT NULL,
          related_vocabulary_id INT NULL REFERENCES vocabularies(id) ON DELETE SET NULL,
          feedback_type ai_feedback_type_enum NOT NULL DEFAULT 'general',
          tool_calls JSONB NULL,
          tokens_used INT NULL CHECK (tokens_used >= 0),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created
      ON chat_messages (conversation_id, created_at ASC, id ASC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_chat_messages_conv_created;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_messages;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_chat_conversations_user_updated;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_conversations;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_vocab_embeddings_hnsw;`);
    await queryRunner.query(`DROP TABLE IF EXISTS vocabulary_embeddings;`);
    await queryRunner.query(`DROP TYPE IF EXISTS ai_feedback_type_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS chat_sender_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS chat_status_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS chat_type_enum;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_vocab_vi_meaning_unaccent_trgm;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_vocab_word_trgm;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS immutable_unaccent(text);`);
  }
}
