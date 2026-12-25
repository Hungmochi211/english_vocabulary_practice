import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowSpreadsheetImportSourceTypes1700000000009 implements MigrationInterface {
  name = 'AllowSpreadsheetImportSourceTypes1700000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE
        constraint_rec RECORD;
      BEGIN
        FOR constraint_rec IN
          SELECT conname
          FROM pg_constraint
          WHERE conrelid = 'user_reading_import_sets'::regclass
            AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%source_type%'
        LOOP
          EXECUTE format('ALTER TABLE user_reading_import_sets DROP CONSTRAINT %I', constraint_rec.conname);
        END LOOP;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE user_reading_import_sets
      ADD CONSTRAINT chk_user_reading_import_sets_source_type
      CHECK (source_type IN ('image', 'pdf', 'docx', 'txt', 'xlsx', 'csv'));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE user_reading_import_sets
      DROP CONSTRAINT IF EXISTS chk_user_reading_import_sets_source_type;
    `);
    await queryRunner.query(`
      ALTER TABLE user_reading_import_sets
      ADD CONSTRAINT chk_user_reading_import_sets_source_type
      CHECK (source_type IN ('image', 'pdf', 'docx', 'txt'));
    `);
  }
}
