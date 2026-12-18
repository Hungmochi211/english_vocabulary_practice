const FALLBACK_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
] as const;

const FALLBACK_OPENROUTER_MODELS = [
  'google/gemini-2.5-flash-lite',
  'google/gemini-2.0-flash-001',
  'openai/gpt-4o-mini',
] as const;

export type AiProviderKind = 'openrouter' | 'gemini';

export interface AiRuntimeConfig {
  provider: AiProviderKind;
  openRouterApiKey: string;
  openRouterBaseUrl: string;
  openRouterModel: string;
  openRouterFallbackModels: string[];
  openRouterEmbeddingModel: string;
  openRouterSiteUrl: string;
  openRouterAppName: string;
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

function parseCsvList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getAiConfig(): AiRuntimeConfig {
  const rawProvider = (process.env.AI_PROVIDER ?? 'openrouter').trim().toLowerCase();
  const provider: AiProviderKind = rawProvider === 'gemini' ? 'gemini' : 'openrouter';

  const openRouterModel =
    (process.env.OPENROUTER_MODEL ?? 'google/gemini-2.5-flash-lite').trim() ||
    'google/gemini-2.5-flash-lite';
  const envFallbacks = parseCsvList(process.env.OPENROUTER_FALLBACK_MODELS);
  const openRouterFallbackModels = Array.from(
    new Set([
      openRouterModel,
      ...(envFallbacks.length > 0 ? envFallbacks : FALLBACK_OPENROUTER_MODELS),
    ]),
  );

  const primaryGeminiModel =
    (process.env.GEMINI_MODEL ?? 'gemini-3.1-flash-lite').trim() || 'gemini-3.1-flash-lite';
  const geminiFallbackModels = Array.from(
    new Set([primaryGeminiModel, ...FALLBACK_GEMINI_MODELS]),
  );

  return {
    provider,
    openRouterApiKey: (process.env.OPENROUTER_API_KEY ?? '').trim(),
    openRouterBaseUrl: (
      process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1'
    )
      .trim()
      .replace(/\/+$/, ''),
    openRouterModel,
    openRouterFallbackModels,
    openRouterEmbeddingModel:
      (process.env.OPENROUTER_EMBEDDING_MODEL ?? 'openai/text-embedding-3-small').trim() ||
      'openai/text-embedding-3-small',
    openRouterSiteUrl: (process.env.OPENROUTER_SITE_URL ?? 'http://localhost:5173').trim(),
    openRouterAppName: (process.env.OPENROUTER_APP_NAME ?? 'LexiTag').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: primaryGeminiModel,
    geminiFallbackModels,
    geminiEmbeddingModel: (process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001').trim(),
    dailyQuotaLimit: parsePositiveInt(process.env.AI_DAILY_QUOTA_LIMIT, 30),
    minuteRateLimit: parsePositiveInt(process.env.AI_MINUTE_RATE_LIMIT, 5),
    phoneticCacheTtlSeconds: parsePositiveInt(process.env.AI_PHONETIC_CACHE_TTL_SECONDS, 1814400),
    requestTimeoutMs: parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, 10000),
  };
}
