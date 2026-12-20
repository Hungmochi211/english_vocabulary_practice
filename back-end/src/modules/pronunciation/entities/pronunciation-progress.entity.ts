import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity({ name: 'pronunciation_progress' })
@Unique(['userId', 'soundId'])
export class PronunciationProgress {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ name: 'sound_id', type: 'varchar', length: 32 })
  soundId!: string;

  @Column({ name: 'mastery_pct', type: 'int', default: 0 })
  masteryPct!: number;

  @Column({ name: 'correct_count', type: 'int', default: 0 })
  correctCount!: number;

  @Column({ name: 'wrong_count', type: 'int', default: 0 })
  wrongCount!: number;

  @Column({ name: 'last_practiced_at', type: 'timestamptz', default: () => 'NOW()' })
  lastPracticedAt!: Date;
}
