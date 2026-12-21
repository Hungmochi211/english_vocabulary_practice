import AdmZip from 'adm-zip';
import ExcelJS from 'exceljs';
import { BadRequestException } from '@nestjs/common';
import {
  EXPORT_COLUMNS,
  LibraryExportService,
  MAX_EXPORT_ROWS,
} from '../../src/modules/reading-import/services/library-export.service';
import { PersonalVocabularyRow } from '../../src/modules/reading-import/services/personal-library.service';

function makeRows(count: number): PersonalVocabularyRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    word: `word${String.fromCharCode(97 + (i % 26))}`,
    partOfSpeech: 'n.',
    topicId: 1,
    phonetic: '/wɜːd/',
    vietnameseMeaning: `Nghĩa tiếng Việt có dấu số ${i + 1}: bền vững, ứng phó`,
    userNote: `Ghi chú riêng #${i + 1}`,
    latestContextSentence: `Sentence number ${i + 1} in the passage.`,
    oxfordVocabularyId: null,
    audioUrl: null,
    reviewStatus: 'new',
    leitnerBox: 1,
    nextReviewDate: '2026-12-21',
    sources: [
      {
        importSetId: 1,
        sourceTitle: 'IELTS Cam 18 - Bài 1',
        origin: 'annotated',
        contextSentence: `Sentence number ${i + 1}`,
      },
    ],
  }));
}

describe('LibraryExportService (US4 - .xlsx, .docx, .pdf)', () => {
  const exporter = new LibraryExportService();

  it('rejects 0 rows and >2,000 rows with 400 BadRequestException', async () => {
    await expect(exporter.generate([], 'xlsx')).rejects.toThrow(BadRequestException);
    await expect(exporter.generate([], 'docx')).rejects.toThrow(BadRequestException);
    await expect(exporter.generate([], 'pdf')).rejects.toThrow(BadRequestException);

    const tooMany = makeRows(MAX_EXPORT_ROWS + 1);
    await expect(exporter.generate(tooMany, 'xlsx')).rejects.toThrow(BadRequestException);
  });

  it('generates valid XLSX with exact 9 Vietnamese columns and diacritics intact', async () => {
    const out = await exporter.generate(makeRows(3), 'xlsx');
    expect(out.filename.endsWith('.xlsx')).toBe(true);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(out.buffer as any);
    const sheet = wb.getWorksheet('Thư viện từ vựng');
    expect(sheet).toBeDefined();

    const headerValues = (sheet!.getRow(1).values as Array<string | undefined>).slice(1);
    expect(headerValues).toEqual(Array.from(EXPORT_COLUMNS));
    expect(sheet!.getRow(2).getCell(5).value).toContain('Nghĩa tiếng Việt có dấu');
  });

  it('generates valid DOCX archive containing 9 column headers and Vietnamese text', async () => {
    const out = await exporter.generate(makeRows(3), 'docx');
    expect(out.filename.endsWith('.docx')).toBe(true);
    expect(out.buffer.subarray(0, 2).toString('ascii')).toBe('PK');

    const zip = new AdmZip(out.buffer);
    const xml = zip.getEntry('word/document.xml')?.getData().toString('utf-8') ?? '';
    for (const col of EXPORT_COLUMNS) {
      expect(xml).toContain(col);
    }
    expect(xml).toContain('Nghĩa tiếng Việt có dấu');
  });

  it('generates valid PDF binary with bundled Vietnamese Roboto font', async () => {
    const out = await exporter.generate(makeRows(5), 'pdf');
    expect(out.filename.endsWith('.pdf')).toBe(true);
    expect(out.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(out.buffer.length).toBeGreaterThan(2000);
  });
});
