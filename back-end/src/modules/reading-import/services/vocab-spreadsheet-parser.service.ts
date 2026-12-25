import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { normalizePartOfSpeech, RawExtractedWord } from './gemini-extractor.service';

export const MAX_SPREADSHEET_SCAN_ROWS = 500;
export const MAX_SPREADSHEET_ITEMS = 100;

export interface ParsedSpreadsheetVocab {
  suggestedTitle: string;
  warnings: string[];
  items: RawExtractedWord[];
}

interface ColumnMap {
  word: number;
  partOfSpeech: number;
  phonetic: number;
  meaning: number;
  note: number;
  example: number;
}

function normalizeCellText(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.replace(/\u00A0/g, ' ').trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).trim();
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (part && typeof part === 'object' ? String((part as Record<string, unknown>).text ?? '') : ''))
        .join('')
        .replace(/\u00A0/g, ' ')
        .trim();
    }
    if (typeof obj.text === 'string') return obj.text.replace(/\u00A0/g, ' ').trim();
    if (obj.result !== undefined && obj.result !== null) return normalizeCellText(obj.result);
  }
  return String(val).replace(/\u00A0/g, ' ').trim();
}

function normalizeHeaderKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanWordCell(raw: string): string | null {
  const cleaned = raw
    .replace(/\u00A0/g, ' ')
    .replace(/^\s*(?:no\.?\s*)?\d+\s*[.)\-:]\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[0-9]+/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/\s*-\s*/g, '-')
    .trim()
    .replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')
    .toLowerCase();

  if (!cleaned || cleaned.length > 100) return null;
  if (!/^[a-z]+(?:[-' ][a-z]+)*$/.test(cleaned)) return null;
  return cleaned;
}

function detectColumnMap(headerCells: string[]): { map: ColumnMap; isHeaderRow: boolean } {
  const map: ColumnMap = {
    word: -1,
    partOfSpeech: -1,
    phonetic: -1,
    meaning: -1,
    note: -1,
    example: -1,
  };

  let matchedHeaders = 0;

  headerCells.forEach((raw, idx) => {
    const key = normalizeHeaderKey(raw);
    if (!key) return;

    if (
      map.word === -1 &&
      (key === 'word' ||
        key === 'vocabulary' ||
        key === 'vocab' ||
        key === 'term' ||
        key === 'english' ||
        key.includes('tu vung') ||
        key.includes('tu moi') ||
        key.includes('tieng anh'))
    ) {
      map.word = idx;
      matchedHeaders++;
    } else if (
      map.partOfSpeech === -1 &&
      (key === 'pos' ||
        key === 'type' ||
        key.includes('part of speech') ||
        key.includes('loai tu') ||
        key.includes('tu loai'))
    ) {
      map.partOfSpeech = idx;
      matchedHeaders++;
    } else if (
      map.phonetic === -1 &&
      (key === 'ipa' || key.includes('phonetic') || key.includes('phien am') || key.includes('pronunciation'))
    ) {
      map.phonetic = idx;
      matchedHeaders++;
    } else if (
      map.meaning === -1 &&
      (key === 'meaning' ||
        key === 'vietnamese' ||
        key === 'definition' ||
        key === 'translation' ||
        key.includes('nghia'))
    ) {
      map.meaning = idx;
      matchedHeaders++;
    } else if (
      map.note === -1 &&
      (key === 'note' || key === 'notes' || key.includes('ghi chu') || key.includes('chu thich'))
    ) {
      map.note = idx;
      matchedHeaders++;
    } else if (
      map.example === -1 &&
      (key === 'example' ||
        key === 'context' ||
        key === 'sentence' ||
        key.includes('vi du') ||
        key.includes('ngu canh') ||
        key.includes('cau vi du'))
    ) {
      map.example = idx;
      matchedHeaders++;
    }
  });

  if (matchedHeaders > 0 && map.word >= 0) {
    return { map, isHeaderRow: true };
  }

  // Fallback for headerless spreadsheets: skip leading numeric STT column if present
  const firstIsIndex = /^\d+$/.test((headerCells[0] ?? '').trim());
  const base = firstIsIndex ? 1 : 0;
  return {
    isHeaderRow: false,
    map: {
      word: base,
      meaning: base + 1,
      partOfSpeech: -1,
      phonetic: -1,
      note: -1,
      example: -1,
    },
  };
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const delimiter = tabCount > commaCount && tabCount >= semiCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.replace(/\u00A0/g, ' ').trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell.replace(/\u00A0/g, ' ').trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
      if (rows.length > MAX_SPREADSHEET_SCAN_ROWS) break;
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\u00A0/g, ' ').trim());
    if (row.some((c) => c.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

@Injectable()
export class VocabSpreadsheetParserService {
  private buildParsedResult(
    rows: string[][],
    suggestedTitle: string,
  ): ParsedSpreadsheetVocab {
    if (rows.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_VOCAB_SPREADSHEET',
        message: 'Tệp bảng từ vựng không có dòng dữ liệu hợp lệ nào.',
      });
    }

    const { map, isHeaderRow } = detectColumnMap(rows[0]);
    const startIdx = isHeaderRow ? 1 : 0;
    const items: RawExtractedWord[] = [];
    const warnings: string[] = [];
    const seen = new Set<string>();
    let overflowCount = 0;

    for (let i = startIdx; i < rows.length && i < MAX_SPREADSHEET_SCAN_ROWS + 1; i++) {
      const cells = rows[i];
      const rawWord = map.word >= 0 ? (cells[map.word] ?? '') : '';
      const word = cleanWordCell(rawWord);
      if (!word) continue;

      const rawPos = map.partOfSpeech >= 0 ? (cells[map.partOfSpeech] ?? '') : '';
      const pos = rawPos ? normalizePartOfSpeech(rawPos) : 'n.';
      const dedupeKey = `${word}::${pos}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      if (items.length >= MAX_SPREADSHEET_ITEMS) {
        overflowCount++;
        continue;
      }

      const rawPhonetic = map.phonetic >= 0 ? (cells[map.phonetic] ?? '') : '';
      let phonetic = rawPhonetic.trim();
      if (phonetic && !phonetic.startsWith('/')) phonetic = `/${phonetic}`;
      if (phonetic && !phonetic.endsWith('/')) phonetic = `${phonetic}/`;

      const meaning = map.meaning >= 0 ? (cells[map.meaning] ?? '').trim() : '';
      const note = map.note >= 0 ? (cells[map.note] ?? '').trim() : '';
      const example = map.example >= 0 ? (cells[map.example] ?? '').trim() : '';

      items.push({
        word,
        partOfSpeech: pos,
        topicCode: 'daily_life',
        aiMeaningVi: meaning.slice(0, 255),
        phonetic: phonetic.slice(0, 100),
        userNote: note ? note.slice(0, 500) : null,
        contextSentence: example ? example.slice(0, 500) : null,
        confidence: 1,
      });
    }

    if (overflowCount > 0) {
      warnings.push(
        `Tệp có hơn ${MAX_SPREADSHEET_ITEMS} từ hợp lệ; hệ thống đã lấy ${MAX_SPREADSHEET_ITEMS} từ đầu tiên để duyệt lưu (bỏ qua ${overflowCount} từ dư).`,
      );
    }

    return {
      suggestedTitle: suggestedTitle.trim().slice(0, 200) || 'Danh sách từ vựng nhập',
      warnings,
      items,
    };
  }

  async parseXlsx(buffer: Buffer, originalFilename: string): Promise<ParsedSpreadsheetVocab> {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException({
        code: 'CORRUPT_XLSX',
        message: 'Tệp Excel (.xlsx) bị hỏng hoặc không thể đọc.',
      });
    }

    const sheet = wb.worksheets[0];
    if (!sheet) {
      throw new BadRequestException({
        code: 'EMPTY_VOCAB_SPREADSHEET',
        message: 'Tệp Excel không có trang tính (worksheet) nào.',
      });
    }

    const rows: string[][] = [];
    const maxRow = Math.min(sheet.rowCount, MAX_SPREADSHEET_SCAN_ROWS + 1);
    for (let r = 1; r <= maxRow; r++) {
      const excelRow = sheet.getRow(r);
      const maxCol = Math.min(excelRow.cellCount, 12);
      const cells: string[] = [];
      for (let c = 1; c <= maxCol; c++) {
        cells.push(normalizeCellText(excelRow.getCell(c).value));
      }
      if (cells.some((c) => c.length > 0)) {
        rows.push(cells);
      }
    }

    const fallbackTitle = originalFilename.replace(/\.[^.]+$/, '');
    const title =
      sheet.name && sheet.name.toLowerCase() !== 'sheet1' ? sheet.name : fallbackTitle;
    return this.buildParsedResult(rows, title);
  }

  parseCsv(buffer: Buffer, originalFilename: string): ParsedSpreadsheetVocab {
    const text = buffer.toString('utf-8');
    const rows = parseCsvRows(text);
    const title = originalFilename.replace(/\.[^.]+$/, '');
    return this.buildParsedResult(rows, title);
  }
}
