import { ServiceUnavailableException } from '@nestjs/common';
import {
  AiChatCompletionInput,
  AiChatCompletionOutput,
  AiContextualWordClassificationInput,
  AiContextualWordClassificationResult,
  AiPhoneticPredictionResult,
  AiProviderPort,
} from '../../src/modules/ai-chat/providers/ai-provider.interface';

export class MockAiProvider implements AiProviderPort {
  public phoneticCalls = 0;
  public chatCalls = 0;
  public classifyCalls = 0;
  public failNextWithUnavailable = false;
  public customPhoneticHandler?: (query: string) => Promise<AiPhoneticPredictionResult>;
  public customChatHandler?: (input: AiChatCompletionInput) => Promise<AiChatCompletionOutput>;
  public customClassifyHandler?: (
    input: AiContextualWordClassificationInput,
  ) => Promise<AiContextualWordClassificationResult>;

  reset(): void {
    this.phoneticCalls = 0;
    this.chatCalls = 0;
    this.classifyCalls = 0;
    this.failNextWithUnavailable = false;
    this.customPhoneticHandler = undefined;
    this.customChatHandler = undefined;
    this.customClassifyHandler = undefined;
  }

  async predictVietnamesePhonetic(normalizedQuery: string): Promise<AiPhoneticPredictionResult> {
    this.phoneticCalls += 1;

    if (this.failNextWithUnavailable) {
      this.failNextWithUnavailable = false;
      throw new ServiceUnavailableException({
        code: 'AI_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ trợ lý AI đang tạm thời quá tải hoặc gián đoạn. Vui lòng thử lại sau ít phút.',
        details: null,
      });
    }

    if (this.customPhoneticHandler) {
      return this.customPhoneticHandler(normalizedQuery);
    }

    if (normalizedQuery === 'vi zít' || normalizedQuery === 'vi dít' || normalizedQuery === 'vi zit') {
      return {
        tokensUsed: 120,
        candidates: [
          {
            word: 'visit',
            phoneticSimilarity: 'high',
            pronunciationHint: "Đọc /ˈvɪzɪt/ — khớp gần nhất với 'vi zít'",
            contextExamples: [
              {
                pos: 'v.',
                en: 'We plan to visit Hanoi next summer.',
                vi: 'Chúng tôi dự định thăm Hà Nội vào mùa hè tới.',
              },
              {
                pos: 'n.',
                en: 'Thank you for your visit today.',
                vi: 'Cảm ơn bạn đã ghé thăm hôm nay.',
              },
            ],
          },
          {
            word: 'rigid',
            phoneticSimilarity: 'low',
            pronunciationHint: "Đọc /ˈrɪdʒɪd/ — gần âm đuôi '-ít'",
            meaningViFallback: 'cứng nhắc',
            phoneticFallback: '/ˈrɪdʒɪd/',
            partOfSpeechFallback: 'adj.',
            contextExamples: [
              {
                pos: 'adj.',
                en: 'The rules are too rigid for beginners.',
                vi: 'Các quy tắc quá cứng nhắc đối với người mới bắt đầu.',
              },
            ],
          },
          {
            word: 'busy',
            phoneticSimilarity: 'medium',
            pronunciationHint: "Đọc /ˈbɪzi/ — gần âm nếu nghe nhầm /v/ thành /b/",
            contextExamples: [
              {
                pos: 'adj.',
                en: 'She is very busy with her thesis.',
                vi: 'Cô ấy rất bận rộn với luận văn của mình.',
              },
            ],
          },
        ],
      };
    }

    if (normalizedQuery === 'đì sai' || normalizedQuery === 'di sai') {
      return {
        tokensUsed: 145,
        candidates: [
          {
            word: 'desire',
            phoneticSimilarity: 'medium',
            pronunciationHint: "Đọc /dɪˈzaɪər/ — gần âm 'đì dai-ơ'",
            contextExamples: [
              {
                pos: 'n.',
                en: 'She has a strong desire to learn English.',
                vi: 'Cô ấy có khao khát mạnh mẽ học tiếng Anh.',
              },
            ],
          },
          {
            word: 'design',
            phoneticSimilarity: 'high',
            pronunciationHint: "Đọc /dɪˈzaɪn/ — rất gần với 'đì sai'",
            contextExamples: [
              {
                pos: 'v.',
                en: 'They design smart web applications.',
                vi: 'Họ thiết kế các ứng dụng web thông minh.',
              },
            ],
          },
          {
            word: 'decide',
            phoneticSimilarity: 'high',
            pronunciationHint: "Đọc /dɪˈsaɪd/ — khớp sát với 'đì sai'",
            contextExamples: [
              {
                pos: 'v.',
                en: 'We need to decide before Friday.',
                vi: 'Chúng ta cần quyết định trước thứ Sáu.',
              },
            ],
          },
        ],
      };
    }

    if (normalizedQuery === 'in vai rờ mần' || normalizedQuery === 'en vai ro man') {
      return {
        tokensUsed: 110,
        candidates: [
          {
            word: 'environment',
            phoneticSimilarity: 'high',
            pronunciationHint: "Đọc /ɪnˈvaɪrənmənt/ — khớp gần nhất với 'in vai rờ mần'",
            contextExamples: [
              {
                pos: 'n.',
                en: 'Everyone should protect the environment.',
                vi: 'Mọi người đều nên bảo vệ môi trường.',
              },
            ],
          },
        ],
      };
    }

    return {
      tokensUsed: 40,
      candidates: [],
    };
  }

  async generateChatTurn(input: AiChatCompletionInput): Promise<AiChatCompletionOutput> {
    this.chatCalls += 1;
    if (this.failNextWithUnavailable) {
      this.failNextWithUnavailable = false;
      throw new ServiceUnavailableException({
        code: 'AI_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ trợ lý AI đang tạm thời quá tải hoặc gián đoạn. Vui lòng thử lại sau ít phút.',
        details: null,
      });
    }
    if (this.customChatHandler) {
      return this.customChatHandler(input);
    }
    return {
      text: 'Mình đã nhận được câu hỏi tiếng Anh của bạn.',
      tokensUsed: 50,
    };
  }

  async embedText(_text: string): Promise<number[]> {
    return Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));
  }

  async classifyContextualWord(
    input: AiContextualWordClassificationInput,
  ): Promise<AiContextualWordClassificationResult> {
    this.classifyCalls += 1;
    if (this.failNextWithUnavailable) {
      this.failNextWithUnavailable = false;
      throw new ServiceUnavailableException({
        code: 'AI_SERVICE_UNAVAILABLE',
        message: 'Dịch vụ trợ lý AI đang tạm thời quá tải hoặc gián đoạn. Vui lòng thử lại sau ít phút.',
        details: null,
      });
    }
    if (this.customClassifyHandler) {
      return this.customClassifyHandler(input);
    }
    const clean = input.word.trim().toLowerCase();
    return {
      shouldPersist: true,
      skipReason: 'none',
      lemma: clean,
      partOfSpeech: 'n.',
      estimatedCefr: 'B2',
      topicCode: input.hintTopicCode ?? 'daily_life',
      phonetic: `/${clean}/`,
      vietnameseMeaning: `nghĩa ngữ cảnh của ${clean}`,
      contextualNoteVi: null,
      exampleEn: `This sentence uses ${clean} clearly.`,
      exampleVi: `Câu này sử dụng từ ${clean} rõ ràng.`,
      confidence: 0.9,
      modelName: 'mock-gemini',
      tokensUsed: 95,
    };
  }
}
