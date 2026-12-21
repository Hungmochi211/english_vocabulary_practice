import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Topic } from '../../vocabulary/entities/topic.entity';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { UserReadingVocabAppearance } from './user-reading-vocab-appearance.entity';
import { UserReadingSm2Review } from './user-reading-sm2-review.entity';

@Entity('user_reading_vocabularies')
@Unique('uq_user_reading_vocab', ['userId', 'word', 'partOfSpeech'])
@Index('idx_user_reading_vocab_user', ['userId'])
@Index('idx_user_reading_vocab_word', ['userId', 'word'])
export class UserReadingVocabulary {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ type: 'varchar', length: 100 })
  word: string;

  @Column({ name: 'part_of_speech', type: 'varchar', length: 30 })
  partOfSpeech: string;

  @Column({ name: 'topic_id', type: 'int' })
  topicId: number;

  @Column({ type: 'varchar', length: 100, default: '' })
  phonetic: string;

  @Column({ name: 'vietnamese_meaning', type: 'varchar', length: 255 })
  vietnameseMeaning: string;

  @Column({ name: 'user_note', type: 'text', nullable: true })
  userNote: string | null;

  @Column({ name: 'latest_context_sentence', type: 'text', nullable: true })
  latestContextSentence: string | null;

  @Column({ name: 'oxford_vocabulary_id', type: 'int', nullable: true })
  oxfordVocabularyId: number | null;

  @Column({ name: 'audio_url', type: 'varchar', length: 500, nullable: true })
  audioUrl: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Topic, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'topic_id' })
  topic?: Topic;

  @ManyToOne(() => Vocabulary, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'oxford_vocabulary_id' })
  oxfordVocabulary?: Vocabulary | null;

  @OneToMany(() => UserReadingVocabAppearance, (appearance) => appearance.vocabulary)
  appearances?: UserReadingVocabAppearance[];

  @OneToOne(() => UserReadingSm2Review, (sm2) => sm2.vocabulary)
  sm2Review?: UserReadingSm2Review;
}
