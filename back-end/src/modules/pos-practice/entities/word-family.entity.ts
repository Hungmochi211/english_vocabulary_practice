import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Topic } from '../../vocabulary/entities/topic.entity';
import { CefrLevel } from '../../vocabulary/entities/vocabulary.entity';
import { WordFamilyForm } from './word-family-form.entity';

export type CorePartOfSpeech = 'n.' | 'v.' | 'adj.' | 'adv.';

@Entity('word_families')
export class WordFamily {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'root_word', type: 'varchar', length: 100, unique: true })
  rootWord: string;

  @Column({ name: 'core_meaning_vi', type: 'varchar', length: 255 })
  coreMeaningVi: string;

  @Column({ name: 'topic_id', type: 'int' })
  topicId: number;

  @Column({
    name: 'cefr_level',
    type: 'enum',
    enum: CefrLevel,
    enumName: 'cefr_level_enum',
  })
  cefrLevel: CefrLevel;

  @Column({ name: 'has_homograph_forms', type: 'boolean', default: false })
  hasHomographForms: boolean;

  @Column({ name: 'source_order', type: 'int', nullable: true, unique: true })
  sourceOrder: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Topic, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;

  @OneToMany(() => WordFamilyForm, (form) => form.wordFamily)
  forms: WordFamilyForm[];
}
