# Tasks: Luyện Điền Từ Loại 4-POS Cloze & Trợ giảng AI (`005-contextual-topic-review`)

## Phase 1 — Hồ sơ Spec Kit & Chuẩn hóa Dữ liệu (US1)
- [x] `T001` [US1] Tạo bộ tài liệu Spec Kit (`spec.md`, `data-model.md`, `plan.md`, `contracts/openapi.yaml`, `tasks.md`) trong `specs/005-contextual-topic-review/`
- [x] `T002` [US1] Viết script `tools/build_pos_cloze_dataset.mjs` chuyển `docs/quiz_254_four_pos_by_topic_level.md` → `tools/pos_cloze_254.json` kèm kiểm định 254/254 câu, 1.016/1.016 dạng từ, gán `grammar_clue_tag` và `morphological_suffix`

## Phase 2 — PostgreSQL Migration, Entities & Seeder (US1)
- [x] `T003` [US1] Tạo migration `back-end/src/database/migrations/1700000000005-CreatePosClozePracticeTables.ts` với 3 ENUMs và 5 bảng 3NF (Composite FK 3 cột + CHECK constraints)
- [x] `T004` [P] [US1] Tạo 5 TypeORM entities trong `back-end/src/modules/pos-practice/entities/` và đăng ký vào `back-end/src/config/database.config.ts`
- [x] `T005` [US1] Viết seeder idempotent `back-end/src/database/seeds/pos-cloze.seeder.ts` (map `vocabulary_id` cho 510 dạng `OX`, giữ `NULL` cho 506 dạng `+ext`) và script npm `seed:pos-cloze`

## Phase 3 — Backend Module `pos-practice` (US2)
- [x] `T006` [US2] Tạo DTOs có `class-validator` trong `back-end/src/modules/pos-practice/dto/`
- [x] `T007` [US2] Triển khai `PosPracticeService` (filters, startAttempt với `fisherYatesShuffle`, submitAttempt theo `selectedFormId`, tích hợp Streak không sửa SM-2, `getConfusionMatrix`, history)
- [x] `T008` [US2] Triển khai `PosAiTutorService` (3 trợ năng AI Đợt 1: Socratic Hint 2 nấc có guardrail chống lộ đáp án, Contrastive Mistake Diagnosis, Word Family Map — có Redis Cache 30 ngày + `AiQuotaService`)
- [x] `T009` [US2] Triển khai `PosPracticeController` & `PosPracticeModule`, đăng ký vào `AppModule`

## Phase 4 — Mở rộng đúng 3 Tools Chatbot AI Level 2 (US4)
- [x] `T010` [US4] Mở rộng `generate_quick_quiz` hỗ trợ `quizMode: 'meaning' | 'pos_cloze'`, `lookup_vocabulary` kèm `wordFamily`, `get_user_study_status` kèm `posPracticeSummary` trong `ai-tools.service.ts`, `ai-chat.service.ts`, `gemini.provider.ts`, `openrouter.provider.ts`

## Phase 5 — Kiểm thử Tự động & Xác minh Trên PostgreSQL Thật (US1..US4)
- [x] `T011` [P] [US2] Viết Unit Tests `back-end/tests/unit/pos-practice.service.spec.ts` (Fisher-Yates, 84 homograph, 5 capitalize, chấm bài, Ma trận nhầm lẫn 4×4)
- [x] `T012` [P] [US3] Viết Unit Tests `back-end/tests/unit/pos-ai-tutor.service.spec.ts` (Redis cache hit không trừ quota ngày, guardrail cấm lộ đáp án, fallback an toàn)
- [x] `T013` [P] [US4] Viết Unit Tests `back-end/tests/unit/ai-tools-pos-extension.spec.ts` xác minh 3 tools mở rộng & bảo toàn backward-compatibility
- [x] `T014` [US1] Chạy migration `005`, seed thật lên PostgreSQL Docker (`vocab-postgres`), xác minh ràng buộc SQL (Composite FK + CHECK) + idempotency + toàn bộ test suite & TypeScript build

## Phase 6 — Cải thiện Chất lượng Chọn Đề & Kiểm tra Tổ hợp Bộ lọc trên Hub (US2-AS5..AS7)
- [x] `T015` [US2] Cập nhật `spec.md`, `contracts/openapi.yaml`, `tasks.md` cho 3 cải thiện (`weakness_drill` trừ câu đã làm đúng lại, phân tầng chống lặp cho `standard`/`homograph_focus`, và `combinations` trên `/pos-practice/filters`)
- [x] `T016` [P] [US2] Viết Unit Tests trong `back-end/tests/unit/pos-practice.service.spec.ts` cho `weakness_drill` (loại câu đã sửa đúng), chống lặp giữa các phiên liên tiếp, và `getFiltersOverview().combinations`
- [x] `T017` [US2] Cập nhật `PosPracticeService` (`getFiltersOverview` trả `combinations`, `startAttempt` dùng trạng thái lần trả lời mới nhất `DISTINCT ON` + phân tầng chống lặp `rankByRecencyWithShuffle`)
- [x] `T018` [US2] Cập nhật `posPractice.api.ts` và `PosClozePracticePage.tsx` đếm tức thì số câu khớp tổ hợp 4 bộ lọc trên Hub, khóa nút Bắt đầu khi 0 câu kèm nút Đặt lại bộ lọc, và cập nhật integration test `font-end/web/tests/integration/pos-cloze-practice.test.tsx`
- [x] `T019` [US2] Chạy toàn bộ test suite & build kiểm chứng ở cả `back-end/` và `font-end/web/`
