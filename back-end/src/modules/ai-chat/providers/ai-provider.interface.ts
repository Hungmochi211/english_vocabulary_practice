export const AI_PROVIDER_PORT = Symbol('AI_PROVIDER_PORT');

export const ALLOWED_AI_TOOLS = [
  'lookup_vocabulary',
  'get_user_study_status',
  'generate_quick_quiz',
] as const;

export type AllowedAiToolName = (typeof ALLOWED_AI_TOOLS)[number];

export const MAX_TOOL_CALLS_PER_TURN = 3;

export type PhoneticSimilarityLevel = 'high' | 'medium' | 'low';

export interface AiPhoneticExampleCandidate {
  pos?: string;
  en: string;
  vi: string;
}

export interface AiPhoneticWordCandidate {
  word: string;
  phoneticSimilarity: PhoneticSimilarityLevel;
  pronunciationHint: string;
  meaningViFallback?: string;
  phoneticFallback?: string;
  partOfSpeechFallback?: string;
  contextExamples: AiPhoneticExampleCandidate[];
}

export interface AiPhoneticPredictionResult {
  candidates: AiPhoneticWordCandidate[];
  tokensUsed?: number;
}

export interface AiChatTurnMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: AllowedAiToolName;
  toolResult?: unknown;
}

export interface AiToolCallRequest {
  name: AllowedAiToolName;
  args: Record<string, unknown>;
}

export interface AiChatCompletionInput {
  systemInstruction: string;
  history: AiChatTurnMessage[];
  allowedTools: readonly AllowedAiToolName[];
}

export interface AiChatCompletionOutput {
  text?: string;
  toolCalls?: AiToolCallRequest[];
  tokensUsed?: number;
}

export interface AiProviderPort {
  predictVietnamesePhonetic(normalizedQuery: string): Promise<AiPhoneticPredictionResult>;
  generateChatTurn(input: AiChatCompletionInput): Promise<AiChatCompletionOutput>;
  embedText(text: string): Promise<number[]>;
}
