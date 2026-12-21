import * as fs from 'fs';
import * as path from 'path';
import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  HeadingLevel,
  AlignmentType,
} from 'docx';
import { LibraryExportFormat, ReviewStatusFilter } from '../dto/query-library.dto';
import { PersonalVocabularyRow } from './personal-library.service';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfmake = require('pdfmake/build/pdfmake');

export const MAX_EXPORT_ROWS = 2_000;

export const EXPORT_COLUMNS = [
  'STT',
  'Từ vựng',
  'Loại từ',
  'Phiên âm',
  'Nghĩa tiếng Việt',
  'Ghi chú cá nhân',
  'Câu ngữ cảnh',
  'Nguồn bài đọc',
  'Trạng thái ôn tập',
] as const;

const REVIEW_STATUS_LABELS: Readonly<Record<ReviewStatusFilter, string>> = {
  new: 'Chưa học',
  due: 'Cần ôn',
  learning: 'Đang học',
  mastered: 'Đã thuộc',
};

export interface ExportFileOutput {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

function toExportRowValues(row: PersonalVocabularyRow, index: number): string[] {
  const sourcesText = row.sources.map((s) => s.sourceTitle).join('; ') || '—';
  return [
    String(index + 1),
    row.word,
    row.partOfSpeech,
    row.phonetic || '',
    row.vietnameseMeaning,
    row.userNote || '',
    row.latestContextSentence || '',
    sourcesText,
    REVIEW_STATUS_LABELS[row.reviewStatus] ?? row.reviewStatus,
  ];
}

@Injectable()
export class LibraryExportService {
  private readonly fontsDir = this.resolveFontsDir();

  private resolveFontsDir(): string {
    const candidates = [
      path.resolve(__dirname, '../assets/fonts'),
      path.resolve(process.cwd(), 'src/modules/reading-import/assets/fonts'),
      path.resolve(process.cwd(), 'node_modules/pdfmake/fonts/Roboto'),
    ];
    for (const dir of candidates) {
      if (fs.existsSync(path.join(dir, 'Roboto-Regular.ttf'))) {
        return dir;
      }
    }
    return candidates[0];
  }

  async generate(
    rows: readonly PersonalVocabularyRow[],
    format: LibraryExportFormat,
  ): Promise<ExportFileOutput> {
    if (!rows || rows.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_EXPORT_LIST',
        message: 'Không có từ nào để xuất theo bộ lọc hiện tại.',
      });
    }

    if (rows.length > MAX_EXPORT_ROWS) {
      throw new BadRequestException({
        code: 'EXPORT_LIMIT_EXCEEDED',
        message: `Số lượng từ vượt quá giới hạn tối đa ${MAX_EXPORT_ROWS.toLocaleString('vi-VN')} từ mỗi lượt xuất. Vui lòng thu hẹp bộ lọc.`,
      });
    }

    const timestamp = new Date().toISOString().slice(0, 10);

