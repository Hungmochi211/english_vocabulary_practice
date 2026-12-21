import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { UserReadingVocabulary } from './user-reading-vocabulary.entity';
import { UserReadingImportSet } from './user-reading-import-set.entity';

export type VocabularyOrigin = 'annotated' | 'suggested';

@Entity('user_reading_vocab_appearances')
@Unique('uq_reading_vocab_appearance', ['userReadingVocabId', 'importSetId'])
@Index('idx_reading_appearances_set', ['importSetId'])
@Index('idx_reading_appearances_origin', ['origin'])
export class UserReadingVocabAppearance {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_reading_vocab_id', type: 'int' })
  userReadingVocabId: number;

  @Column({ name: 'import_set_id', type: 'int' })
  importSetId: number;

  @Column({ type: 'varchar', length: 20 })
  origin: VocabularyOrigin;

  @Column({ name: 'context_sentence', type: 'text', nullable: true })
  contextSentence: string | null;

  @Column({ name: 'source_note', type: 'text', nullable: true })
  sourceNote: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => UserReadingVocabulary, (vocab) => vocab.appearances, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'user_reading_vocab_id' })
  vocabulary?: UserReadingVocabulary;

  @ManyToOne(() => UserReadingImportSet, (set) => set.appearances, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'import_set_id' })
  importSet?: UserReadingImportSet;
}
