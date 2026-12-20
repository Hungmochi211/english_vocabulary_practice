import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export interface PronunciationSoundOutcome {
  soundId: string;
  correct: boolean;
}

@Entity({ name: 'pronunciation_attempts' })
export class PronunciationAttempt {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ name: 'mode', type: 'varchar', length: 32, default: 'mixed_drill' })
  mode!: string;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount!: number;

  @Column({ name: 'total_questions', type: 'int', default: 0 })
  totalQuestions!: number;

  @Column({ name: 'xp_earned', type: 'int', default: 0 })
  xpEarned!: number;

  @Column({ name: 'sound_outcomes_json', type: 'jsonb', nullable: true })
  soundOutcomesJson!: PronunciationSoundOutcome[] | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'NOW()' })
  createdAt!: Date;
}
