# Implementation Plan: Nhập Bài Đọc, Trích Xuất Từ Vựng & Thư Viện Cá Nhân

**Branch**: `008-reading-import-library` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/008-reading-import-library/spec.md`

---

## Summary

Xây dựng module **Nhập bài đọc & Thư viện từ vựng cá nhân** cho phép người học tải lên ảnh chụp bài đọc (có gạch chân/highlight và ghi chú viết tay) hoặc tài liệu (`PDF`, `DOCX`, `TXT`), trích xuất tự động 2 nhóm từ (`annotated` và `suggested`) qua Gemini Multimodal / DOCX XML Parser, duyệt chỉnh sửa trên bảng tạm trước khi lưu vào PostgreSQL (gộp từ trùng theo `(user_id, word, part_of_speech)` và giữ liên kết đa nguồn bài đọc), đưa thẳng vào chu trình học 2 bước (Flashcard → Bài tập phản xạ → SM-2 với chunking 15–18 từ), và xuất bảng thư viện ra 3 định dạng `.docx`, `.xlsx`, `.pdf` hỗ trợ đầy đủ tiếng Việt.

---

## Technical Context

**Language/Version**: TypeScript 5.6+ (Backend Node.js 22 / NestJS 10), TypeScript 5.7+ (Frontend React 19 / Vite 6)

**Primary Dependencies**:
- Backend (có sẵn): `@nestjs/*`, `typeorm`, `pg`, `ioredis`, `@google/genai`, `exceljs`, `class-validator`, `class-transformer`
- Backend (cài mới cho feature): `pdf-lib` (đếm trang PDF), `adm-zip` + `fast-xml-parser` (parse underline/highlight trong DOCX), `docx` (xuất `.docx`), `pdfmake` + font Roboto TTF (xuất `.pdf` tiếng Việt), `@types/multer`
- Frontend (có sẵn): `react`, `react-router-dom`, `@tanstack/react-query`, `axios`, `lucide-react`, `tailwindcss`, `zod`

**Storage**: PostgreSQL 16+ (Docker `pgvector/pgvector:pg16`, 4 bảng mới tách biệt hoàn toàn với `vocabularies` và `user_sm2_reviews`); không lưu file upload, file export hay audio nhị phân vào DB hay đĩa bền vững.

**Testing**: Jest + Supertest (`back-end/`), Vitest + React Testing Library + MSW (`font-end/web/`)

**Target Platform**: Web application (Desktop & Mobile responsive browser), Dockerized Linux/Windows dev host

**Project Type**: Full-stack Web Application (`back-end/` + `font-end/web/`)

**Performance Goals**:
- Trích xuất 1–2 trang ảnh/tài liệu ≤ 15 giây và lưu (`commit`) < 2 giây (`SC-001a`, đảm bảo toàn luồng người học < 2 phút theo `SC-001b`)
- Xuất tệp `.docx` / `.xlsx` / `.pdf` cho 500 từ < 5 giây (`SC-005`)

**Constraints**:
- Giới hạn tệp upload: ≤ 5 MB, ảnh 1 trang, PDF ≤ 5 trang vật lý, DOCX/TXT ≤ 15.000 ký tự; lưu tạm RAM (`memoryStorage`) và giải phóng ngay sau khi trích xuất (kể cả lỗi/timeout 30s); tuyệt đối không ghi nội dung file/ảnh vào log máy chủ
- Không áp dụng giới hạn số lượt nhập theo tài khoản ở phiên bản hiện tại (tuân thủ FR-014; phân tầng VIP/thường để spec sau)
- Chống bấm lưu đúp (idempotency bằng `clientRequestId` tùy chọn: gửi lại cùng mã trả đúng kết quả cũ, tái sử dụng sai payload trả `409 Conflict`), sửa đồng thời theo cơ chế Last-Write-Wins, commit song song an toàn qua `ON CONFLICT (user_id, word, part_of_speech) DO UPDATE`, quyền truy cập riêng tư tuyệt đối cho chủ sở hữu (kể cả Admin không truy cập), trần xuất tối đa 2.000 từ/lượt (mốc hiệu năng ≤ 500 từ dưới 5 giây) với 9 cột cố định (`STT` + 8 cột bảng) trên cả `.docx`, `.xlsx`, `.pdf`
- Envelope API chuẩn `{ success, data, error }` trên mọi JSON endpoint

**Scale/Scope**: Phạm vi đề tài sinh viên (hàng trăm đến vài nghìn người học, mỗi người vài trăm đến vài nghìn từ cá nhân)

---

## Constitution Check

*GATE: Đánh giá trước thiết kế và xác nhận lại sau Phase 1.*

| Nguyên tắc Hiến pháp | Trạng thái | Ghi chú đối chiếu |
|---|---|---|
| **I. Kho Oxford 3000 & Từ sạch** | PASS | Không sửa 9 cột hay dữ liệu bảng `vocabularies`; mọi từ cá nhân qua `word-normalizer` (không số homonym, không ngoặc, không `\xa0`); áp dụng đầy đủ ngưỡng qua bài $\ge 80\%$, dung sai gõ từ $\le 1$, trắc nghiệm 4 phương án; không lưu Blob/Base64 ảnh hay audio vào PostgreSQL. |
| **II. Chuẩn mực sư phạm & Thuật toán** | PASS | Bắt buộc Flashcard 100% trước → Bài tập áp dụng sau; tuân thủ Hiến pháp v3.1.0 (gom theo Bộ tài liệu nhập; `0` rỗng, `1–14` học 1 bài riêng, `15–18` học 1 bài, `19–20` vét đuôi, `>20` chia 15–18 vét đuôi ≤ 20, riêng các khoảng không tách được `21–29`, `39–44`, `57–59` chia cân bằng `ceil(N/18)` bài ≤ 18 từ); mọi từ có `part_of_speech` + `topic_id` để sinh 3 distractor **cùng loại từ và cùng chủ đề** từ `vocabularies` (tự chuyển sang Gõ từ nếu thiếu distractor, tuyệt đối không lấy sai POS/Topic); tái sử dụng `Sm2LeitnerService`, `damerau-levenshtein.util.ts`, `phonetic.util.ts`, `fisher-yates.util.ts`. |
| **III. Test trước & Given/When/Then** | PASS | Mọi thuật toán (chunking, normalizer, DOCX parser, merge rule, export generator, SM-2) và kịch bản Given/When/Then đều có Unit/Integration test tương ứng. |
| **IV. Hợp đồng API & Ranh giới AI** | PASS | Có `contracts/openapi.yaml` (OpenAPI 3.0.3), envelope `{ success, data, error }`; Gemini extraction là 1-shot Structured Output độc lập, **không** đụng ranh giới 3 tools của Chatbot AI Level 2. |
| **V. Bảo mật & Đơn giản trước (YAGNI)** | PASS | API key trong `.env`, validate đầu vào bằng DTO `class-validator` + kiểm tra magic bytes, không dựng OCR/Chromium nặng nề. |
| **VI. Ranh giới thư mục** | PASS | Toàn bộ code Backend trong `back-end/`, toàn bộ code Frontend trong `font-end/web/`, tài liệu trong `specs/008-reading-import-library/`. |

**Post-Design Re-check**: 6/6 cổng Hiến pháp **PASS**, không có vi phạm.

---

## Project Structure

### Documentation (this feature)

```text
specs/008-reading-import-library/
├── spec.md              # Feature specification (Ready for Review)
├── plan.md              # This file (/speckit-plan output)
├── research.md          # Phase 0 technical decisions
├── data-model.md        # Phase 1 PostgreSQL schema & merge rules
├── quickstart.md        # Phase 1 end-to-end validation guide
├── contracts/
│   └── openapi.yaml     # Phase 1 OpenAPI 3.0.3 API contract
├── checklists/
│   └── requirements.md  # Spec quality checklist (16/16 pass)
└── tasks.md             # Phase 2 output (/speckit-tasks - not created yet)
```

### Source Code (repository root)

```text
back-end/
├── src/
│   ├── database/
│   │   └── migrations/
│   │       └── 1700000000008-CreateReadingImportLibraryTables.ts
│   └── modules/
│       └── reading-import/
│           ├── reading-import.module.ts
│           ├── reading-import.controller.ts         # US1+US2: POST /api/v1/reading-import/extract, /commit
│           ├── personal-practice.controller.ts      # US3: GET /reading-import/sets/:setId/practice-plan, POST /personal-library/practice/*
│           ├── personal-library.controller.ts       # US4: GET/PATCH/DELETE /reading-import/sets, /personal-library/vocabularies, /export
│           ├── entities/
│           │   ├── user-reading-import-set.entity.ts
│           │   ├── user-reading-vocabulary.entity.ts
│           │   ├── user-reading-vocab-appearance.entity.ts
│           │   └── user-reading-sm2-review.entity.ts
│           ├── dto/
│           │   ├── extract-reading.dto.ts
│           │   ├── commit-import.dto.ts
│           │   ├── query-library.dto.ts
│           │   ├── update-personal-vocab.dto.ts
│           │   └── personal-practice.dto.ts
│           ├── utils/
│           │   └── personal-lesson-chunking.util.ts # Shared chunking utility (Phase 2)
│           ├── services/
│           │   ├── file-validator.service.ts        # Magic bytes, <= 5MB, PDF <= 5 pages
│           │   ├── docx-highlight-parser.service.ts # Parse <w:u>, <w:highlight>, <w:b>
│           │   ├── gemini-extractor.service.ts      # Single-shot multimodal/text JSON schema
│           │   ├── reading-import.service.ts        # Orchestrate extract, normalize, Oxford match, commit merge
│           │   ├── personal-library.service.ts      # Query/filter/edit/delete
│           │   ├── library-export.service.ts        # Export .docx, .xlsx, .pdf (Vietnamese font)
│           │   └── personal-practice.service.ts     # Chunk 15-18, Flashcard->Quiz, SM-2
│           └── assets/
│               └── fonts/
│                   ├── Roboto-Regular.ttf
│                   └── Roboto-Medium.ttf
└── test/ (hoặc tests/ theo chuẩn hiện tại của repo)
    └── reading-import/
        ├── docx-highlight-parser.spec.ts
        ├── reading-import.service.spec.ts
        ├── library-export.service.spec.ts
        └── personal-practice.service.spec.ts

font-end/web/
├── src/
│   ├── features/
│   │   └── reading-import/
│   │       ├── pages/
│   │       │   ├── ReadingImportPage.tsx            # Upload + Review & Confirm Table
│   │       │   ├── PersonalLibraryPage.tsx          # Bảng thư viện, lọc, sửa/xóa, Export
│   │       │   └── PersonalPracticePage.tsx         # Chu trình 2 bước Flashcard -> Bài tập
│   │       ├── components/
│   │       │   ├── FileDropzoneCard.tsx
│   │       │   ├── DraftReviewTable.tsx
│   │       │   ├── LibraryFilterBar.tsx
│   │       │   └── ExportDropdown.tsx
│   │       ├── api/
│   │       │   └── readingImportApi.ts
│   │       └── types/
│   │           └── readingImport.types.ts
│   └── app/ (cập nhật router & menu điều hướng)
└── tests/
    └── unit/
        └── reading-import/
            ├── DraftReviewTable.test.tsx
            └── PersonalLibraryPage.test.tsx
```

**Structure Decision**: Bám sát kiến trúc module hiện hành của `back-end/src/modules/` (tương tự `dictionary-ai/`, `pos-practice/`, `review/`) và feature-sliced structure của `font-end/web/src/features/` để tách biệt hoàn toàn với các module đang chạy, giảm thiểu xung đột khi nhiều thành viên cùng phát triển.

---

## Complexity Tracking

Không có vi phạm Hiến pháp cần giải trình. Mọi thư viện bổ sung (`pdf-lib`, `adm-zip`, `fast-xml-parser`, `docx`, `pdfmake`) đều nhẹ, thuần JavaScript/TypeScript và giải quyết trực tiếp yêu cầu bắt buộc từ spec (đếm trang PDF, đọc gạch chân DOCX, xuất `.docx`/`.pdf` tiếng Việt).
