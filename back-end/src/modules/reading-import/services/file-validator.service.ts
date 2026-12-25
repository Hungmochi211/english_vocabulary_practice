import { BadRequestException, Injectable } from '@nestjs/common';
import AdmZip from 'adm-zip';
import { PDFDocument } from 'pdf-lib';
import { ReadingSourceType } from '../entities/user-reading-import-set.entity';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_PAGES = 5;
export const MAX_TEXT_CHARS = 15_000;

export interface ValidatedUpload {
  sourceType: ReadingSourceType;
  mimeType: string;
  originalFilename: string;
  pageCount: number;
  charCount?: number;
}

function getExt(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : '';
}

function isJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function isPng(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

function isWebp(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isPdf(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function isZip(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

@Injectable()
export class FileValidatorService {
  async validate(buffer: Buffer, originalFilename: string): Promise<ValidatedUpload> {
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_FILE',
        message: 'Tệp tải lên rỗng. Vui lòng chọn ảnh hoặc tài liệu hợp lệ.',
      });
    }

    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Dung lượng tệp vượt quá giới hạn tối đa 5 MB.',
      });
    }

    const safeName = (originalFilename || 'upload').trim();
    const ext = getExt(safeName);

    if (ext === 'jpg' || ext === 'jpeg') {
      if (!isJpeg(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng ảnh JPG/JPEG.',
        });
      }
      return { sourceType: 'image', mimeType: 'image/jpeg', originalFilename: safeName, pageCount: 1 };
    }

    if (ext === 'png') {
      if (!isPng(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng ảnh PNG.',
        });
      }
      return { sourceType: 'image', mimeType: 'image/png', originalFilename: safeName, pageCount: 1 };
    }

    if (ext === 'webp') {
      if (!isWebp(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng ảnh WEBP.',
        });
      }
      return { sourceType: 'image', mimeType: 'image/webp', originalFilename: safeName, pageCount: 1 };
    }

    if (ext === 'pdf') {
      if (!isPdf(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng PDF.',
        });
      }
      let pageCount = 0;
      try {
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
        pageCount = pdfDoc.getPageCount();
      } catch {
        throw new BadRequestException({
          code: 'CORRUPT_PDF',
          message: 'Tệp PDF bị hỏng hoặc có mật khẩu bảo vệ nên không thể đọc.',
        });
      }
      if (pageCount < 1 || pageCount > MAX_PDF_PAGES) {
        throw new BadRequestException({
          code: 'PDF_PAGE_LIMIT_EXCEEDED',
          message: `Tệp PDF vượt quá giới hạn tối đa ${MAX_PDF_PAGES} trang (hiện có ${pageCount} trang).`,
        });
      }
      return { sourceType: 'pdf', mimeType: 'application/pdf', originalFilename: safeName, pageCount };
    }

    if (ext === 'docx') {
      if (!isZip(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng DOCX hợp lệ.',
        });
      }
      let charCount = 0;
      try {
        const zip = new AdmZip(buffer);
        const docEntry = zip.getEntry('word/document.xml');
        if (!docEntry) {
          throw new Error('Missing word/document.xml');
        }
        const xmlText = docEntry.getData().toString('utf-8');
        const plain = xmlText
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        charCount = plain.length;
      } catch {
        throw new BadRequestException({
          code: 'CORRUPT_DOCX',
          message: 'Tệp DOCX bị hỏng hoặc không có nội dung văn bản hợp lệ.',
        });
      }
      if (charCount > MAX_TEXT_CHARS) {
        throw new BadRequestException({
          code: 'DOCX_LENGTH_EXCEEDED',
          message: `Nội dung tệp DOCX vượt quá giới hạn tối đa ${MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự (tương đương 5 trang).`,
        });
      }
      return {
        sourceType: 'docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        originalFilename: safeName,
        pageCount: Math.max(1, Math.ceil(charCount / 3000)),
        charCount,
      };
    }

    if (ext === 'txt') {
      if (buffer.includes(0x00)) {
        throw new BadRequestException({
          code: 'INVALID_TEXT_FILE',
          message: 'Tệp TXT chứa dữ liệu nhị phân không hợp lệ.',
        });
      }
      const text = buffer.toString('utf-8').replace(/\u00A0/g, ' ').trim();
      if (!text) {
        throw new BadRequestException({
          code: 'EMPTY_TEXT_FILE',
          message: 'Tệp TXT không có nội dung văn bản.',
        });
      }
      if (text.length > MAX_TEXT_CHARS) {
        throw new BadRequestException({
          code: 'TXT_LENGTH_EXCEEDED',
          message: `Nội dung tệp TXT vượt quá giới hạn tối đa ${MAX_TEXT_CHARS.toLocaleString('vi-VN')} ký tự (tương đương 5 trang).`,
        });
      }
      return {
        sourceType: 'txt',
        mimeType: 'text/plain',
        originalFilename: safeName,
        pageCount: Math.max(1, Math.ceil(text.length / 3000)),
        charCount: text.length,
      };
    }

    if (ext === 'xlsx') {
      if (!isZip(buffer)) {
        throw new BadRequestException({
          code: 'INVALID_FILE_SIGNATURE',
          message: 'Nội dung tệp không khớp định dạng Excel (.xlsx) hợp lệ.',
        });
      }
      try {
        const zip = new AdmZip(buffer);
        const workbookEntry = zip.getEntry('xl/workbook.xml');
        if (!workbookEntry) {
          throw new Error('Missing xl/workbook.xml');
        }
      } catch {
        throw new BadRequestException({
          code: 'CORRUPT_XLSX',
          message: 'Tệp Excel (.xlsx) bị hỏng hoặc thiếu dữ liệu trang tính hợp lệ.',
        });
      }
      return {
        sourceType: 'xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        originalFilename: safeName,
        pageCount: 1,
      };
    }

    if (ext === 'csv') {
      if (buffer.includes(0x00)) {
        throw new BadRequestException({
          code: 'INVALID_CSV_FILE',
          message: 'Tệp CSV chứa dữ liệu nhị phân không hợp lệ.',
        });
      }
      const text = buffer.toString('utf-8').replace(/^\uFEFF/, '').replace(/\u00A0/g, ' ').trim();
      if (!text) {
        throw new BadRequestException({
          code: 'EMPTY_CSV_FILE',
          message: 'Tệp CSV không có dữ liệu từ vựng.',
        });
      }
      return {
        sourceType: 'csv',
        mimeType: 'text/csv',
        originalFilename: safeName,
        pageCount: 1,
        charCount: text.length,
      };
    }

    throw new BadRequestException({
      code: 'UNSUPPORTED_FILE_TYPE',
      message: 'Định dạng tệp chưa được hỗ trợ. Vui lòng dùng JPG, PNG, WEBP, PDF, DOCX, TXT, XLSX hoặc CSV.',
    });
  }
}
