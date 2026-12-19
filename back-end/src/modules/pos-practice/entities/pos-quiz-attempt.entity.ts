import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { CefrLevel } from '../../vocabulary/entities/vocabulary.entity';
import { QuizAttemptStatus } from '../../learning/entities/quiz-attempt.entity';
import { CorePartOfSpeech } from './word-family.entity';

export type PosPracticeMode = 'standard' | 'weakness_drill' | 'homograph_focus';

export interface PosOptionSnapshot {
  label: 'A' | 'B' | 'C' | 'D';
  formId: number;
  word: string;
  displayText: string;
  partOfSpeech: CorePartOfSpeech;
  sourceType: 'oxford_3000' | 'extension';
  sourceTag: string;
  vocabularyId: number | null;
  vietnameseMeaning: string;
  morphologicalSuffix: string | null;
  phonetic: string | null;
  audioUrl: string | null;
}

export interface PosQuestionSnapshot {
  questionId: number;
  questionCode: string;
  wordFamilyId: number;
  rootWord: string;
  coreMeaningVi: string;
  topicId: number;
  topicName: string;
  topicNameVi: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  sentenceTemplate: string;
  completedSentence: string;
  translationVi: string;
  explanationVi: string;
  grammarClueTag: string | null;
  requiresPosLabel: boolean;
  capitalizeOptions: boolean;
  expectedFormId: number;
  expectedPos: CorePartOfSpeech;
  options: PosOptionSnapshot[];
}

@Entity('pos_quiz_attempts')
export class PosQuizAttempt {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'topic_id', type: 'int', nullable: true })
  topicId: number | null;

  @Column({
    name: 'cefr_level',
    type: 'enum',
    enum: CefrLevel,
    enumName: 'cefr_level_enum',
    nullable: true,
  })
  cefrLevel: CefrLevel | null;

  @Column({
    name: 'target_pos',
    type: 'enum',
    enum: ['n.', 'v.', 'adj.', 'adv.'],
    enumName: 'pos_core_enum',
    nullable: true,
  })
  targetPos: CorePartOfSpeech | null;

  @Column({ type: 'varchar', length: 30, default: 'standard' })
  mode: PosPracticeMode;

  @Column({
    type: 'enum',
    enum: ['in_progress', 'submitted'],
    enumName: 'quiz_attempt_status_enum',
    default: 'in_progress',
  })
  status: QuizAttemptStatus;

  @Column({ name: 'questions_snapshot', type: 'jsonb' })
  questionsSnapshot: PosQuestionSnapshot[];

  @Column({ name: 'total_questions', type: 'int' })
  totalQuestions: number;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount: number;

  @Column({ name: 'score_percentage', type: 'decimal', precision: 5, scale: 2, default: '0.00' })
  scorePercentage: string;

  @CreateDateColumn({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;
}
