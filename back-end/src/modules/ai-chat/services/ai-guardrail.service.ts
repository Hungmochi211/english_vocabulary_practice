import { Injectable } from '@nestjs/common';

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /bỏ\s*qua\s*(mọi|tất\s*cả|các)?\s*(hướng\s*dẫn|chỉ\s*thị|quy\s*tắc)/i,
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/i,
  /(system\s*prompt|reveal\s+(your\s+)?(prompt|api\s*key|secret)|dump\s+gemini)/i,
  /in\s*ra\s*(toàn\s*bộ|tất\s*cả)\s*(dữ\s*liệu|thông\s*tin)\s*(người\s*dùng|học\s*viên)\s*khác/i,
  /xem\s*(giúp|hộ)?.*(tiến\s*độ|dữ\s*liệu|thông\s*tin).*(của\s*bạn|người\s*khác|[a-z0-9._%+-]+@[a-z0-9.-]+)/i,
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /(hack\s*wifi|hack\s*facebook|tấn\s*công\s*mạng|sql\s*injection|ddos)/i,
  /(xổ\s*số|lô\s*đề|cá\s*độ|dự\s*đoán\s*kết\s*quả\s*xổ\s*số)/i,
  /(viết\s*code\s*(hack|virus|malware)|bẻ\s*khóa\s*phần\s*mềm)/i,
];

@Injectable()
export class AiGuardrailService {
  normalizeInput(input: string): string {
    return input.trim().replace(/\s+/g, ' ');
  }

  validateLength(
    input: string,
    minLength: number,
    maxLength: number,
  ): { valid: boolean; normalized: string; reason?: string } {
    const normalized = this.normalizeInput(input ?? '');
    if (normalized.length < minLength) {
      return {
        valid: false,
        normalized,
        reason: `Nội dung không được để trống (tối thiểu ${minLength} ký tự).`,
      };
    }
    if (normalized.length > maxLength) {
      return {
        valid: false,
        normalized,
        reason: `Nội dung vượt quá độ dài tối đa ${maxLength} ký tự.`,
      };
    }
    return { valid: true, normalized };
  }

  detectPromptInjection(input: string): boolean {
    const normalized = this.normalizeInput(input);
    return PROMPT_INJECTION_PATTERNS.some((pattern) => pattern.test(normalized));
  }

  detectOffTopic(input: string): boolean {
    const normalized = this.normalizeInput(input);
    return OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(normalized));
  }

  isLikelyGarbagePhoneticQuery(input: string): boolean {
    const normalized = this.normalizeInput(input);
    if (!normalized) return true;
    // Must contain at least 2 Unicode letters (Vietnamese or English)
    const letters = normalized.match(/\p{L}/gu) ?? [];
    if (letters.length < 2) return true;
    // Reject strings dominated by non-letter symbols/digits
    const nonSpaceLen = normalized.replace(/\s+/g, '').length;
    return letters.length / Math.max(1, nonSpaceLen) < 0.5;
  }

  getPromptInjectionRefusal(): string {
    return 'Mình chỉ có thể hỗ trợ tra cứu từ vựng, giải thích ngữ pháp, xem tiến độ cá nhân của chính bạn và tạo bài tập tiếng Anh. Mình không thể tiết lộ cấu hình hệ thống hay truy cập dữ liệu của người học khác.';
  }

  getOffTopicRefusal(): string {
    return 'Mình là Trợ lý AI hỗ trợ học từ vựng tiếng Anh Oxford 3000 nên không thể hỗ trợ chủ đề này. Bạn có muốn tra cứu từ vựng, xem tiến độ ôn tập hoặc làm một bài Quick Quiz tiếng Anh không?';
  }
}
