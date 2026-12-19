import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { CorePartOfSpeech } from './word-family.entity';

@Entity('pos_quiz_attempt_answers')
export class PosQuizAttemptAnswer {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'attempt_id', type: 'int' })
  attemptId: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'question_id', type: 'int' })
  questionId: number;

  @Column({ name: 'word_family_id', type: 'int' })
  wordFamilyId: number;

  @Column({ name: 'expected_form_id', type: 'int' })
  expectedFormId: number;

  @Column({ name: 'selected_form_id', type: 'int', nullable: true })
  selectedFormId: number | null;

  @Column({
    name: 'expected_pos',
    type: 'enum',
    enum: ['n.', 'v.', 'adj.', 'adv.'],
    enumName: 'pos_core_enum',
  })
  expectedPos: CorePartOfSpeech;

  @Column({
    name: 'selected_pos',
    type: 'enum',
    enum: ['n.', 'v.', 'adj.', 'adv.'],
    enumName: 'pos_core_enum',
    nullable: true,
  })
  selectedPos: CorePartOfSpeech | null;

  @Column({ name: 'is_correct', type: 'boolean' })
  isCorrect: boolean;

  @Column({ name: 'hint_used', type: 'boolean', default: false })
  hintUsed: boolean;

  @Column({ name: 'response_time_ms', type: 'int' })
  responseTimeMs: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
