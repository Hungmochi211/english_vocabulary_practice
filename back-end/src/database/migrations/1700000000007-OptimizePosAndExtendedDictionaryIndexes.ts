import { MigrationInterface, QueryRunner } from 'typeorm';

export class OptimizePosAndExtendedDictionaryIndexes1700000000007
  implements MigrationInterface
{
  name = 'OptimizePosAndExtendedDictionaryIndexes1700000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Tighten pos_cloze_questions blank constraint from ">= 1 blank" to "exact 1 blank"
    await queryRunner.query(`
      ALTER TABLE pos_cloze_questions
      DROP CONSTRAINT IF EXISTS chk_pos_sentence_has_blank;
    `);
    await queryRunner.query(`
      ALTER TABLE pos_cloze_questions
      ADD CONSTRAINT chk_pos_sentence_has_blank
      CHECK (array_length(string_to_array(sentence_template, '_____'), 1) = 2);
    `);

    // 2. Partial index for fast in-progress POS session resume lookups
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_attempts_user_in_progress
      ON pos_quiz_attempts (user_id, started_at DESC)
      WHERE status = 'in_progress';
    `);

    // 3. Composite index for weakGrammarClues & weakness_drill lookups per user/question
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pos_answers_user_q_correct
      ON pos_quiz_attempt_answers (user_id, question_id, is_correct);
    `);

    // 4. B-Tree index on extended_vocabularies(word) for exact equality & = ANY(...) without LOWER()
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_word_eq
      ON extended_vocabularies (word);
    `);

    // 5. Admin moderation queue index (filter by status + order by created_at DESC, id DESC)
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ext_vocab_admin_queue
      ON extended_vocabularies (status, created_at DESC, id DESC);
    `);

    // 6. Enforce VALID_PARTS_OF_SPEECH at PostgreSQL layer on extended_vocabularies
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE extended_vocabularies
        ADD CONSTRAINT chk_ext_vocab_pos_valid CHECK (
          part_of_speech IN (
            'n.', 'v.', 'adj.', 'adv.', 'prep.', 'conj.', 'pron.', 'det.',
            'modal v.', 'number', 'exclam.', 'article', 'article.',
            'indefinite article.', 'infinitive marker'
          )
        );
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 7. Reserve heap page headroom so lookup_count increments run as PostgreSQL HOT updates
    //    without touching the two pg_trgm GIN indexes.
    await queryRunner.query(`
      ALTER TABLE extended_vocabularies SET (fillfactor = 85);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE extended_vocabularies RESET (fillfactor);
    `);
    await queryRunner.query(`
      ALTER TABLE extended_vocabularies
      DROP CONSTRAINT IF EXISTS chk_ext_vocab_pos_valid;
    `);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_admin_queue;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_ext_vocab_word_eq;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_answers_user_q_correct;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_pos_attempts_user_in_progress;`);

    await queryRunner.query(`
      ALTER TABLE pos_cloze_questions
      DROP CONSTRAINT IF EXISTS chk_pos_sentence_has_blank;
    `);
    await queryRunner.query(`
      ALTER TABLE pos_cloze_questions
      ADD CONSTRAINT chk_pos_sentence_has_blank
      CHECK (POSITION('_____' IN sentence_template) > 0);
    `);
  }
}