    if (format === 'xlsx') {
      const buffer = await this.buildXlsx(rows);
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `thu-vien-tu-vung-${timestamp}.xlsx`,
      };
    }

    if (format === 'docx') {
      const buffer = await this.buildDocx(rows);
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        filename: `thu-vien-tu-vung-${timestamp}.docx`,
      };
    }

    const buffer = await this.buildPdf(rows);
    return {
      buffer,
      mimeType: 'application/pdf',
      filename: `thu-vien-tu-vung-${timestamp}.pdf`,
    };
  }

  private async buildXlsx(rows: readonly PersonalVocabularyRow[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'LexiTag Vocabulary Practice';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Thư viện từ vựng');
    sheet.columns = [
      { header: EXPORT_COLUMNS[0], key: 'stt', width: 7 },
      { header: EXPORT_COLUMNS[1], key: 'word', width: 20 },
      { header: EXPORT_COLUMNS[2], key: 'pos', width: 10 },
      { header: EXPORT_COLUMNS[3], key: 'phonetic', width: 18 },
      { header: EXPORT_COLUMNS[4], key: 'meaning', width: 28 },
      { header: EXPORT_COLUMNS[5], key: 'note', width: 26 },
      { header: EXPORT_COLUMNS[6], key: 'context', width: 38 },
      { header: EXPORT_COLUMNS[7], key: 'sources', width: 24 },
      { header: EXPORT_COLUMNS[8], key: 'status', width: 16 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, name: 'Arial', size: 11 };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    rows.forEach((row, idx) => {
      const vals = toExportRowValues(row, idx);
      const r = sheet.addRow({
        stt: Number(vals[0]),
        word: vals[1],
        pos: vals[2],
        phonetic: vals[3],
        meaning: vals[4],
        note: vals[5],
        context: vals[6],
        sources: vals[7],
        status: vals[8],
      });
      r.font = { name: 'Arial', size: 10 };
      r.alignment = { vertical: 'top', wrapText: true };
    });

    const raw = await workbook.xlsx.writeBuffer();
    return Buffer.from(raw);
  }

  private async buildDocx(rows: readonly PersonalVocabularyRow[]): Promise<Buffer> {
    const headerCells = EXPORT_COLUMNS.map(
      (col) =>
        new TableCell({
          shading: { fill: 'E2F2FE' },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [new TextRun({ text: col, bold: true, font: 'Arial', size: 18 })],
            }),
          ],
        }),
    );

    const dataRows = rows.map((row, idx) => {
      const vals = toExportRowValues(row, idx);
      return new TableRow({
        children: vals.map(
          (val) =>
            new TableCell({
              children: [
                new Paragraph({
                  children: [new TextRun({ text: val, font: 'Arial', size: 18 })],
                }),
              ],
            }),
        ),
      });
    });

    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({
              text: 'Thư viện Từ vựng Tiếng Anh Cá nhân',
              heading: HeadingLevel.HEADING_1,
            }),
            new Paragraph({
              children: [
                new TextRun({
                  text: `Tổng số từ xuất: ${rows.length}`,
                  font: 'Arial',
                  size: 20,
                  italics: true,
                }),
              ],
            }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [new TableRow({ tableHeader: true, children: headerCells }), ...dataRows],
            }),
          ],
        },
      ],
    });

    return Packer.toBuffer(doc);
  }

  private fontsInitialized = false;

  private ensurePdfFonts(): void {
    if (this.fontsInitialized) return;
    const regularPath = path.join(this.fontsDir, 'Roboto-Regular.ttf');
    const boldPath = path.join(this.fontsDir, 'Roboto-Medium.ttf');
    pdfmake.addVirtualFileSystem({
      'Roboto-Regular.ttf': fs.readFileSync(regularPath).toString('base64'),
      'Roboto-Medium.ttf': fs.readFileSync(boldPath).toString('base64'),
    });
    pdfmake.setFonts({
      Roboto: {
        normal: 'Roboto-Regular.ttf',
        bold: 'Roboto-Medium.ttf',
        italics: 'Roboto-Regular.ttf',
        bolditalics: 'Roboto-Medium.ttf',
      },
    });
    this.fontsInitialized = true;
  }

  private async buildPdf(rows: readonly PersonalVocabularyRow[]): Promise<Buffer> {
    this.ensurePdfFonts();

    const tableBody = [
      EXPORT_COLUMNS.map((col) => ({
        text: col,
        bold: true,
        fillColor: '#E2F2FE',
        fontSize: 8,
      })),
      ...rows.map((row, idx) =>
        toExportRowValues(row, idx).map((val) => ({
          text: val,
          fontSize: 8,
        })),
      ),
    ];

    const docDefinition = {
      pageSize: 'A4',
      pageOrientation: 'landscape',
      pageMargins: [24, 28, 24, 28],
      defaultStyle: {
        font: 'Roboto',
        fontSize: 8,
      },
      content: [
        {
          text: 'Thư viện Từ vựng Tiếng Anh Cá nhân',
          fontSize: 14,
          bold: true,
          margin: [0, 0, 0, 4],
        },
        {
          text: `Tổng số từ xuất: ${rows.length}`,
          fontSize: 9,
          margin: [0, 0, 0, 10],
        },
        {
          table: {
            headerRows: 1,
            widths: [24, 72, 34, 65, 110, 95, '*', 88, 52],
            body: tableBody,
          },
          layout: 'lightHorizontalLines',
        },
      ],
    };

    const outputDoc = pdfmake.createPdf(docDefinition);
    const buffer: Buffer = await outputDoc.getBuffer();
    return Buffer.from(buffer);
  }
}
