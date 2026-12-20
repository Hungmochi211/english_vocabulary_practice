import { ServiceUnavailableException } from '@nestjs/common';
import { ThinkingLevel } from '@google/genai';
import { GeminiProvider } from '../../src/modules/ai-chat/providers/gemini.provider';

class TestableGeminiProvider extends GeminiProvider {
  public generateContentMock = jest.fn();

  protected createClient(): any {
    return {
      models: {
        generateContent: this.generateContentMock,
        embedContent: jest.fn(),
      },
    };
  }
}

describe('GeminiProvider Fast Lite Fallback & ThinkingLevel.LOW Unit Tests', () => {
  const originalEnv = { ...process.env };
  let provider: TestableGeminiProvider;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      GEMINI_API_KEY: 'test-fake-key-never-logged',
      GEMINI_MODEL: 'gemini-3.1-flash-lite',
      AI_REQUEST_TIMEOUT_MS: '6000',
    };
    provider = new TestableGeminiProvider();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('Uses ThinkingLevel.LOW and falls back 3.1-flash-lite -> 3.5-flash-lite on retryable errors', async () => {
    provider.generateContentMock
      .mockRejectedValueOnce(Object.assign(new Error('High demand'), { status: 503 }))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          candidates: [
            {
              word: 'visit',
              phoneticSimilarity: 'high',
              pronunciationHint: 'vi-zit',
              contextExamples: [{ pos: 'v.', en: 'Visit Hue.', vi: 'Thăm Huế.' }],
            },
          ],
        }),
        usageMetadata: { totalTokenCount: 150 },
      });

    const result = await provider.predictVietnamesePhonetic('vi zít');

    expect(provider.generateContentMock).toHaveBeenCalledTimes(2);
    expect(provider.generateContentMock.mock.calls[0][0].model).toBe('gemini-3.1-flash-lite');
    expect(provider.generateContentMock.mock.calls[0][0].config.thinkingConfig).toEqual({
      thinkingLevel: ThinkingLevel.LOW,
    });
    expect(provider.generateContentMock.mock.calls[1][0].model).toBe('gemini-3.5-flash-lite');
    expect(result.candidates[0].word).toBe('visit');
  });

  it('Performs one fast retry on primary Lite model if all fast tiers return transient 503', async () => {
    provider.generateContentMock
      .mockRejectedValueOnce(Object.assign(new Error('503 tier 1'), { status: 503 }))
      .mockRejectedValueOnce(Object.assign(new Error('503 tier 2'), { status: 503 }))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          candidates: [
            {
              word: 'decide',
              phoneticSimilarity: 'high',
              pronunciationHint: 'di-sai',
              contextExamples: [{ pos: 'v.', en: 'Decide now.', vi: 'Quyết định ngay.' }],
            },
          ],
        }),
        usageMetadata: { totalTokenCount: 140 },
      });

    const result = await provider.predictVietnamesePhonetic('đì sai');

    expect(provider.generateContentMock).toHaveBeenCalledTimes(3);
    expect(provider.generateContentMock.mock.calls[2][0].model).toBe('gemini-3.1-flash-lite');
    expect(result.candidates[0].word).toBe('decide');
  });

  it('Does NOT fall back on non-retryable 400 error and throws safe 503', async () => {
    provider.generateContentMock.mockRejectedValueOnce(
      Object.assign(new Error('Invalid schema'), { status: 400 }),
    );

    await expect(provider.predictVietnamesePhonetic('vi zít')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(provider.generateContentMock).toHaveBeenCalledTimes(1);
  });

  it('Throws safe 503 without tools field when allowedTools is empty and fast tiers fail', async () => {
    provider.generateContentMock
      .mockRejectedValueOnce(Object.assign(new Error('429'), { status: 429 }))
      .mockRejectedValueOnce(new Error('AI_PROVIDER_TIMEOUT'));

    await expect(
      provider.generateChatTurn({
        systemInstruction: 'test',
        history: [{ role: 'user', content: 'hi' }],
        allowedTools: [],
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(provider.generateContentMock).toHaveBeenCalledTimes(2);
    expect(provider.generateContentMock.mock.calls[0][0].config.tools).toBeUndefined();
    expect(provider.generateContentMock.mock.calls[0][0].config.thinkingConfig).toEqual({
      thinkingLevel: ThinkingLevel.LOW,
    });
  });

  it('Redacts API keys from error logs when provider throws an error containing secret tokens', async () => {
    const errorSpy = jest.spyOn((provider as any).logger, 'error').mockImplementation(() => undefined);
    provider.generateContentMock.mockRejectedValueOnce(
      Object.assign(
        new Error('Request failed for https://example.test?key=AQ.SecretToken1234567890 with AQ.SecretToken1234567890'),
        { status: 400 },
      ),
    );

    await expect(provider.predictVietnamesePhonetic('vi zít')).rejects.toThrow(
      ServiceUnavailableException,
    );
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const logged = String(errorSpy.mock.calls[0][0]);
    expect(logged).not.toContain('AQ.SecretToken1234567890');
    expect(logged).toContain('[REDACTED');
    errorSpy.mockRestore();
  });
});
