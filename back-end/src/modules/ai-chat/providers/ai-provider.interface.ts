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

export type ContextualWordSkipReason =
  | 'none'
  | 'proper_noun'
  | 'contraction'
  | 'nonsense'
  | 'symbol'
  | 'offensive';

export interface AiContextualWordClassificationInput {
  word: string;
  contextSentence?: string;
  hasBlank?: boolean;
  allowedPos: readonly string[];
  allowedTopicCodes: readonly string[];
  hintTopicCode?: string | null;
}

export interface AiContextualWordClassificationResult {
  shouldPersist: boolean;
  skipReason: ContextualWordSkipReason;
  lemma: string;
  partOfSpeech: string;
  estimatedCefr: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  topicCode: string;
  phonetic: string;
  vietnameseMeaning: string;
  contextualNoteVi: string | null;
  exampleEn: string;
  exampleVi: string;
  confidence: number;
  modelName?: string;
  tokensUsed?: number;
}

export interface AiProviderPort {
  predictVietnamesePhonetic(normalizedQuery: string): Promise<AiPhoneticPredictionResult>;
  generateChatTurn(input: AiChatCompletionInput): Promise<AiChatCompletionOutput>;
  embedText(text: string): Promise<number[]>;
  classifyContextualWord(
    input: AiContextualWordClassificationInput,
  ): Promise<AiContextualWordClassificationResult>;
}
