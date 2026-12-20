import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { CefrLevel } from '../../vocabulary/entities/vocabulary.entity';
import { Topic } from '../../vocabulary/entities/topic.entity';

export type ExtendedVocabStatus = 'pending_review' | 'verified' | 'rejected';
export type ExtendedVocabContextType =
  | 'pos_cloze'
  | 'ai_chat'
  | 'ai_explanation'
  | 'review_example'
  | 'dictionary';
export type EstimatedCefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

@Entity('extended_vocabularies')
@Unique('uq_ext_vocab_word_pos_sense', ['word', 'partOfSpeech', 'senseNumber'])
@Index('idx_ext_vocab_status_topic', ['status', 'topicId', 'cefrLevel'])
export class ExtendedVocabulary {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  word: string;

  @Column({
    name: 'cefr_level',
    type: 'enum',
    enum: CefrLevel,
    enumName: 'cefr_level_enum',
  })
  cefrLevel: CefrLevel;

  @Column({ name: 'estimated_cefr', type: 'varchar', length: 4, default: 'B2' })
  estimatedCefr: EstimatedCefrLevel;

  @Column({ name: 'part_of_speech', type: 'varchar', length: 30 })
  partOfSpeech: string;

  @Column({ name: 'sense_number', type: 'smallint', default: 1 })
  senseNumber: number;

  @Column({ type: 'varchar', length: 100 })
  phonetic: string;

  @Column({ name: 'vietnamese_meaning', type: 'varchar', length: 255 })
  vietnameseMeaning: string;

  @Column({ name: 'example_en', type: 'text' })
  exampleEn: string;

  @Column({ name: 'example_vi', type: 'text' })
  exampleVi: string;

  @Column({ name: 'topic_id', type: 'int' })
  topicId: number;

  @Column({ name: 'audio_url', type: 'varchar', length: 500, nullable: true })
  audioUrl: string | null;

  @Column({
    name: 'source_context_type',
    type: 'enum',
    enum: ['pos_cloze', 'ai_chat', 'ai_explanation', 'review_example', 'dictionary'],
    enumName: 'extended_vocab_context_enum',
    default: 'pos_cloze',
  })
  sourceContextType: ExtendedVocabContextType;

  @Column({ name: 'source_context_sample', type: 'text', nullable: true })
  sourceContextSample: string | null;

  @Column({ name: 'contextual_note_vi', type: 'varchar', length: 400, nullable: true })
  contextualNoteVi: string | null;

  @Column({
    type: 'enum',
    enum: ['pending_review', 'verified', 'rejected'],
    enumName: 'extended_vocab_status_enum',
    default: 'pending_review',
  })
  status: ExtendedVocabStatus;

  @Column({ name: 'confidence_score', type: 'numeric', precision: 3, scale: 2, nullable: true })
  confidenceScore: string | null;

  @Column({ name: 'lookup_count', type: 'int', default: 1 })
  lookupCount: number;

  @Column({ name: 'ai_model', type: 'varchar', length: 80, nullable: true })
  aiModel: string | null;

  @Column({ name: 'created_by_user_id', type: 'int', nullable: true })
  createdByUserId: number | null;

  @Column({ name: 'verified_by_user_id', type: 'int', nullable: true })
  verifiedByUserId: number | null;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Topic, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;
}

