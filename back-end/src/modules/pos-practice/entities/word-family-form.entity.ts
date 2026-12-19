import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Vocabulary } from '../../vocabulary/entities/vocabulary.entity';
import { CorePartOfSpeech, WordFamily } from './word-family.entity';

export type WordFormSourceType = 'oxford_3000' | 'extension';

@Entity('word_family_forms')
@Unique('uq_family_pos', ['wordFamilyId', 'partOfSpeech'])
export class WordFamilyForm {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'word_family_id', type: 'int' })
  wordFamilyId: number;

  @Column({
    name: 'part_of_speech',
    type: 'enum',
    enum: ['n.', 'v.', 'adj.', 'adv.'],
    enumName: 'pos_core_enum',
  })
  partOfSpeech: CorePartOfSpeech;

  @Column({ type: 'varchar', length: 100 })
  word: string;

  @Column({ name: 'vietnamese_meaning', type: 'varchar', length: 255 })
  vietnameseMeaning: string;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: ['oxford_3000', 'extension'],
    enumName: 'word_form_source_enum',
  })
  sourceType: WordFormSourceType;

  @Column({ name: 'source_tag', type: 'varchar', length: 20 })
  sourceTag: string;

  @Column({ name: 'vocabulary_id', type: 'int', nullable: true })
  vocabularyId: number | null;

  @Column({ name: 'morphological_suffix', type: 'varchar', length: 30, nullable: true })
  morphologicalSuffix: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => WordFamily, (family) => family.forms, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'word_family_id' })
  wordFamily: WordFamily;

  @ManyToOne(() => Vocabulary, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'vocabulary_id' })
  vocabulary: Vocabulary | null;
}
