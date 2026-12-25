import AdmZip from 'adm-zip';
import ExcelJS from 'exceljs';
import { PDFDocument } from 'pdf-lib';
import { BadRequestException } from '@nestjs/common';
import { FileValidatorService } from '../../src/modules/reading-import/services/file-validator.service';

async function makeXlsxBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Vocab');
  ws.addRow(['Word', 'POS', 'Meaning']);
  ws.addRow(['mitigate', 'v.', 'làm giảm nhẹ']);
  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

function makeDocxBuffer(bodyText: string): Buffer {
  const zip = new AdmZip();
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></w:p></w:body>
    </w:document>`;
  zip.addFile('word/document.xml', Buffer.from(xml, 'utf-8'));
  return zip.toBuffer();
}

async function makePdfBuffer(pageCount: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([400, 600]);
  }
  return Buffer.from(await doc.save());
}

describe('FileValidatorService', () => {
  const validator = new FileValidatorService();

  it('accepts valid JPEG, PNG, and WEBP images within 5MB', async () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);

    await expect(validator.validate(jpg, 'page1.jpg')).resolves.toMatchObject({
      sourceType: 'image',
      mimeType: 'image/jpeg',
    });
    await expect(validator.validate(png, 'page2.png')).resolves.toMatchObject({
      sourceType: 'image',
      mimeType: 'image/png',
    });
    await expect(validator.validate(webp, 'page3.webp')).resolves.toMatchObject({
      sourceType: 'image',
      mimeType: 'image/webp',
    });
  });

  it('rejects files larger than 5MB', async () => {
    const big = Buffer.alloc(5 * 1024 * 1024 + 1, 0x61);
    await expect(validator.validate(big, 'huge.txt')).rejects.toThrow(BadRequestException);
  });

  it('accepts PDF <= 5 pages and rejects PDF > 5 pages', async () => {
    const pdf5 = await makePdfBuffer(5);
    const pdf6 = await makePdfBuffer(6);

    await expect(validator.validate(pdf5, 'ok.pdf')).resolves.toMatchObject({
      sourceType: 'pdf',
      pageCount: 5,
    });
    await expect(validator.validate(pdf6, 'too-long.pdf')).rejects.toThrow(BadRequestException);
  });

  it('accepts DOCX <= 15,000 chars and rejects DOCX > 15,000 chars', async () => {
    const okDocx = makeDocxBuffer('Climate policies mitigate urban risk.');
    const hugeDocx = makeDocxBuffer('a'.repeat(15001));

    await expect(validator.validate(okDocx, 'reading.docx')).resolves.toMatchObject({
      sourceType: 'docx',
    });
    await expect(validator.validate(hugeDocx, 'huge.docx')).rejects.toThrow(BadRequestException);
  });

  it('accepts TXT <= 15,000 chars and rejects TXT > 15,000 chars or binary spoofed as TXT', async () => {
    const okTxt = Buffer.from('English reading passage with academic terms.', 'utf-8');
    const hugeTxt = Buffer.from('x'.repeat(15001), 'utf-8');
    const binarySpoof = Buffer.from([0x00, 0x01, 0x02, 0x03]);

    await expect(validator.validate(okTxt, 'notes.txt')).resolves.toMatchObject({
      sourceType: 'txt',
    });
    await expect(validator.validate(hugeTxt, 'long.txt')).rejects.toThrow(BadRequestException);
    await expect(validator.validate(binarySpoof, 'fake.txt')).rejects.toThrow(BadRequestException);
  });

  it('accepts valid XLSX and CSV vocabulary files and rejects spoofed or binary CSV/XLSX', async () => {
    const okXlsx = await makeXlsxBuffer();
    const okCsv = Buffer.from('\uFEFFWord,Meaning\nmitigate,làm giảm nhẹ\n', 'utf-8');
    const badXlsx = Buffer.from('not-a-zip-file', 'utf-8');
    const binaryCsv = Buffer.from([0x00, 0x01, 0x02]);

    await expect(validator.validate(okXlsx, 'ielts_vocab.xlsx')).resolves.toMatchObject({
      sourceType: 'xlsx',
    });
    await expect(validator.validate(okCsv, 'toeic_words.csv')).resolves.toMatchObject({
      sourceType: 'csv',
    });
    await expect(validator.validate(badXlsx, 'fake.xlsx')).rejects.toThrow(BadRequestException);
    await expect(validator.validate(binaryCsv, 'broken.csv')).rejects.toThrow(BadRequestException);
  });

  it('rejects corrupt PDF and unsupported/spoofed extensions', async () => {
    const corruptPdf = Buffer.from('%PDF-1.7\ncorrupted-bytes', 'utf-8');
    await expect(validator.validate(corruptPdf, 'broken.pdf')).rejects.toThrow(BadRequestException);

    const exe = Buffer.from('MZ\x90\x00', 'binary');
    await expect(validator.validate(exe, 'malware.exe')).rejects.toThrow(BadRequestException);
    await expect(validator.validate(exe, 'spoofed.jpg')).rejects.toThrow(BadRequestException);
  });
});
