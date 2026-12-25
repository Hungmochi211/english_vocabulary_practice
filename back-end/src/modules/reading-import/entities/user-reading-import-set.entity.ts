import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserReadingVocabAppearance } from './user-reading-vocab-appearance.entity';

export type ReadingSourceType = 'image' | 'pdf' | 'docx' | 'txt' | 'xlsx' | 'csv';

@Entity('user_reading_import_sets')
@Index('idx_reading_sets_user_created', ['userId', 'createdAt'])
export class UserReadingImportSet {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', type: 'int' })
  userId: number;

  @Column({ name: 'source_title', type: 'varchar', length: 200 })
  sourceTitle: string;

  @Column({ name: 'source_type', type: 'varchar', length: 20 })
  sourceType: ReadingSourceType;

  @Column({ name: 'original_filename', type: 'varchar', length: 255, nullable: true })
  originalFilename: string | null;

  @Column({ name: 'saved_word_count', type: 'int', default: 0 })
  savedWordCount: number;

  @Column({ name: 'client_request_id', type: 'uuid', nullable: true })
  clientRequestId: string | null;

  @Column({ name: 'request_payload_hash', type: 'varchar', length: 64, nullable: true })
  requestPayloadHash: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => UserReadingVocabAppearance, (appearance) => appearance.importSet)
  appearances: UserReadingVocabAppearance[];
}
