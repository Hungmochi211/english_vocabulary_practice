import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { ExtendedVocabulary } from './extended-vocabulary.entity';

@Entity('word_lookup_aliases')
export class WordLookupAlias {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'surface_form', type: 'varchar', length: 100, unique: true })
  surfaceForm: string;

  @Column({ name: 'lemma_word', type: 'varchar', length: 100 })
  lemmaWord: string;

  @Column({ name: 'vocabulary_id', type: 'int', nullable: true })
  vocabularyId: number | null;

  @Column({ name: 'extended_vocabulary_id', type: 'int', nullable: true })
  extendedVocabularyId: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => Vocabulary, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'vocabulary_id' })
  vocabulary: Vocabulary | null;

  @ManyToOne(() => ExtendedVocabulary, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'extended_vocabulary_id' })
  extendedVocabulary: ExtendedVocabulary | null;
}

