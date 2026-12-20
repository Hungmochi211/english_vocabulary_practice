const FALLBACK_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

export interface AiRuntimeConfig {
  geminiApiKey: string;
  geminiModel: string;
  geminiFallbackModels: string[];
  geminiEmbeddingModel: string;
  dailyQuotaLimit: number;
  minuteRateLimit: number;
  phoneticCacheTtlSeconds: number;
  requestTimeoutMs: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAiConfig(): AiRuntimeConfig {
  const primaryGeminiModel =
    (process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const geminiFallbackModels = Array.from(
    new Set([primaryGeminiModel, ...FALLBACK_GEMINI_MODELS]),
  );

  return {
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: primaryGeminiModel,
    geminiFallbackModels,
    geminiEmbeddingModel: (process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001').trim(),
    dailyQuotaLimit: parsePositiveInt(process.env.AI_DAILY_QUOTA_LIMIT, 30),
    minuteRateLimit: parsePositiveInt(process.env.AI_MINUTE_RATE_LIMIT, 5),
    phoneticCacheTtlSeconds: parsePositiveInt(process.env.AI_PHONETIC_CACHE_TTL_SECONDS, 1814400),
    requestTimeoutMs: parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, 15000),
  };
}
