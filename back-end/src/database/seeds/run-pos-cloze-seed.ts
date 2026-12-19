import { AppDataSource } from '../../config/database.config';
import { seedPosClozeBank } from './pos-cloze.seeder';

async function main() {
  const start = Date.now();
  await AppDataSource.initialize();
  try {
    const result = await seedPosClozeBank(AppDataSource);
    const elapsedMs = Date.now() - start;
    console.log(
      `[POS_SEED_SUCCESS] Loaded ${result.totalFamilies} word families, ${result.totalForms} forms (${result.linkedOxfordForms} OX linked, ${result.unlinkedOxfordForms} OX unlinked, ${result.extensionForms} +ext), and ${result.totalQuestions} questions in ${elapsedMs}ms.`,
    );
    if (result.warnings.length > 0) {
      console.warn(`[POS_SEED_WARNINGS] (${result.warnings.length} items):`);
      for (const w of result.warnings.slice(0, 15)) {
        console.warn(`  - ${w}`);
      }
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error('POS Cloze seed failed:', err);
  process.exit(1);
});
