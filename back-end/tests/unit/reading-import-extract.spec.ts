import { DataSource } from 'typeorm';
import { FileValidatorService } from '../../src/modules/reading-import/services/file-validator.service';
import { DocxHighlightParserService } from '../../src/modules/reading-import/services/docx-highlight-parser.service';
import { GeminiExtractorService } from '../../src/modules/reading-import/services/gemini-extractor.service';
import {
  cleanReadingWord,
  ReadingImportService,
} from '../../src/modules/reading-import/services/reading-import.service';

describe('ReadingImportService - extractFromUpload (US1)', () => {
  const makeService = (overrides?: {
    geminiResponse?: any;
    oxfordRows?: any[];
    existingPersonalRows?: any[];
  }) => {
    const fileValidator = new FileValidatorService();
    const docxParser = new DocxHighlightParserService();
    const geminiExtractor = {
      extractFromMultimodal: jest.fn().mockResolvedValue(overrides?.geminiResponse),
      extractFromText: jest.fn().mockResolvedValue(overrides?.geminiResponse),
    } as unknown as GeminiExtractorService;

    const vocabRepo = {
      find: jest.fn().mockResolvedValue(overrides?.oxfordRows ?? []),
    };
    const topicRepo = {
      find: jest.fn().mockResolvedValue([
        { id: 1, code: 'daily_life' },
        { id: 2, code: 'environment' },
        { id: 3, code: 'work' },
      ]),
    };
    const importSetRepo = { findOne: jest.fn() };
    const readingVocabRepo = {
      find: jest.fn().mockResolvedValue(overrides?.existingPersonalRows ?? []),
    };
    const appearanceRepo = { find: jest.fn() };
    const dataSource = {} as DataSource;

    const service = new ReadingImportService(
      dataSource,
      fileValidator,
      docxParser,
      geminiExtractor,
      vocabRepo as any,
      topicRepo as any,
      importSetRepo as any,
      readingVocabRepo as any,
      appearanceRepo as any,
    );

    return { service, geminiExtractor, vocabRepo };
  };

  it('cleans homonym numbers, parentheses, non-breaking spaces, and normalizes multiword phrases', () => {
    expect(cleanReadingWord('Close2')).toBe('close');
    expect(cleanReadingWord('bear (animal)')).toBe('bear');
    expect(cleanReadingWord('give\u00A0  up')).toBe('give up');
    expect(cleanReadingWord('well - known')).toBe('well-known');
    expect(cleanReadingWord('123!!')).toBeNull();
  });

  it('enforces annotated > suggested dedupe precedence, matches Oxford 3000, prefers AI contextual meaning, flags confidence < 0.75, and preserves warnings', async () => {
    const { service } = makeService({
      geminiResponse: {
        suggestedTitle: 'Climate Policy Reading',
        warnings: ['Trang 2 hơi mờ ở lề phải'],
        annotated: [
          {
            word: 'Mitigate2',
            partOfSpeech: 'verb',
            topicCode: 'environment',
            aiMeaningVi: 'làm giảm nhẹ rủi ro',
            phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
            userNote: 'giảm bớt',
            contextSentence: 'Policies mitigate climate risks.',
            confidence: 0.62,
          },
          {
            word: 'give  up',
            partOfSpeech: 'v.',
            topicCode: 'daily_life',
            aiMeaningVi: 'từ bỏ',
            phonetic: '/ɡɪv ʌp/',
            userNote: null,
            contextSentence: 'Never give up.',
            confidence: 0.91,
          },
        ],
        suggested: [
          // Duplicate of annotated mitigate (v.) -> must be dropped from suggested
          {
            word: 'mitigate',
            partOfSpeech: 'v.',
            topicCode: 'environment',
            aiMeaningVi: 'giảm thiểu',
            phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
            userNote: null,
            contextSentence: 'Policies mitigate climate risks.',
            confidence: 0.95,
          },
          // Different POS for same word or distinct word
          {
            word: 'resilient',
            partOfSpeech: 'adj.',
            topicCode: 'environment',
            aiMeaningVi: 'kiên cường, chống chịu tốt',
            phonetic: '/rɪˈzɪl.jənt/',
            userNote: null,
            contextSentence: 'Resilient cities adapt quickly.',
            confidence: 0.88,
          },
        ],
      },
      oxfordRows: [
        {
          id: 501,
          word: 'mitigate',
          partOfSpeech: 'v.',
          topicId: 2,
          phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
          vietnameseMeaning: 'làm dịu bớt (Oxford)',
          audioUrl: 'https://cdn.example.com/mitigate.mp3',
        },
      ],
      existingPersonalRows: [{ word: 'give up', partOfSpeech: 'v.' }],
    });

    const jpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const file = {
      buffer: jpgBuffer,
      originalname: 'reading-page1.jpg',
      mimetype: 'image/jpeg',
      size: jpgBuffer.length,
    } as Express.Multer.File;

    const result = await service.extractFromUpload(42, file, 'B2');

    expect(result.sourceType).toBe('image');
    expect(result.warnings).toContain('Trang 2 hơi mờ ở lề phải');
    expect(result.annotatedItems).toHaveLength(2);
    // Duplicate mitigate removed from suggested, leaving only resilient
    expect(result.suggestedItems).toHaveLength(1);
    expect(result.suggestedItems[0].word).toBe('resilient');

    const mitigate = result.annotatedItems[0];
    expect(mitigate.word).toBe('mitigate');
    expect(mitigate.partOfSpeech).toBe('v.');
    expect(mitigate.oxfordVocabularyId).toBe(501);
    expect(mitigate.audioUrl).toBe('https://cdn.example.com/mitigate.mp3');
    // AI contextual meaning takes precedence over Oxford default
    expect(mitigate.aiMeaningVi).toBe('làm giảm nhẹ rủi ro');
    expect(mitigate.userNote).toBe('giảm bớt');
    expect(mitigate.lowConfidenceWarning).toBe(true);

    const giveUp = result.annotatedItems[1];
    expect(giveUp.word).toBe('give up');
    expect(giveUp.alreadyInLibrary).toBe(true);
    expect(giveUp.lowConfidenceWarning).toBe(false);

    // Upload buffer cleared in finally (FR-005)
    expect(file.buffer.length).toBe(0);
  });
});
