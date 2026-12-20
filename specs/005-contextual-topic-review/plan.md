# Implementation Plan: Luyện Điền Từ Loại 4-POS Cloze & Trợ giảng AI (`005-contextual-topic-review`)

**Feature Directory**: `specs/005-contextual-topic-review`  
**Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md) · **Data Model**: [data-model.md](./data-model.md) · **Contract**: [contracts/openapi.yaml](./contracts/openapi.yaml)

---

## 1. Kiến trúc Tổng thể

- **Data Pipeline (`tools/`):** Script `tools/build_pos_cloze_dataset.mjs` parse `docs/quiz_254_four_pos_by_topic_level.md` thành `tools/pos_cloze_254.json` có kiểm định toàn vẹn 100% (254 họ từ, 1.016 dạng từ, 16 chủ đề, 84 homograph, 5 đầu câu, tự động suy luận `grammar_clue_tag` và `morphological_suffix`).
- **Database Layer (`back-end/src/database/`):**
  - Migration `1700000000005-CreatePosClozePracticeTables.ts` tạo 3 ENUMs mới và 5 bảng chuẩn 3NF, Composite FK 3 cột.
  - Seeder `pos-cloze.seeder.ts` (idempotent `ON CONFLICT DO UPDATE`) nạp toàn bộ 254 câu và tự động nối `vocabulary_id` cho 510 dạng `OX` theo `(LOWER(word), part_of_speech)` (ưu tiên khớp `cefr_level`).
- **Backend Module (`back-end/src/modules/pos-practice/`):**
  - `PosPracticeService`: Lọc câu hỏi và trả ma trận tổ hợp `combinations` trong `getFiltersOverview()`, chọn đề thông minh theo trạng thái trả lời mới nhất (`DISTINCT ON (question_id)` loại trừ câu đã làm đúng lại trong `weakness_drill`, phân tầng chống lặp `rankByRecencyWithShuffle` cho `standard`, `homograph_focus` và phần bù `weakness_drill`), xáo trộn 4 `word_family_forms` bằng `fisherYatesShuffle`, đóng băng `questions_snapshot`, chấm điểm bằng `selectedFormId`, cập nhật Streak khi đủ ngưỡng ngày (không ghi đè SM-2), tính **Ma trận Nhầm lẫn 4×4**.
  - `PosAiTutorService`: 3 trợ năng AI Đợt 1 (`getSocraticHint`, `explainMistake`, `getWordFamilyMap`) chạy single-shot structured JSON qua `AI_PROVIDER_PORT`, bảo vệ bằng `AiQuotaService` (rate-limit phút + chỉ trừ quota ngày khi miss cache & LLM thành công), cache Redis 30 ngày và hậu kiểm guardrail cấm lộ đáp án trong Socratic Hint.
- **Mở rộng Chatbot AI Level 2 (`back-end/src/modules/ai-chat/`):**
  - Giữ nguyên đúng 3 tools chuẩn Hiến pháp (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`):
    - `lookup_vocabulary`: Đính kèm `wordFamily` nếu từ tra cứu thuộc 254 họ từ.
    - `get_user_study_status`: Đính kèm `posPracticeSummary` (chỉ đọc theo `currentUserId`).
    - `generate_quick_quiz`: Hỗ trợ `quizMode: 'meaning' | 'pos_cloze'` (mặc định `'meaning'` giữ 100% tương thích ngược).

---

## 2. Constitution Check (v2.0.0)

| Điều khoản | Trạng thái | Ghi chú kiểm định |
| :--- | :---: | :--- |
| I. Không sửa 9 cột `vocabularies`, không nhét `+ext` vào `vocabularies` | PASS | Tách bảng `word_family_forms`, liên kết nullable `vocabulary_id` |
| I. Không lưu Blob/Base64 audio; cột `word` sạch 100% | PASS | Dùng `CHECK` cấm `CHR(160)` và `[0-9()]`, tái sử dụng `vocabularies.audio_url` |
| II. Xáo trộn phương án bằng Fisher-Yates | PASS | Gọi trực tiếp `fisherYatesShuffle` từ `algorithm/fisher-yates.util.ts` |
| III. Test tự động bao phủ Given/When/Then & Edge Cases | PASS | Viết Unit + Integration tests cho Seeder, Constraints, Service, AI Tutor, Chatbot Tools |
| IV. Hợp đồng OpenAPI + Response envelope `{ success, data, error }` | PASS | Đặc tả đầy đủ tại `contracts/openapi.yaml`, dùng global `TransformResponseInterceptor` |
| IV. Chatbot AI chỉ Level 2 với đúng 3 tools | PASS | Không thêm tool thứ 4; mọi lời gọi AI trợ giảng là single-shot JSON có Redis cache |
| V. DTO `class-validator` + không hardcode secret | PASS | Validate mọi tham số qua DTO; tái sử dụng `AI_PROVIDER_PORT` & `.env` |
| VI. Phân định ranh giới `back-end/`, `tools/`, `specs/` | PASS | Tách sạch theo từng thư mục |
