import "reflect-metadata";
import * as path from "path";
import * as dotenv from "dotenv";
import { DataSource, DataSourceOptions } from "typeorm";
import { Topic } from "../modules/vocabulary/entities/topic.entity";
import { Vocabulary } from "../modules/vocabulary/entities/vocabulary.entity";
import { Lesson } from "../modules/vocabulary/entities/lesson.entity";
import { LessonVocabulary } from "../modules/vocabulary/entities/lesson-vocabulary.entity";
import { AuditLog } from "../modules/audit/entities/audit-log.entity";
import { User } from "../modules/users/entities/user.entity";
import { RefreshSession } from "../modules/users/entities/refresh-session.entity";
import { UserLessonProgress } from "../modules/learning/entities/user-lesson-progress.entity";
import { QuizAttempt } from "../modules/learning/entities/quiz-attempt.entity";
import { QuizAttemptAnswer } from "../modules/learning/entities/quiz-attempt-answer.entity";
import { UserSm2Review } from "../modules/review/entities/user-sm2-review.entity";
import { UserStreak } from "../modules/gamification/entities/user-streak.entity";
import { DailyStudyLog } from "../modules/gamification/entities/daily-study-log.entity";
import { WordFamily } from "../modules/pos-practice/entities/word-family.entity";
import { WordFamilyForm } from "../modules/pos-practice/entities/word-family-form.entity";
import { PosClozeQuestion } from "../modules/pos-practice/entities/pos-cloze-question.entity";
import { PosQuizAttempt } from "../modules/pos-practice/entities/pos-quiz-attempt.entity";
import { PosQuizAttemptAnswer } from "../modules/pos-practice/entities/pos-quiz-attempt-answer.entity";
import { ExtendedVocabulary } from "../modules/dictionary-ai/entities/extended-vocabulary.entity";
import { WordLookupAlias } from "../modules/dictionary-ai/entities/word-lookup-alias.entity";
import { PronunciationProgress } from "../modules/pronunciation/entities/pronunciation-progress.entity";
import { PronunciationAttempt } from "../modules/pronunciation/entities/pronunciation-attempt.entity";
import { UserReadingImportSet } from "../modules/reading-import/entities/user-reading-import-set.entity";
import { UserReadingVocabulary } from "../modules/reading-import/entities/user-reading-vocabulary.entity";
import { UserReadingVocabAppearance } from "../modules/reading-import/entities/user-reading-vocab-appearance.entity";
import { UserReadingSm2Review } from "../modules/reading-import/entities/user-reading-sm2-review.entity";
import { CreateVocabularyCoreTables1700000000001 } from "../database/migrations/1700000000001-CreateVocabularyCoreTables";
import { CreateCoreLearningTables1700000000002 } from "../database/migrations/1700000000002-CreateCoreLearningTables";
import { CreateUserSyncAndSupportTables1700000000003 } from "../database/migrations/1700000000003-CreateUserSyncAndSupportTables";
import { CreateAiChatAndSearchIndexTables1700000000004 } from "../database/migrations/1700000000004-CreateAiChatAndSearchIndexTables";
import { CreatePosClozePracticeTables1700000000005 } from "../database/migrations/1700000000005-CreatePosClozePracticeTables";
import { CreateExtendedDictionaryTables1700000000006 } from "../database/migrations/1700000000006-CreateExtendedDictionaryTables";
import { OptimizePosAndExtendedDictionaryIndexes1700000000007 } from "../database/migrations/1700000000007-OptimizePosAndExtendedDictionaryIndexes";
import { CreatePronunciationTables1700000000008 } from "../database/migrations/1700000000008-CreatePronunciationTables";
import { CreateReadingImportLibraryTables1700000000008 } from "../database/migrations/1700000000008-CreateReadingImportLibraryTables";
import { AllowSpreadsheetImportSourceTypes1700000000009 } from "../database/migrations/1700000000009-AllowSpreadsheetImportSourceTypes";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

export const dataSourceOptions: DataSourceOptions = {
  type: "postgres",
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5433),
  username: process.env.DB_USERNAME || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
  database: process.env.DB_DATABASE || "english_vocab_db",
  entities: [
    Topic,
    Vocabulary,
    Lesson,
    LessonVocabulary,
    AuditLog,
    User,
    RefreshSession,
    UserLessonProgress,
    QuizAttempt,
    QuizAttemptAnswer,
    UserSm2Review,
    UserStreak,
    DailyStudyLog,
    WordFamily,
    WordFamilyForm,
    PosClozeQuestion,
    PosQuizAttempt,
    PosQuizAttemptAnswer,
    ExtendedVocabulary,
    WordLookupAlias,
    PronunciationProgress,
    PronunciationAttempt,
    UserReadingImportSet,
    UserReadingVocabulary,
    UserReadingVocabAppearance,
    UserReadingSm2Review,
  ],
  migrations: [
    CreateVocabularyCoreTables1700000000001,
    CreateCoreLearningTables1700000000002,
    CreateUserSyncAndSupportTables1700000000003,
    CreateAiChatAndSearchIndexTables1700000000004,
    CreatePosClozePracticeTables1700000000005,
    CreateExtendedDictionaryTables1700000000006,
    OptimizePosAndExtendedDictionaryIndexes1700000000007,
    CreatePronunciationTables1700000000008,
    CreateReadingImportLibraryTables1700000000008,
    AllowSpreadsheetImportSourceTypes1700000000009,
  ],
  synchronize: false,
  logging: false,
  extra: {
    max: 10,
    options: "-c timezone=Asia/Ho_Chi_Minh",
  },
};

export const AppDataSource = new DataSource(dataSourceOptions);
export default AppDataSource;
