import { ServiceUnavailableException } from '@nestjs/common';
import { AiRuntimeConfig } from '../../src/config/ai.config';
import { OpenRouterProvider } from '../../src/modules/ai-chat/providers/openrouter.provider';

class TestableOpenRouterProvider extends OpenRouterProvider {
  public postJsonMock = jest.fn();

  protected async postJson<T>(
    config: AiRuntimeConfig,
    path: string,
    payload: Record<string, unknown>,
  ): Promise<T> {
    return this.postJsonMock(config, path, payload) as Promise<T>;
  }
}

describe('OpenRouterProvider Unit Tests', () => {
  const originalEnv = { ...process.env };
  let provider: TestableOpenRouterProvider;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      AI_PROVIDER: 'openrouter',
      OPENROUTER_API_KEY: 'sk-or-v1-test-key-never-logged',
      OPENROUTER_BASE_URL: 'https://openrouter.ai/api/v1',
      OPENROUTER_MODEL: 'google/gemini-2.5-flash-lite',
      OPENROUTER_FALLBACK_MODELS: 'google/gemini-2.0-flash-001,openai/gpt-4o-mini',
      OPENROUTER_EMBEDDING_MODEL: 'openai/text-embedding-3-small',
      AI_REQUEST_TIMEOUT_MS: '10000',
    };
    provider = new TestableOpenRouterProvider();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('Throws safe 503 when OPENROUTER_API_KEY is missing or placeholder', async () => {
    process.env.OPENROUTER_API_KEY = 'your_openrouter_api_key';

    await expect(provider.predictVietnamesePhonetic('vi zít')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(provider.postJsonMock).not.toHaveBeenCalled();
  });

  it('predictVietnamesePhonetic falls back to secondary OpenRouter model on 429/503', async () => {
    provider.postJsonMock
      .mockRejectedValueOnce(Object.assign(new Error('Rate limited'), { status: 429 }))
      .mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                candidates: [
                  {
                    word: 'visit',
                    phoneticSimilarity: 'high',
                    pronunciationHint: 'vi-zit',
                    contextExamples: [{ pos: 'v.', en: 'Visit Hue.', vi: 'Thăm Huế.' }],
                  },
                ],
              }),
            },
          },
        ],
        usage: { total_tokens: 180 },
      });

    const result = await provider.predictVietnamesePhonetic('vi zít');

    expect(provider.postJsonMock).toHaveBeenCalledTimes(2);
    expect(provider.postJsonMock.mock.calls[0][1]).toBe('/chat/completions');
    expect(provider.postJsonMock.mock.calls[0][2].model).toBe('google/gemini-2.5-flash-lite');
    expect(provider.postJsonMock.mock.calls[1][2].model).toBe('google/gemini-2.0-flash-001');
    expect(result.candidates[0].word).toBe('visit');
    expect(result.tokensUsed).toBe(180);
  });

  it('generateChatTurn sends OpenAI-compatible allowed tools and filters disallowed tool calls', async () => {
    provider.postJsonMock.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: '',
            tool_calls: [
              {
                id: 'call_1',
                type: 'function',
                function: {
                  name: 'lookup_vocabulary',
                  arguments: JSON.stringify({ query: 'close', mode: 'exact' }),
                },
              },
              {
                id: 'call_2',
                type: 'function',
                function: {
                  name: 'delete_database',
                  arguments: '{}',
                },
              },
            ],
          },
        },
      ],
      usage: { total_tokens: 210 },
    });

    const output = await provider.generateChatTurn({
      systemInstruction: 'sys',
      history: [{ role: 'user', content: 'Giải thích từ close' }],
      allowedTools: ['lookup_vocabulary', 'get_user_study_status'],
    });

    const sentPayload = provider.postJsonMock.mock.calls[0][2];
    expect(sentPayload.tools).toHaveLength(2);
    expect(output.toolCalls).toEqual([
      { name: 'lookup_vocabulary', args: { query: 'close', mode: 'exact' } },
    ]);
    expect(output.tokensUsed).toBe(210);
  });

  it('embedText calls /embeddings with 768 dimensions for pgvector compatibility', async () => {
    const fakeVec = Array.from({ length: 768 }, (_, idx) => idx / 1000);
    provider.postJsonMock.mockResolvedValueOnce({
      data: [{ embedding: fakeVec }],
    });

    const vec = await provider.embedText('environment');

    expect(provider.postJsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ openRouterEmbeddingModel: 'openai/text-embedding-3-small' }),
      '/embeddings',
      {
        model: 'openai/text-embedding-3-small',
        input: 'environment',
        dimensions: 768,
      },
    );
    expect(vec).toHaveLength(768);
  });
});
