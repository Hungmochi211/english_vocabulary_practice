import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePosClozePracticeTables1700000000005 implements MigrationInterface {
  name = 'CreatePosClozePracticeTables1700000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
          CREATE TYPE pos_core_enum AS ENUM ('n.', 'v.', 'adj.', 'adv.');
          CREATE TYPE word_form_source_enum AS ENUM ('oxford_3000', 'extension');
          CREATE TYPE pos_question_source_enum AS ENUM ('curated_254', 'ai_generated', 'admin_authored');
      EXCEPTION
          WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS word_families (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          root_word VARCHAR(100) NOT NULL UNIQUE,
          core_meaning_vi VARCHAR(255) NOT NULL,
          topic_id INT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
          cefr_level cefr_level_enum NOT NULL,
          has_homograph_forms BOOLEAN NOT NULL DEFAULT FALSE,
          source_order INT NULL UNIQUE CHECK (source_order IS NULL OR source_order >= 1),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT chk_word_families_root_clean CHECK (
              root_word = LOWER(BTRIM(root_word))
              AND POSITION(CHR(160) IN root_word) = 0
              AND root_word !~ '[0-9()]'
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_word_families_topic_level
      ON word_families (topic_id, cefr_level);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS word_family_forms (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          word_family_id INT NOT NULL REFERENCES word_families(id) ON DELETE CASCADE,
          part_of_speech pos_core_enum NOT NULL,
          word VARCHAR(100) NOT NULL,
          vietnamese_meaning VARCHAR(255) NOT NULL,
          source_type word_form_source_enum NOT NULL,
          source_tag VARCHAR(20) NOT NULL,
          vocabulary_id INT NULL REFERENCES vocabularies(id) ON DELETE SET NULL,
          morphological_suffix VARCHAR(30) NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_family_pos UNIQUE (word_family_id, part_of_speech),
          CONSTRAINT uq_family_form_id_family_pos UNIQUE (id, word_family_id, part_of_speech),
          CONSTRAINT chk_family_form_word_clean CHECK (
              word = LOWER(BTRIM(word))
              AND POSITION(CHR(160) IN word) = 0
              AND word !~ '[0-9()]'
          ),
          CONSTRAINT chk_family_form_ext_no_vocab CHECK (
              source_type <> 'extension' OR vocabulary_id IS NULL
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_word_family_forms_vocab
      ON word_family_forms (vocabulary_id) WHERE vocabulary_id IS NOT NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_word_family_forms_word_lower
      ON word_family_forms (LOWER(word));
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pos_cloze_questions (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          question_code VARCHAR(30) NOT NULL UNIQUE,
          word_family_id INT NOT NULL REFERENCES word_families(id) ON DELETE CASCADE,
          target_form_id INT NOT NULL,
          target_pos pos_core_enum NOT NULL,
          topic_id INT NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
          cefr_level cefr_level_enum NOT NULL,
          sentence_template TEXT NOT NULL,
          completed_sentence TEXT NOT NULL,
          translation_vi TEXT NOT NULL,
          explanation_vi TEXT NOT NULL,
          grammar_clue_tag VARCHAR(50) NULL,
          requires_pos_label BOOLEAN NOT NULL DEFAULT FALSE,
          capitalize_options BOOLEAN NOT NULL DEFAULT FALSE,
          source_type pos_question_source_enum NOT NULL DEFAULT 'curated_254',
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT fk_pos_question_target_form
              FOREIGN KEY (target_form_id, word_family_id, target_pos)
              REFERENCES word_family_forms (id, word_family_id, part_of_speech) ON DELETE RESTRICT,
          CONSTRAINT chk_pos_sentence_has_blank CHECK (POSITION('_____' IN sentence_template) > 0)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_questions_filter
      ON pos_cloze_questions (topic_id, cefr_level, target_pos) WHERE is_active = TRUE;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_questions_family
      ON pos_cloze_questions (word_family_id);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_questions_clue_tag
      ON pos_cloze_questions (grammar_clue_tag) WHERE grammar_clue_tag IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pos_quiz_attempts (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          topic_id INT NULL REFERENCES topics(id) ON DELETE SET NULL,
          cefr_level cefr_level_enum NULL,
          target_pos pos_core_enum NULL,
          mode VARCHAR(30) NOT NULL DEFAULT 'standard'
              CHECK (mode IN ('standard', 'weakness_drill', 'homograph_focus')),
          status quiz_attempt_status_enum NOT NULL DEFAULT 'in_progress',
          questions_snapshot JSONB NOT NULL,
          total_questions INT NOT NULL CHECK (total_questions > 0),
          correct_count INT NOT NULL DEFAULT 0 CHECK (correct_count >= 0 AND correct_count <= total_questions),
          score_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 CHECK (score_percentage BETWEEN 0.00 AND 100.00),
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          submitted_at TIMESTAMPTZ NULL,
          CONSTRAINT uq_pos_attempts_id_user UNIQUE (id, user_id),
          CONSTRAINT chk_pos_attempt_status_time CHECK (
              (status = 'in_progress' AND submitted_at IS NULL)
              OR (status = 'submitted' AND submitted_at IS NOT NULL AND submitted_at >= started_at)
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_attempts_user_started
      ON pos_quiz_attempts (user_id, started_at DESC);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pos_quiz_attempt_answers (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          attempt_id INT NOT NULL,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          question_id INT NOT NULL REFERENCES pos_cloze_questions(id) ON DELETE RESTRICT,
          word_family_id INT NOT NULL REFERENCES word_families(id) ON DELETE RESTRICT,
          expected_form_id INT NOT NULL REFERENCES word_family_forms(id) ON DELETE RESTRICT,
          selected_form_id INT NULL REFERENCES word_family_forms(id) ON DELETE RESTRICT,
          expected_pos pos_core_enum NOT NULL,
          selected_pos pos_core_enum NULL,
          is_correct BOOLEAN NOT NULL,
          hint_used BOOLEAN NOT NULL DEFAULT FALSE,
          response_time_ms INT NOT NULL CHECK (response_time_ms BETWEEN 0 AND 300000),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT fk_pos_answer_attempt_owner
              FOREIGN KEY (attempt_id, user_id)
              REFERENCES pos_quiz_attempts (id, user_id) ON DELETE CASCADE,
          CONSTRAINT uq_pos_attempt_question UNIQUE (attempt_id, question_id),
          CONSTRAINT chk_pos_answer_consistency CHECK (
              (is_correct = TRUE AND selected_form_id = expected_form_id AND selected_pos = expected_pos)
              OR (is_correct = FALSE AND (selected_form_id IS NULL OR selected_form_id <> expected_form_id))
          )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_answers_user_confusion
      ON pos_quiz_attempt_answers (user_id, is_correct, expected_pos, selected_pos);
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_answers_user_created
      ON pos_quiz_attempt_answers (user_id, created_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_answers_user_created;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_answers_user_confusion;`);
    await queryRunner.query(`DROP TABLE IF EXISTS pos_quiz_attempt_answers;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_attempts_user_started;`);
    await queryRunner.query(`DROP TABLE IF EXISTS pos_quiz_attempts;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_questions_clue_tag;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_questions_family;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_questions_filter;`);
    await queryRunner.query(`DROP TABLE IF EXISTS pos_cloze_questions;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_word_family_forms_word_lower;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_word_family_forms_vocab;`);
    await queryRunner.query(`DROP TABLE IF EXISTS word_family_forms;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_word_families_topic_level;`);
    await queryRunner.query(`DROP TABLE IF EXISTS word_families;`);
    await queryRunner.query(`DROP TYPE IF EXISTS pos_question_source_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS word_form_source_enum;`);
    await queryRunner.query(`DROP TYPE IF EXISTS pos_core_enum;`);
  }
}
