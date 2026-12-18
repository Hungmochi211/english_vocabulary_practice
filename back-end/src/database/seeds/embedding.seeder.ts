import 'reflect-metadata';
import { AppDataSource } from '../../config/database.config';
import { getAiConfig } from '../../config/ai.config';
import { AiProviderPort } from '../../modules/ai-chat/providers/ai-provider.interface';
import { GeminiProvider } from '../../modules/ai-chat/providers/gemini.provider';
import { OpenRouterProvider } from '../../modules/ai-chat/providers/openrouter.provider';

interface VocabSeedRow {
  id: number;
  word: string;
  cefrLevel: string;
  partOfSpeech: string;
  vietnameseMeaning: string;
  exampleEn: string;
  exampleVi: string;
  topicName: string | null;
}

function buildEmbeddingContentText(row: VocabSeedRow): string {
  return [
    `Word: ${row.word}`,
    `POS: ${row.partOfSpeech}`,
    `CEFR: ${row.cefrLevel}`,
    row.topicName ? `Topic: ${row.topicName}` : '',
    `Meaning (VI): ${row.vietnameseMeaning}`,
    `Example (EN): ${row.exampleEn}`,
    `Example (VI): ${row.exampleVi}`,
  ]
    .filter(Boolean)
    .join(' | ');
}

async function runEmbeddingSeeder(): Promise<void> {
  const config = getAiConfig();
  const useGemini = config.provider === 'gemini';
  if (useGemini) {
    if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key') {
      console.error('Missing valid GEMINI_API_KEY in back-end/.env. Aborting embedding seed.');
      process.exit(1);
    }
  } else if (!config.openRouterApiKey || config.openRouterApiKey === 'your_openrouter_api_key') {
    console.error('Missing valid OPENROUTER_API_KEY in back-end/.env. Aborting embedding seed.');
    process.exit(1);
  }

  const embeddingModel = useGemini ? config.geminiEmbeddingModel : config.openRouterEmbeddingModel;
  await AppDataSource.initialize();
  const provider: AiProviderPort = useGemini ? new GeminiProvider() : new OpenRouterProvider();

  try {
    const missingRows: VocabSeedRow[] = await AppDataSource.query(`
      SELECT
        v.id,
        v.word,
        v.cefr_level AS "cefrLevel",
        v.part_of_speech AS "partOfSpeech",
        v.vietnamese_meaning AS "vietnameseMeaning",
        v.example_en AS "exampleEn",
        v.example_vi AS "exampleVi",
        t.name AS "topicName"
      FROM vocabularies v
      LEFT JOIN topics t ON t.id = v.topic_id
      LEFT JOIN vocabulary_embeddings ve ON ve.vocabulary_id = v.id
      WHERE ve.id IS NULL
      ORDER BY v.id ASC;
    `);

    if (missingRows.length === 0) {
      console.log('All vocabularies already have pgvector embeddings (idempotent skip).');
      return;
    }

    console.log(
      `Seeding ${missingRows.length} vocabulary embeddings using ${embeddingModel} (${config.provider})...`,
    );

    let inserted = 0;
    for (const row of missingRows) {
      const contentText = buildEmbeddingContentText(row);
      const vector = await provider.embedText(contentText);
      const vectorLiteral = `[${vector.join(',')}]`;

      await AppDataSource.query(
        `
        INSERT INTO vocabulary_embeddings (vocabulary_id, content_text, embedding, model_name, updated_at)
        VALUES ($1, $2, $3::vector, $4, NOW())
        ON CONFLICT (vocabulary_id) DO UPDATE
          SET content_text = EXCLUDED.content_text,
              embedding = EXCLUDED.embedding,
              model_name = EXCLUDED.model_name,
              updated_at = NOW();
        `,
        [row.id, contentText, vectorLiteral, embeddingModel],
      );

      inserted += 1;
      if (inserted % 50 === 0 || inserted === missingRows.length) {
        console.log(`Embedded ${inserted}/${missingRows.length} vocabularies.`);
      }
    }
  } finally {
    await AppDataSource.destroy();
  }
}

runEmbeddingSeeder().catch((err) => {
  console.error('Embedding seeder failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
