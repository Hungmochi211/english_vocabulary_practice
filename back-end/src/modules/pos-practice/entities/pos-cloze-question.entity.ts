import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Topic } from '../../vocabulary/entities/topic.entity';
import { CefrLevel } from '../../vocabulary/entities/vocabulary.entity';
import { CorePartOfSpeech, WordFamily } from './word-family.entity';
import { WordFamilyForm } from './word-family-form.entity';

export type PosQuestionSourceType = 'curated_254' | 'ai_generated' | 'admin_authored';

@Entity('pos_cloze_questions')
export class PosClozeQuestion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'question_code', type: 'varchar', length: 30, unique: true })
  questionCode: string;

  @Column({ name: 'word_family_id', type: 'int' })
  wordFamilyId: number;

  @Column({ name: 'target_form_id', type: 'int' })
  targetFormId: number;

  @Column({
    name: 'target_pos',
    type: 'enum',
    enum: ['n.', 'v.', 'adj.', 'adv.'],
    enumName: 'pos_core_enum',
  })
  targetPos: CorePartOfSpeech;

  @Column({ name: 'topic_id', type: 'int' })
  topicId: number;

  @Column({
    name: 'cefr_level',
    type: 'enum',
    enum: CefrLevel,
    enumName: 'cefr_level_enum',
  })
  cefrLevel: CefrLevel;

  @Column({ name: 'sentence_template', type: 'text' })
  sentenceTemplate: string;

  @Column({ name: 'completed_sentence', type: 'text' })
  completedSentence: string;

  @Column({ name: 'translation_vi', type: 'text' })
  translationVi: string;

  @Column({ name: 'explanation_vi', type: 'text' })
  explanationVi: string;

  @Column({ name: 'grammar_clue_tag', type: 'varchar', length: 50, nullable: true })
  grammarClueTag: string | null;

  @Column({ name: 'requires_pos_label', type: 'boolean', default: false })
  requiresPosLabel: boolean;

  @Column({ name: 'capitalize_options', type: 'boolean', default: false })
  capitalizeOptions: boolean;

  @Column({
    name: 'source_type',
    type: 'enum',
    enum: ['curated_254', 'ai_generated', 'admin_authored'],
    enumName: 'pos_question_source_enum',
    default: 'curated_254',
  })
  sourceType: PosQuestionSourceType;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => WordFamily, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'word_family_id' })
  wordFamily: WordFamily;

  @ManyToOne(() => WordFamilyForm, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'target_form_id' })
  targetForm: WordFamilyForm;

  @ManyToOne(() => Topic, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'topic_id' })
  topic: Topic;
}
