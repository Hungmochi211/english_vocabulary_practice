export type ReadingSourceType = 'image' | 'pdf' | 'docx' | 'txt' | 'xlsx' | 'csv';
export type ImportContentKind = 'auto' | 'reading_passage' | 'vocabulary_list';
export type VocabularyOrigin = 'annotated' | 'suggested';
export type TargetCefrLevel =
  | 'A1'
  | 'A2'
  | 'B1'
  | 'B2'
  | 'C1'
  | 'C2'
  | 'TOEIC_500'
  | 'TOEIC_700'
  | 'TOEIC_850'
  | 'IELTS_5_5'
  | 'IELTS_6_5'
  | 'IELTS_7_5';
export type ReviewStatus = 'new' | 'due' | 'learning' | 'mastered';
export type ExportFormat = 'docx' | 'xlsx' | 'pdf';
export type PersonalExerciseType = 'typing' | 'multiple_choice' | 'dictation';
export type PersonalPracticeModeOption = 'mixed' | PersonalExerciseType;

export interface DraftVocabularyItem {
  word: string;
  partOfSpeech: string;
  topicId: number;
  origin: VocabularyOrigin;
  userNote: string | null;
  aiMeaningVi: string;
  phonetic: string;
  contextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  confidence: number;
  lowConfidenceWarning: boolean;
  alreadyInLibrary: boolean;
}

export interface ExtractReadingResponse {
  sourceType: ReadingSourceType;
  detectedImportKind?: 'reading_passage' | 'vocabulary_list';
  originalFilename: string;
  suggestedTitle: string;
  warnings: string[];
  annotatedItems: DraftVocabularyItem[];
  suggestedItems: DraftVocabularyItem[];
}

export interface CommitVocabularyItemInput {
  word: string;
  partOfSpeech: string;
  topicId: number;
  origin: VocabularyOrigin;
  phonetic: string;
  vietnameseMeaning: string;
  userNote: string | null;
  contextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
}

export interface CommitImportRequest {
  clientRequestId?: string;
  sourceTitle: string;
  sourceType: ReadingSourceType;
  originalFilename?: string | null;
  items: CommitVocabularyItemInput[];
}

export interface LessonChunkSummary {
  chunkIndex: number;
  wordCount: number;
  vocabIds: number[];
}

export interface CommitImportResponse {
  importSetId: number;
  sourceTitle: string;
  createdCount: number;
  mergedCount: number;
  lessonChunks: LessonChunkSummary[];
}

export interface ReadingImportSetSummary {
  id: number;
  sourceTitle: string;
  sourceType: ReadingSourceType;
  originalFilename: string | null;
  savedWordCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalVocabularySourceRef {
  importSetId: number;
  sourceTitle: string;
  origin: VocabularyOrigin;
  contextSentence: string | null;
}

export interface PersonalVocabularyRow {
  id: number;
  word: string;
  partOfSpeech: string;
  topicId: number;
  phonetic: string;
  vietnameseMeaning: string;
  userNote: string | null;
  latestContextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  reviewStatus: ReviewStatus;
  leitnerBox: number;
  nextReviewDate: string;
  sources: PersonalVocabularySourceRef[];
}

export interface PersonalLibraryListResponse {
  items: PersonalVocabularyRow[];
  total: number;
  page: number;
  limit: number;
}

export interface LibraryQueryFilters {
  q?: string;
  importSetId?: number;
  origin?: VocabularyOrigin;
  reviewStatus?: ReviewStatus;
  page?: number;
  limit?: number;
}

export const VALID_POS_OPTIONS = [
  'n.',
  'v.',
  'adj.',
  'adv.',
  'prep.',
  'conj.',
  'pron.',
  'det.',
  'modal v.',
] as const;

export interface UpdatePersonalVocabRequest {
  word?: string;
  partOfSpeech?: string;
  vietnameseMeaning?: string;
  phonetic?: string;
  userNote?: string | null;
  latestContextSentence?: string | null;
  autoSyncMetadata?: boolean;
}

export interface CreateManualVocabRequest {
  word: string;
  partOfSpeech?: string;
  vietnameseMeaning: string;
  phonetic?: string;
  userNote?: string | null;
  contextSentence?: string | null;
  importSetId?: number | null;
}

export interface LookupVocabularyRequest {
  word: string;
  partOfSpeech?: string;
  contextSentence?: string | null;
  userNote?: string | null;
}

export interface LookupVocabularyResponse {
  word: string;
  partOfSpeech: string;
  topicId: number;
  phonetic: string;
  vietnameseMeaning: string;
  contextSentence: string | null;
  oxfordVocabularyId: number | null;
  audioUrl: string | null;
  alreadyInLibrary: boolean;
  source: 'oxford' | 'ai' | 'manual';
}

export interface PracticeFlashcardItem {
  userReadingVocabId: number;
  word: string;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning: string;
  userNote: string | null;
  contextSentence: string | null;
  audioUrl: string | null;
}

export interface PracticeQuestionItem {
  userReadingVocabId: number;
  exerciseType: PersonalExerciseType;
  prompt: string;
  partOfSpeech: string;
  phonetic: string;
  vietnameseMeaning?: string;
  contextSentence: string | null;
  clozeSentence?: string | null;
  audioUrl: string | null;
  spokenWord?: string;
  options?: string[];
}

export interface PracticeSessionPayload {
  passingThresholdPercent: number;
  flashcards: PracticeFlashcardItem[];
  questions: PracticeQuestionItem[];
}

export interface PracticePlanPayload {
  importSetId: number;
  sourceTitle: string;
  totalWords: number;
  chunks: LessonChunkSummary[];
}

export interface SubmitPracticeAnswerRequest {
  userReadingVocabId: number;
  exerciseType: PersonalExerciseType;
  answer: string;
  qualityRating?: number;
  responseTimeMs?: number;
}

export interface SubmitPracticeAnswerResponse {
  skipped: boolean;
  skipReason: string | null;
  evaluation: 'exact' | 'near_match' | 'wrong' | null;
  countsAsCorrect: boolean;
  correctAnswer?: string;
  feedbackMessage?: string;
  sm2: {
    easinessFactor: number;
    repetitions: number;
    intervalDays: number;
    leitnerBox: number;
    nextReviewDate: string;
  } | null;
}
