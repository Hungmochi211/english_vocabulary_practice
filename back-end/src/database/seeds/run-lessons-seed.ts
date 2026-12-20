import * as path from 'path';
import { AppDataSource } from '../../config/database.config';
import { rebuildLessonsFromCurriculum } from './vocabulary.seeder';

async function main() {
  const start = Date.now();
  const curriculumPath = path.resolve(__dirname, '../../../../tools/lesson_curriculum.json');

  await AppDataSource.initialize();
  try {
    const result = await rebuildLessonsFromCurriculum(AppDataSource, curriculumPath);
    const elapsedMs = Date.now() - start;
    console.log(
      `[LESSONS_SEED_SUCCESS] Rebuilt ${result.totalLessons} micro-theme lessons (${result.totalLessonCards} cards) in ${elapsedMs}ms without touching vocabularies or vocabulary_embeddings.`,
    );
    if (result.warnings.length > 0) {
      console.warn('Warnings:', result.warnings);
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err) => {
  console.error('Lessons seed failed:', err);
  process.exit(1);
});
