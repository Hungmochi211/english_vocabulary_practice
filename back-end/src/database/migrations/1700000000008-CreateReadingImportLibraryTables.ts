import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReadingImportLibraryTables1700000000008 implements MigrationInterface {
  name = 'CreateReadingImportLibraryTables1700000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_reading_import_sets (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          source_title VARCHAR(200) NOT NULL,
          source_type VARCHAR(20) NOT NULL
              CHECK (source_type IN ('image', 'pdf', 'docx', 'txt')),
          original_filename VARCHAR(255) NULL,
          saved_word_count INT NOT NULL DEFAULT 0 CHECK (saved_word_count >= 0),
          client_request_id UUID NULL,
          request_payload_hash VARCHAR(64) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reading_sets_user_created
      ON user_reading_import_sets (user_id, created_at DESC);
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_reading_sets_client_req
      ON user_reading_import_sets (user_id, client_request_id)
      WHERE client_request_id IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_reading_vocabularies (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          word VARCHAR(100) NOT NULL,
          part_of_speech VARCHAR(30) NOT NULL,
          topic_id INT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
          phonetic VARCHAR(100) NOT NULL DEFAULT '',
          vietnamese_meaning VARCHAR(255) NOT NULL,
          user_note TEXT NULL,
          latest_context_sentence TEXT NULL,
          oxford_vocabulary_id INT NULL REFERENCES vocabularies(id) ON DELETE SET NULL,
          audio_url VARCHAR(500) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_user_reading_vocab UNIQUE (user_id, word, part_of_speech),
          CONSTRAINT chk_user_reading_vocab_word_clean CHECK (
              word = LOWER(BTRIM(word))
              AND POSITION(CHR(160) IN word) = 0
              AND word !~ '[0-9()]'
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_user_reading_vocab_user
      ON user_reading_vocabularies (user_id);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_user_reading_vocab_word
      ON user_reading_vocabularies (user_id, word);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_reading_vocab_appearances (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_reading_vocab_id INT NOT NULL REFERENCES user_reading_vocabularies(id) ON DELETE CASCADE,
          import_set_id INT NOT NULL REFERENCES user_reading_import_sets(id) ON DELETE CASCADE,
          origin VARCHAR(20) NOT NULL CHECK (origin IN ('annotated', 'suggested')),
          context_sentence TEXT NULL,
          source_note TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_reading_vocab_appearance UNIQUE (user_reading_vocab_id, import_set_id)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reading_appearances_set
      ON user_reading_vocab_appearances (import_set_id);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reading_appearances_origin
      ON user_reading_vocab_appearances (origin);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_reading_sm2_reviews (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          user_reading_vocab_id INT NOT NULL UNIQUE REFERENCES user_reading_vocabularies(id) ON DELETE CASCADE,
          easiness_factor DECIMAL(4,2) NOT NULL DEFAULT 2.50,
          repetitions INT NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
          interval_days INT NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
          next_review_date DATE NOT NULL DEFAULT CURRENT_DATE,
          leitner_box SMALLINT NOT NULL DEFAULT 1 CHECK (leitner_box BETWEEN 1 AND 5),
          last_quality_rating SMALLINT NULL CHECK (last_quality_rating IS NULL OR (last_quality_rating BETWEEN 0 AND 5)),
          last_reviewed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reading_sm2_user_due
      ON user_reading_sm2_reviews (user_id, next_review_date);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reading_sm2_user_box
      ON user_reading_sm2_reviews (user_id, leitner_box);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reading_sm2_user_box;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reading_sm2_user_due;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_reading_sm2_reviews;`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_reading_appearances_origin;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reading_appearances_set;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_reading_vocab_appearances;`);

    await queryRunner.query(`DROP INDEX IF EXISTS idx_user_reading_vocab_word;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_user_reading_vocab_user;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_reading_vocabularies;`);

    await queryRunner.query(`DROP INDEX IF EXISTS uq_reading_sets_client_req;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_reading_sets_user_created;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_reading_import_sets;`);
  }
}
