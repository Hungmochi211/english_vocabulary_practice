import ExcelJS from 'exceljs';
import { VocabSpreadsheetParserService } from '../../src/modules/reading-import/services/vocab-spreadsheet-parser.service';

describe('VocabSpreadsheetParserService (T055)', () => {
  const parser = new VocabSpreadsheetParserService();

  it('parses XLSX with Vietnamese headers, strips STT/homonyms/parentheses, and preserves notes & examples', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('IELTS Unit 1');
    ws.addRow(['STT', 'Từ vựng', 'Loại từ', 'Phiên âm', 'Nghĩa tiếng Việt', 'Ghi chú', 'Ví dụ']);
    ws.addRow([1, '1. Mitigate (formal)', 'verb', '/ˈmɪt.ɪ.ɡeɪt/', 'làm giảm nhẹ', 'hay gặp Task 2', 'Policies mitigate climate risk.']);
    ws.addRow([2, 'close2', 'adj', '/kləʊs/', 'gần gũi', '', 'They are close friends.']);
    ws.addRow([3, '   ', 'n.', '', 'dòng rỗng', '', '']);

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const result = await parser.parseXlsx(buffer, 'ielts_unit1.xlsx');

    expect(result.suggestedTitle).toBe('IELTS Unit 1');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      word: 'mitigate',
      partOfSpeech: 'v.',
      phonetic: '/ˈmɪt.ɪ.ɡeɪt/',
      aiMeaningVi: 'làm giảm nhẹ',
      userNote: 'hay gặp Task 2',
      contextSentence: 'Policies mitigate climate risk.',
      confidence: 1,
    });
    expect(result.items[1]).toMatchObject({
      word: 'close',
      partOfSpeech: 'adj.',
      aiMeaningVi: 'gần gũi',
    });
  });

  it('parses UTF-8 BOM CSV with quoted commas and headerless two-column fallback', () => {
    const csvWithHeader = Buffer.from(
      '\uFEFFWord,Part of Speech,Meaning,Example\n"resilient","adjective","kiên cường, bền bỉ","Resilient teams recover quickly."\n"sustainable","adj.","bền vững","Sustainable growth matters."\n',
      'utf-8',
    );

    const parsed = parser.parseCsv(csvWithHeader, 'vocab_list.csv');
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]).toMatchObject({
      word: 'resilient',
      partOfSpeech: 'adj.',
      aiMeaningVi: 'kiên cường, bền bỉ',
      contextSentence: 'Resilient teams recover quickly.',
    });

    const headerlessCsv = Buffer.from('implement,triển khai\nallocate,phân bổ\n', 'utf-8');
    const parsed2 = parser.parseCsv(headerlessCsv, 'quick.csv');
    expect(parsed2.items).toHaveLength(2);
    expect(parsed2.items[0]).toMatchObject({
      word: 'implement',
      aiMeaningVi: 'triển khai',
    });
  });
});
