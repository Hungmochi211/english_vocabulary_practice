import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlgorithmModule } from '../algorithm/algorithm.module';
import { Vocabulary } from '../vocabulary/entities/vocabulary.entity';
import { Topic } from '../vocabulary/entities/topic.entity';
import { UserReadingImportSet } from './entities/user-reading-import-set.entity';
import { UserReadingVocabulary } from './entities/user-reading-vocabulary.entity';
import { UserReadingVocabAppearance } from './entities/user-reading-vocab-appearance.entity';
import { UserReadingSm2Review } from './entities/user-reading-sm2-review.entity';
import { ReadingImportController } from './reading-import.controller';
import { PersonalPracticeController } from './personal-practice.controller';
import { PersonalLibraryController } from './personal-library.controller';
import { FileValidatorService } from './services/file-validator.service';
import { DocxHighlightParserService } from './services/docx-highlight-parser.service';
import { VocabSpreadsheetParserService } from './services/vocab-spreadsheet-parser.service';
import { GeminiExtractorService } from './services/gemini-extractor.service';
import { ReadingImportService } from './services/reading-import.service';
import { PersonalPracticeService } from './services/personal-practice.service';
import { PersonalLibraryService } from './services/personal-library.service';
import { LibraryExportService } from './services/library-export.service';

@Module({
  imports: [
    AlgorithmModule,
    TypeOrmModule.forFeature([
      Vocabulary,
      Topic,
      UserReadingImportSet,
      UserReadingVocabulary,
      UserReadingVocabAppearance,
      UserReadingSm2Review,
    ]),
  ],
  controllers: [
    ReadingImportController,
    PersonalPracticeController,
    PersonalLibraryController,
  ],
  providers: [
    FileValidatorService,
    DocxHighlightParserService,
    VocabSpreadsheetParserService,
    GeminiExtractorService,
    ReadingImportService,
    PersonalPracticeService,
    PersonalLibraryService,
    LibraryExportService,
  ],
  exports: [
    ReadingImportService,
    PersonalPracticeService,
    PersonalLibraryService,
    LibraryExportService,
  ],
})
export class ReadingImportModule {}
