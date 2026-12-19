import * as fs from 'fs';
import * as path from 'path';
import { AppDataSource } from '../../config/database.config';
import { seedVocabulariesAndLessons } from './vocabulary.seeder';
import { seedPosClozeBank } from './pos-cloze.seeder';

async function main() {
  const start = Date.now();
  const excelPath = path.resolve(__dirname, '../../../../tools/oxford_3000_vocabulary.xlsx');
  const posJsonPath = path.resolve(__dirname, '../../../../tools/pos_cloze_254.json');

  await AppDataSource.initialize();
  try {
    const result = await seedVocabulariesAndLessons(AppDataSource, excelPath);
    const elapsedMs = Date.now() - start;
    console.log(
      `[SEED_SUCCESS] Loaded ${result.totalVocabularies} vocabularies and ${result.totalLessons} lessons in ${elapsedMs}ms (${(elapsedMs / 1000).toFixed(2)}s).`,
    );

    if (fs.existsSync(posJsonPath)) {
      const posResult = await seedPosClozeBank(AppDataSource, posJsonPath);
      console.log(
        `[POS_SEED_SUCCESS] Loaded ${posResult.totalFamilies} word families, ${posResult.totalForms} forms (${posResult.linkedOxfordForms} OX linked), ${posResult.totalQuestions} questions.`,
      );
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
