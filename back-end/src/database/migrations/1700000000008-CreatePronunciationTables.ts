import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePronunciationTables1700000000008 implements MigrationInterface {
  name = 'CreatePronunciationTables1700000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pronunciation_progress (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          sound_id VARCHAR(32) NOT NULL,
          mastery_pct INT NOT NULL DEFAULT 0 CHECK (mastery_pct >= 0 AND mastery_pct <= 100),
          correct_count INT NOT NULL DEFAULT 0,
          wrong_count INT NOT NULL DEFAULT 0,
          last_practiced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (user_id, sound_id)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pronunciation_progress_user
      ON pronunciation_progress (user_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS pronunciation_attempts (
          id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          mode VARCHAR(32) NOT NULL DEFAULT 'mixed_drill',
          correct_count INT NOT NULL DEFAULT 0,
          total_questions INT NOT NULL DEFAULT 0,
          xp_earned INT NOT NULL DEFAULT 0,
          sound_outcomes_json JSONB NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_pronunciation_attempts_user_created
      ON pronunciation_attempts (user_id, created_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS pronunciation_attempts;`);
    await queryRunner.query(`DROP TABLE IF EXISTS pronunciation_progress;`);
  }
}
