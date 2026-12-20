import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateExtendedDictionaryTables1700000000006 implements MigrationInterface {
  name = 'CreateExtendedDictionaryTables1700000000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE extended_vocab_status_enum AS ENUM ('pending_review', 'verified', 'rejected');
          CREATE TYPE extended_vocab_context_enum AS ENUM ('pos_cloze', 'ai_chat', 'ai_explanation', 'review_example', 'dictionary');
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS extended_vocabularies (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          word VARCHAR(100) NOT NULL,
          cefr_level cefr_level_enum NOT NULL,
          estimated_cefr VARCHAR(4) NOT NULL DEFAULT 'B2'
              CHECK (estimated_cefr IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
          part_of_speech VARCHAR(30) NOT NULL,
          sense_number SMALLINT NOT NULL DEFAULT 1 CHECK (sense_number >= 1),
          phonetic VARCHAR(100) NOT NULL,
          vietnamese_meaning VARCHAR(255) NOT NULL,
          example_en TEXT NOT NULL,
          example_vi TEXT NOT NULL,
          topic_id INT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
          audio_url VARCHAR(500) NULL,
          source_context_type extended_vocab_context_enum NOT NULL DEFAULT 'pos_cloze',
          source_context_sample TEXT NULL,
          contextual_note_vi VARCHAR(400) NULL,
          status extended_vocab_status_enum NOT NULL DEFAULT 'pending_review',
          confidence_score NUMERIC(3,2) NULL
              CHECK (confidence_score IS NULL OR (confidence_score BETWEEN 0 AND 1)),
          lookup_count INT NOT NULL DEFAULT 1 CHECK (lookup_count >= 1),
          ai_model VARCHAR(80) NULL,
          created_by_user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
          verified_by_user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
          verified_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_ext_vocab_word_pos_sense UNIQUE (word, part_of_speech, sense_number),
          CONSTRAINT chk_ext_vocab_word_clean CHECK (
              word = LOWER(BTRIM(word))
              AND POSITION(CHR(160) IN word) = 0
              AND word !~ '[0-9()]'
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_word_lower
      ON extended_vocabularies (LOWER(word) text_pattern_ops);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_word_trgm
      ON extended_vocabularies USING gin (LOWER(word) gin_trgm_ops);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_vi_unaccent_trgm
      ON extended_vocabularies USING gin (immutable_unaccent(LOWER(vietnamese_meaning)) gin_trgm_ops);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_status_topic
      ON extended_vocabularies (status, topic_id, cefr_level);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS word_lookup_aliases (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          surface_form VARCHAR(100) NOT NULL UNIQUE,
          lemma_word VARCHAR(100) NOT NULL,
          vocabulary_id INT NULL REFERENCES vocabularies(id) ON DELETE CASCADE,
          extended_vocabulary_id INT NULL REFERENCES extended_vocabularies(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT chk_alias_exactly_one_target CHECK (
              (vocabulary_id IS NOT NULL AND extended_vocabulary_id IS NULL)
              OR (vocabulary_id IS NULL AND extended_vocabulary_id IS NOT NULL)
          ),
          CONSTRAINT chk_alias_surface_clean CHECK (
              surface_form = LOWER(BTRIM(surface_form))
              AND POSITION(CHR(160) IN surface_form) = 0
              AND surface_form !~ '[0-9()]'
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_word_lookup_aliases_vocab
      ON word_lookup_aliases (vocabulary_id) WHERE vocabulary_id IS NOT NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_word_lookup_aliases_ext_vocab
      ON word_lookup_aliases (extended_vocabulary_id) WHERE extended_vocabulary_id IS NOT NULL;
    `);

    // Allow saving AI-extended dictionary entries in user_saved_words
    await queryRunner.query(`
      ALTER TABLE user_saved_words
      ALTER COLUMN vocabulary_id DROP NOT NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE user_saved_words
      ADD COLUMN IF NOT EXISTS extended_vocabulary_id INT NULL
      REFERENCES extended_vocabularies(id) ON DELETE CASCADE;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
          ALTER TABLE user_saved_words
          ADD CONSTRAINT chk_saved_word_exactly_one_target CHECK (
              (vocabulary_id IS NOT NULL AND extended_vocabulary_id IS NULL)
              OR (vocabulary_id IS NULL AND extended_vocabulary_id IS NOT NULL)
          );
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_user_saved_ext_word
      ON user_saved_words (user_id, extended_vocabulary_id)
      WHERE extended_vocabulary_id IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS uq_user_saved_ext_word;`);
    await queryRunner.query(`ALTER TABLE user_saved_words DROP CONSTRAINT IF EXISTS chk_saved_word_exactly_one_target;`);
    await queryRunner.query(`DELETE FROM user_saved_words WHERE vocabulary_id IS NULL;`);
    await queryRunner.query(`ALTER TABLE user_saved_words DROP COLUMN IF EXISTS extended_vocabulary_id;`);
    await queryRunner.query(`ALTER TABLE user_saved_words ALTER COLUMN vocabulary_id SET NOT NULL;`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_word_lookup_aliases_ext_vocab;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_word_lookup_aliases_vocab;`);
    await queryRunner.query(`DROP TABLE IF EXISTS word_lookup_aliases;`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_status_topic;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_vi_unaccent_trgm;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_word_trgm;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_word_lower;`);
    await queryRunner.query(`DROP TABLE IF EXISTS extended_vocabularies;`);

    await queryRunner.query(`DROP TYPE IF EXISTS extended_vocab_context_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS extended_vocab_status_enum;`);
  }
}

