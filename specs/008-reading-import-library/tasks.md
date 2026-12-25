---

description: "Actionable, dependency-ordered task list for feature 008-reading-import-library"
---

# Tasks: Nhập Bài Đọc, Trích Xuất Từ Vựng & Thư Viện Cá Nhân (`008-reading-import-library`)

**Input**: Design documents from `specs/008-reading-import-library/`  
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/openapi.yaml`, `quickstart.md`, `constitution.md` (v3.1.0)

**Tests**: Bắt buộc theo Hiến pháp Nguyên tắc III (TDD Red → Green → Refactor; mỗi kịch bản Given/When/Then và mỗi thuật toán có test tự động tương ứng).

**Organization**: Các task được nhóm theo User Story theo thứ tự ưu tiên (`US1` P1 → `US2` P1 → `US3` P2 → `US4` P2) để triển khai và kiểm thử độc lập từng lát cắt.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa xong)
- **[Story]**: Nhãn User Story (`[US1]`, `[US2]`, `[US3]`, `[US4]`), chỉ gắn trong các phase User Story
- Mọi task ghi rõ đường dẫn file cụ thể trong `back-end/` hoặc `font-end/web/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Cài đặt thư viện phụ thuộc, font tiếng Việt nhúng PDF và khung thư mục module.

- [x] T001 Install backend dependencies (`pdf-lib`, `adm-zip`, `fast-xml-parser`, `docx`, `pdfmake`, `@types/multer`, `@types/adm-zip`, `@types/pdfmake`) in `back-end/package.json`
- [x] T002 [P] Bundle Vietnamese TrueType fonts (`Roboto-Regular.ttf`, `Roboto-Medium.ttf`) in `back-end/src/modules/reading-import/assets/fonts/` for PDF export
- [x] T003 [P] Create backend module scaffold directories (`entities/`, `dto/`, `services/`, `utils/`) under `back-end/src/modules/reading-import/` and frontend feature scaffold directories (`pages/`, `components/`, `api/`, `types/`) under `font-end/web/src/features/reading-import/`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Hạ tầng cơ sở dữ liệu (4 bảng PostgreSQL + Migration), TypeORM Entities, kiểu dữ liệu dùng chung và đăng ký Module NestJS / Frontend API client.

**⚠️ CRITICAL**: Phải hoàn thành Phase 2 trước khi bắt đầu bất kỳ User Story nào.

- [x] T004 Create TypeORM migration `back-end/src/database/migrations/1700000000008-CreateReadingImportLibraryTables.ts` creating 4 tables (`user_reading_import_sets` with `source_title VARCHAR(200)`, `source_type CHECK IN ('image','pdf','docx','txt')`, `original_filename VARCHAR(255) NULL`, `saved_word_count INT DEFAULT 0`, `client_request_id UUID NULL`, `request_payload_hash VARCHAR(64) NULL`, partial unique index `uq_reading_sets_client_req (user_id, client_request_id) WHERE client_request_id IS NOT NULL`; `user_reading_vocabularies` with `word VARCHAR(100)`, `part_of_speech VARCHAR(30)`, `topic_id INT NOT NULL FK -> topics(id) ON DELETE RESTRICT`, `phonetic VARCHAR(100) DEFAULT ''`, `vietnamese_meaning VARCHAR(255)`, `user_note TEXT NULL`, `latest_context_sentence TEXT NULL`, `oxford_vocabulary_id INT NULL FK -> vocabularies(id) ON DELETE SET NULL`, `audio_url VARCHAR(500) NULL`, unique `uq_user_reading_vocab (user_id, word, part_of_speech)`; `user_reading_vocab_appearances` with `origin CHECK IN ('annotated','suggested')`, `context_sentence TEXT NULL`, `source_note TEXT NULL`, unique `uq_reading_vocab_appearance (user_reading_vocab_id, import_set_id)`; `user_reading_sm2_reviews` with `easiness_factor DECIMAL(4,2) DEFAULT 2.50`, `repetitions INT DEFAULT 0`, `interval_days INT DEFAULT 0`, `next_review_date DATE DEFAULT CURRENT_DATE`, `leitner_box SMALLINT DEFAULT 1 CHECK (1..5)`, `last_quality_rating SMALLINT NULL CHECK (0..5)`, `last_reviewed_at TIMESTAMPTZ NULL`) without altering `vocabularies` or `user_sm2_reviews`
- [x] T005 [P] Create TypeORM entity `UserReadingImportSet` in `back-end/src/modules/reading-import/entities/user-reading-import-set.entity.ts`
- [x] T006 [P] Create TypeORM entity `UserReadingVocabulary` in `back-end/src/modules/reading-import/entities/user-reading-vocabulary.entity.ts`
- [x] T007 [P] Create TypeORM entity `UserReadingVocabAppearance` in `back-end/src/modules/reading-import/entities/user-reading-vocab-appearance.entity.ts`
- [x] T008 [P] Create TypeORM entity `UserReadingSm2Review` in `back-end/src/modules/reading-import/entities/user-reading-sm2-review.entity.ts`
- [x] T009 [P] Write unit tests for shared `chunkPersonalLessonIds` utility covering all boundaries (`N = 0, 1, 5, 14, 15, 18, 19, 20, 21 [11+10], 25 [13+12], 29 [15+14], 30 [15+15], 35 [18+17], 37 [18+19], 38 [18+20], 39 [13+13+13], 45 [15+15+15], 56 [18+18+20], 57 [15+14+14+14], 60`) in `back-end/tests/unit/personal-lesson-chunking.util.spec.ts`
- [x] T010 Implement shared `chunkPersonalLessonIds` utility per Constitution v3.1.0 (used by both Phase 4 `commitImport` and Phase 5 `PersonalPracticeService`) in `back-end/src/modules/reading-import/utils/personal-lesson-chunking.util.ts`
- [x] T011 Scaffold empty NestJS controller stubs (`reading-import.controller.ts`, `personal-practice.controller.ts`, `personal-library.controller.ts`), register `ReadingImportModule` in `back-end/src/modules/reading-import/reading-import.module.ts`, and wire it into `back-end/src/app.module.ts` (importing `AlgorithmModule`, `Vocabulary`, `Topic`, all 4 new entities, and registering all 3 controller stubs so Phase 2 compiles cleanly and Phase 5/6 stay file-isolated)
- [x] T012 [P] Define shared frontend TypeScript interfaces matching `contracts/openapi.yaml` (`DraftVocabularyItem`, `CommitImportRequest`, `PersonalVocabularyRow`, `ReadingImportSetSummary`, `PracticeSessionPayload`) in `font-end/web/src/features/reading-import/types/readingImport.types.ts`
- [x] T013 [P] Create frontend API client wrapper using existing Axios instance in `font-end/web/src/features/reading-import/api/readingImportApi.ts`

**Checkpoint**: Migration chạy sạch trên PostgreSQL 16+, 4 entities + module đã nối, sẵn sàng triển khai độc lập từng User Story.

---

## Phase 3: User Story 1 - Nhập bài đọc & Trích xuất từ vựng (Priority: P1) 🎯 MVP

**Goal**: Cho phép người học tải ảnh (`JPG/PNG/WEBP`), `PDF`, `DOCX`, `TXT` (≤ 5 MB, ảnh 1 trang, PDF ≤ 5 trang, DOCX/TXT ≤ 15.000 ký tự) để trích xuất tách biệt nhóm `annotated` (tự gạch + ghi chú viết tay) và `suggested` (tối đa 20 từ), chuẩn hóa từ sạch, ưu tiên `annotated > suggested`, đối chiếu Oxford 3000, cảnh báo `confidence < 0.75`, và giải phóng RAM ngay sau khi xong.

**Independent Test**: Tải lên ảnh chụp có gạch chân/ghi chú, file DOCX có `<w:u>`/`<w:highlight>`, và file TXT thuần; xác nhận response trả đúng 2 nhóm từ sạch, khớp Oxford 3000 khi có, đánh dấu `lowConfidenceWarning` khi `confidence < 0.75`, từ chối file lỗi/vượt giới hạn, và không ghi nội dung file vào DB hay log.

### Tests for User Story 1 (TDD — viết trước & chạy đỏ) ⚠️

- [x] T014 [P] [US1] Write unit tests for `FileValidatorService` (magic bytes for JPG/PNG/WEBP/PDF/DOCX/TXT, reject >5MB, reject PDF >5 pages, reject DOCX/TXT >15,000 chars, reject corrupt/spoofed files) in `back-end/tests/unit/reading-import-file-validator.spec.ts`
- [x] T015 [P] [US1] Write unit tests for `DocxHighlightParserService` (extract `<w:u>`, `<w:highlight>`, `<w:b>` terms with surrounding context sentence, ignore embedded images) in `back-end/tests/unit/docx-highlight-parser.spec.ts`
- [x] T016 [P] [US1] Write unit tests for extraction normalization, `annotated > suggested` dedupe precedence, multiword normalization (`give up`, `well-known`), Oxford 3000 matching, meaning precedence (AI contextual vs Oxford default), `confidence < 0.75` flag, and partial extraction warnings in `back-end/tests/unit/reading-import-extract.spec.ts`
- [x] T017 [P] [US1] Write integration test for `POST /api/v1/reading-import/extract` (401 unauthenticated, 400 invalid/oversized, 200 mocked Gemini multimodal/text response, 503 timeout 30s/provider error, zero raw-file logging) in `back-end/tests/integration/reading-import-extract.e2e-spec.ts`

### Implementation for User Story 1

- [x] T018 [P] [US1] Create `ExtractReadingDto` (`targetLevel` enum `A1|A2|B1|B2` default `B1`) in `back-end/src/modules/reading-import/dto/extract-reading.dto.ts`
- [x] T019 [P] [US1] Implement `FileValidatorService` (magic-byte sniffing, 5 MB limit, `pdf-lib` page count ≤ 5, DOCX/TXT ≤ 15,000 chars) in `back-end/src/modules/reading-import/services/file-validator.service.ts`
- [x] T020 [P] [US1] Implement `DocxHighlightParserService` (`adm-zip` + `fast-xml-parser` reading `word/document.xml` for `<w:u>`, `<w:highlight>`, `<w:b>` and extracting context sentences) in `back-end/src/modules/reading-import/services/docx-highlight-parser.service.ts`
- [x] T021 [US1] Implement `GeminiExtractorService` (single-shot `@google/genai` JSON schema for multimodal image/PDF and text-only DOCX/TXT assigning valid `topicCode` from 16 standard topics for OOV words, 30s `AbortSignal.timeout(30_000)`, max 20 suggested words, `warnings` for blurry pages, zero raw content in logs) in `back-end/src/modules/reading-import/services/gemini-extractor.service.ts`
- [x] T022 [US1] Implement `extractFromUpload` orchestration in `back-end/src/modules/reading-import/services/reading-import.service.ts` (validate → branch extract → clean word & multiword normalize → dedupe with `annotated > suggested` → batch match `vocabularies` Oxford 3000 & resolve `topicId` from Oxford match or 16 standard topics → flag `confidence < 0.75` → check `alreadyInLibrary` → clear buffer in `finally`)
- [x] T023 [US1] Implement `POST /api/v1/reading-import/extract` endpoint with Multer `memoryStorage` (5 MB limit) and JWT auth guard (no per-user rate limit per FR-014) inside the Phase 2 stub `back-end/src/modules/reading-import/reading-import.controller.ts`
- [x] T024 [P] [US1] Implement `FileDropzoneCard` component (file picker/drag-drop for JPG/PNG/WEBP/PDF/DOCX/TXT, target CEFR selector, Vietnamese validation/loading/error states, responsive layout) in `font-end/web/src/features/reading-import/components/FileDropzoneCard.tsx`

**Checkpoint**: User Story 1 hoạt động độc lập — upload ảnh/PDF/DOCX/TXT trả về bảng xem trước JSON chuẩn xác.

---

## Phase 4: User Story 2 - Duyệt, Chỉnh sửa & Lưu vào Thư viện Cá nhân (Priority: P1) 🎯 MVP

**Goal**: Hiển thị bảng xem trước (mặc định tick sẵn "Từ bạn đánh dấu", bỏ tick "Từ gợi ý thêm"), cho sửa từ/nghĩa/ghi chú, chặn lưu khi chọn 0 từ (tối đa 100 từ/lượt), gộp từ trùng theo `(user_id, word, part_of_speech)` giữ nguyên nghĩa cũ & SM-2 hiện có, tách riêng khi khác POS, chống bấm lưu đúp qua `clientRequestId` (`409 Conflict` nếu tái sử dụng sai payload), trả kết quả chia bài dùng chung từ Phase 2 (`chunkPersonalLessonIds`), và tạo bản ghi SM-2 trạng thái `new` cho từ mới.

**Independent Test**: Duyệt danh sách nháp (sửa ghi chú 1 từ, bỏ tick 1 từ, tick thêm 1 từ gợi ý), bấm lưu vào bộ 1 rồi nhập tiếp bộ 2 có từ trùng POS và từ khác POS; xác nhận gộp đúng 1 bản ghi cho từ trùng POS (nối `user_note`, giữ nghĩa cũ, thêm appearance), tách 2 bản ghi cho từ khác POS, và gửi lại `clientRequestId` trả đúng kết quả cũ.

### Tests for User Story 2 (TDD — viết trước & chạy đỏ) ⚠️

- [x] T025 [P] [US2] Write unit tests for commit merge logic (same `(word, pos)` merges note & appends appearance while keeping existing meaning & SM-2; different `pos` creates separate row; canonical SHA-256 `request_payload_hash` check on `clientRequestId` replay returns previous `importSetId` on hash match and throws 409 Conflict on hash mismatch; 0 items or >100 items rejected; Oxford 3000 untouched) in `back-end/tests/unit/reading-import-commit.spec.ts`
- [x] T026 [P] [US2] Write integration test for `POST /api/v1/reading-import/commit` (transaction `ON CONFLICT` concurrency safety, `201` created/merged counts + lesson chunks via `chunkPersonalLessonIds`, `400` validation, `409` idempotency conflict) in `back-end/tests/integration/reading-import-commit.e2e-spec.ts`
- [x] T027 [P] [US2] Write frontend unit test for `DraftReviewTable` (default selection states, low-confidence yellow highlight, inline edit, disabled save button when 0 selected, cancel discards client-side draft) in `font-end/web/tests/unit/reading-import/DraftReviewTable.test.tsx`

### Implementation for User Story 2

- [x] T028 [P] [US2] Create `CommitImportDto` & `CommitVocabularyItemDto` (`clientRequestId` optional UUID, `sourceTitle` 1..200, `sourceType` enum, `items` 1..100, clean word regex `/^[a-z]+(?:[-' ][a-z]+)*$/`, `partOfSpeech` in `VALID_PARTS_OF_SPEECH`, `topicId` positive integer, `vietnameseMeaning` ≤ 255, `audioUrl` ≤ 500) in `back-end/src/modules/reading-import/dto/commit-import.dto.ts`
- [x] T029 [US2] Implement `commitImport` transactional service method in `back-end/src/modules/reading-import/services/reading-import.service.ts` (compute canonical SHA-256 `request_payload_hash`, check `(user_id, client_request_id)` returning existing result on hash match or throwing `409 Conflict` on hash mismatch, `ON CONFLICT (user_id, word, part_of_speech) DO UPDATE`, note append without overwriting `vietnamese_meaning`, `user_reading_vocab_appearances` insert, `user_reading_sm2_reviews` init `new` for newly created rows only, compute `lessonChunks` via Phase 2 `chunkPersonalLessonIds`)
- [x] T030 [US2] Implement `POST /api/v1/reading-import/commit` endpoint in `back-end/src/modules/reading-import/reading-import.controller.ts`
- [x] T031 [P] [US2] Implement `DraftReviewTable` component (2 tabs/sections: "Từ bạn đánh dấu" checked by default & "Từ gợi ý thêm" unchecked by default, `lowConfidenceWarning` badge, inline edit for word/meaning/note, `sourceTitle` input, disable Save at 0 selected, keyboard Tab/Enter support) in `font-end/web/src/features/reading-import/components/DraftReviewTable.tsx`
- [x] T032 [US2] Implement `ReadingImportPage` orchestrating Upload → Draft Review (client-side state only + UUID `clientRequestId` per preview) → Commit → Success summary (with "Học ngay" and "Mở Thư viện Cá nhân" CTAs gated as disabled/coming-soon until Phase 5/6 routes are wired in T049 so MVP has zero dead links) in `font-end/web/src/features/reading-import/pages/ReadingImportPage.tsx` and wire the MVP route `/reading-import` in `font-end/web/src/App.tsx` so Phase 4 MVP is immediately runnable end-to-end

**Checkpoint**: MVP (US1 + US2) hoàn chỉnh — người học có thể tải bài đọc, duyệt sửa và lưu sạch vào thư viện cá nhân.

---

## Phase 5: User Story 3 - Đưa bộ từ đã nhập vào Chu trình Học & Bài tập SM-2 (Priority: P2)

**Goal**: Chia nhóm bài học dùng chung `chunkPersonalLessonIds` (Phase 2) theo đúng Hiến pháp v3.1.0, ép chu trình 2 bước Flashcard (xem đủ 100% thẻ, loa `audioUrl` hoặc Web Speech API chỉ để nghe tham khảo trên Flashcard) → Bài tập áp dụng (Gõ từ Damerau-Levenshtein ≤ 1, Trắc nghiệm 4 phương án chặt chẽ **cùng loại từ và cùng chủ đề** từ Oxford 3000 + Fisher-Yates hoặc tự chuyển sang Gõ từ nếu thiếu distractor, Nghe chép Soundex **chỉ** cho từ có `audioUrl` chuẩn — từ thiếu `audioUrl` chuyển sang Gõ từ/Trắc nghiệm), tính điểm qua bài đạt ngưỡng **$\ge 80\%$** (`exact` + `near_match` tính là đúng), cập nhật SM-2 + 5 Hộp Leitner, và bỏ qua an toàn (`skipped: true, skipReason: "word_deleted"`) nếu từ bị xóa giữa phiên.

**Independent Test**: Mở bộ từ 5 từ (1 bài ngoại lệ), bộ 16 từ (1 bài chuẩn kiểm tra khóa Flashcard 100% trước bài tập và ngưỡng qua bài `12/16 = 75%` chưa đạt vs `13/16 = 81.25%` đạt), bộ 25 từ (2 bài cân bằng 13 + 12) và bộ 35 từ (2 bài 18 + 17); gõ lệch 1 ký tự nhận "Gần đúng" (`countsAsCorrect: true`), chọn trắc nghiệm 4 phương án cùng loại từ & cùng chủ đề, nộp đáp án xác nhận cập nhật SM-2/Leitner, và kiểm tra nộp đáp án cho từ đã xóa trả `skipped: true` (loại khỏi mẫu số chấm điểm).

### Tests for User Story 3 (TDD — viết trước & chạy đỏ) ⚠️

- [x] T033 [P] [US3] Write unit tests for `PersonalPracticeService` covering strict same-POS & same-topic distractor selection (+ fallback to typing when <3 valid distractors, never cross-POS/cross-topic) + Fisher-Yates, missing-audio dictation fallback (no TTS for dictation), typing Damerau-Levenshtein near-match (`countsAsCorrect: true`), passing threshold evaluation helper (`79/100 = 79%` fail, `4/5 = 80%` pass, `12/16 = 75%` fail, `13/16 = 81.25%` pass, deleted-word skipped items excluded from denominator, and `0/0` all-skipped safe termination), SM-2 update, and deleted-word `skipped: true` response in `back-end/tests/unit/personal-practice.service.spec.ts`
- [x] T034 [P] [US3] Write integration test for `GET /api/v1/reading-import/sets/:setId/practice-plan`, `POST /api/v1/personal-library/practice/session`, and `POST /api/v1/personal-library/practice/submit` (owner-only 403/404, 200 session with `passingThresholdPercent: 80` & strict same-POS/same-topic MCQ grading, `countsAsCorrect`, SM-2 persistence) in `back-end/tests/integration/personal-practice.e2e-spec.ts`
- [x] T035 [P] [US3] Write frontend unit test for `PersonalPracticePage` verifying the 2-step pedagogical gate (Application exercises remain locked until 100% of flashcards in the current chunk are viewed/flipped, keyboard Space/Click flip, near-match feedback, lesson pass ≥ 80% vs retry < 80% summary screen excluding skipped deleted words from denominator, all-skipped empty-session notice, and deleted-word skip notice) in `font-end/web/tests/unit/reading-import/PersonalPracticePage.test.tsx`

### Implementation for User Story 3

- [x] T036 [P] [US3] Create `CreatePracticeSessionDto` and `SubmitPracticeAnswerDto` in `back-end/src/modules/reading-import/dto/personal-practice.dto.ts`
- [x] T037 [US3] Implement `PersonalPracticeService` in `back-end/src/modules/reading-import/services/personal-practice.service.ts` (use Phase 2 `chunkPersonalLessonIds` grouped by import set, return `passingThresholdPercent: 80`, strict 4-choice distractors matching BOTH `part_of_speech` AND `topic_id` from `vocabularies` + `fisherYatesShuffle` or fallback to typing when <3 valid distractors, dictation restricted strictly to words with `audioUrl` with missing-audio fallback to typing/MCQ, grading via `damerau-levenshtein.util.ts` & `phonetic.util.ts` returning `countsAsCorrect`, pure passing-score helper excluding skipped items & handling 0 valid items safely, SM-2 update via `Sm2LeitnerService`, graceful `skipped: true, skipReason: 'word_deleted'` if vocab deleted mid-session)
- [x] T038 [US3] Implement `PersonalPracticeController` endpoints (`GET /api/v1/reading-import/sets/:setId/practice-plan`, `POST /api/v1/personal-library/practice/session`, and `POST /api/v1/personal-library/practice/submit` with strict owner check `user_id = req.user.id`) inside the Phase 2 stub `back-end/src/modules/reading-import/personal-practice.controller.ts`
- [x] T039 [US3] Implement `PersonalPracticePage` (2-stage flow: Flashcard stage displaying `word`, `phonetic`, `vietnameseMeaning`, `userNote`, `contextSentence`, `audioUrl` or optional browser TTS reference button + Space/Click flip, unlocking Application stage only after 100% cards viewed; Application stage with Typing/MCQ/Dictation, near-match feedback, deleted-word notice excluding skipped items from denominator & safe termination if 0 valid items remain, and completion summary enforcing ≥ 80% pass threshold with retry CTA when < 80%) in `font-end/web/src/features/reading-import/pages/PersonalPracticePage.tsx`

**Checkpoint**: User Story 3 hoạt động độc lập — bộ từ cá nhân học được đầy đủ theo chuẩn sư phạm và cập nhật SM-2.

---

## Phase 6: User Story 4 - Quản lý Thư viện Bảng Cá nhân & Xuất `.docx`, `.xlsx`, `.pdf` (Priority: P2)

**Goal**: Cung cấp bảng Thư viện Cá nhân (8 cột dữ liệu, tìm kiếm, lọc theo bộ bài đọc / nguồn gốc / trạng thái ôn tập, sửa Last-Write-Wins, xóa từ cascade nguồn & SM-2, đổi tên/xóa Bộ tài liệu chỉ gỡ liên kết nguồn), bảo vệ riêng tư tuyệt đối (kể cả Admin bị chặn 403/404), và xuất đồng nhất 9 cột (`STT` + 8 cột bảng) ra `.docx`, `.xlsx`, `.pdf` tiếng Việt (chặn 0 từ, trần 2.000 từ, toàn luồng lọc + xuất ≤ 500 từ < 5 giây, không lưu file trên server).

**Independent Test**: Mở Thư viện Cá nhân, lọc theo 1 bài đọc, sửa ghi chú 1 từ, đổi tên bộ tài liệu, xóa 1 bộ tài liệu xác nhận từ cá nhân vẫn còn, xuất đủ 3 định dạng `.docx`, `.xlsx`, `.pdf` kiểm tra đúng 9 cột và chữ tiếng Việt rõ nét, đo thời gian lọc + xuất 500 từ < 5 giây, và kiểm tra Admin/user khác gọi API bị từ chối.

### Tests for User Story 4 (TDD — viết trước & chạy đỏ) ⚠️

- [x] T040 [P] [US4] Write unit tests for `LibraryExportService` (`.xlsx`, `.docx`, `.pdf` binary generation with Vietnamese diacritics, exact 9 columns in order, reject 0 rows with 400, reject >2,000 rows with 400) in `back-end/tests/unit/library-export.service.spec.ts`
- [x] T041 [P] [US4] Write integration test for `GET /api/v1/reading-import/sets`, `PATCH /api/v1/reading-import/sets/:setId`, `DELETE /api/v1/reading-import/sets/:setId`, `GET /api/v1/personal-library/vocabularies`, `PATCH /api/v1/personal-library/vocabularies/:id`, `DELETE /api/v1/personal-library/vocabularies/:id`, and `GET /api/v1/personal-library/export?format=docx|xlsx|pdf` (owner isolation including Admin denied access, Last-Write-Wins PATCH, delete set preserves vocab & SM-2, delete vocab cascades appearances & SM-2, and SC-005 full-flow filter+export latency <5s on 500 seeded PostgreSQL rows for all 3 formats) in `back-end/tests/integration/personal-library.e2e-spec.ts`
- [x] T042 [P] [US4] Write frontend unit test for `PersonalLibraryPage` (search/filter controls, inline edit & delete confirmation, disabled export on empty list, `.docx`/`.xlsx`/`.pdf` download trigger) in `font-end/web/tests/unit/reading-import/PersonalLibraryPage.test.tsx`

### Implementation for User Story 4

- [x] T043 [P] [US4] Create `QueryLibraryDto`, `UpdatePersonalVocabDto`, `RenameImportSetDto`, and `ExportLibraryQueryDto` (`format` enum `docx|xlsx|pdf`) in `back-end/src/modules/reading-import/dto/query-library.dto.ts` and `back-end/src/modules/reading-import/dto/update-personal-vocab.dto.ts`
- [x] T044 [US4] Implement `PersonalLibraryService` in `back-end/src/modules/reading-import/services/personal-library.service.ts` (paginated search & multi-filter by `q`, `importSetId`, `origin`, `reviewStatus`; Last-Write-Wins update; delete vocab cascading appearances & SM-2 and decrementing `saved_word_count`; list/rename/delete import sets where delete set only removes appearances; strict `user_id = req.user.id` isolation blocking Admin)
- [x] T045 [US4] Implement `LibraryExportService` in `back-end/src/modules/reading-import/services/library-export.service.ts` (streaming/buffer generators for `exceljs` `.xlsx`, `docx` `.docx`, and `pdfmake` `.pdf` with bundled `Roboto` TTF fonts, fixed 9 columns `STT` + 8 table columns, matching active filter order, 0-row & >2,000-row 400 guard, zero disk persistence)
- [x] T046 [US4] Implement `PersonalLibraryController` endpoints (`GET /api/v1/reading-import/sets`, `PATCH /api/v1/reading-import/sets/:setId`, `DELETE /api/v1/reading-import/sets/:setId`, `GET /api/v1/personal-library/vocabularies`, `PATCH /api/v1/personal-library/vocabularies/:id`, `DELETE /api/v1/personal-library/vocabularies/:id`, and `GET /api/v1/personal-library/export`) inside the Phase 2 stub `back-end/src/modules/reading-import/personal-library.controller.ts`
- [x] T047 [P] [US4] Implement `LibraryFilterBar` and `ExportDropdown` components (filter by search/source set/origin/SM-2 status, export menu for `.docx`/`.xlsx`/`.pdf` disabled with Vietnamese tooltip when 0 rows) in `font-end/web/src/features/reading-import/components/LibraryFilterBar.tsx` and `font-end/web/src/features/reading-import/components/ExportDropdown.tsx`
- [x] T048 [US4] Implement `PersonalLibraryPage` (responsive 8-column table, source set badges with rename/delete modal, inline edit & delete vocab modal, "Học ngay" CTA, integrated `LibraryFilterBar` & `ExportDropdown`) in `font-end/web/src/features/reading-import/pages/PersonalLibraryPage.tsx`

**Checkpoint**: User Story 4 hoạt động độc lập — bảng thư viện cá nhân quản lý và xuất đủ 3 định dạng `.docx`, `.xlsx`, `.pdf`.

---

## Phase 7: Polish, Benchmarks & Cross-Cutting Concerns

**Purpose**: Gắn điều hướng giao diện chính, kiểm tra bộ mẫu đánh giá `SC-001a` / `SC-001b` / `SC-002`, chạy toàn bộ bộ test và xác minh `quickstart.md`.

- [x] T049 Wire remaining P2 routes (`/personal-library`, `/personal-library/practice`), activate the "Học ngay" and "Mở Thư viện Cá nhân" CTAs in `ReadingImportPage.tsx`, and add unified sidebar/navigation links (`/reading-import`, `/personal-library`) into `font-end/web/src/App.tsx` and navigation layout component
- [x] T050 [P] Create representative evaluation fixture dataset (5 clear annotated reading images + 5 annotated DOCX files with ground-truth JSON labels, 5–10 marked words each) in `back-end/tests/fixtures/reading-import/`
- [x] T051 Create and execute automated evaluation & performance benchmark script (`npx ts-node tests/perf/reading-import-eval.ts` in `back-end/`) verifying and recording results for `SC-001a` (system extract latency ≤ 15 seconds per 1–2 page sample and commit latency < 2 seconds across all 10 fixture samples) and `SC-002` (marked-word recognition accuracy ≥ 85% against ground-truth JSON) in `back-end/tests/perf/reading-import-eval.ts`
- [ ] T052 [P] Verify OpenAPI contract parity (`specs/008-reading-import-library/contracts/openapi.yaml`), build backend, run all 11 feature Jest test suites (`npm test -- "(reading-import|docx-highlight-parser|personal-lesson-chunking|personal-practice|library-export|personal-library)"`), and run full backend regression (`npm run build && npm test` in `back-end/`)
- [x] T053 [P] Run frontend typecheck, build, and Vitest suite (`npm run typecheck && npm run build && npm test -- reading-import` in `font-end/web/`)
- [ ] T054 Execute timed end-to-end UAT verification for `SC-001b` (human upload → review/edit → commit under 2 minutes) and PostgreSQL integrity queries from `specs/008-reading-import-library/quickstart.md` (confirm 0 duplicate `(user_id, word, part_of_speech)`, 0 dirty words, `vocabularies` Oxford 3000 count unchanged)

---

## Phase 8: Mở rộng đồng bộ Chế độ Luyện tập Toàn bài (`002`/`004`/`008`) & Import File/Ảnh Từ Vựng (`008`)

**Purpose**: Bổ sung bộ chọn chế độ áp dụng toàn bài (`Tổng hợp / Trắc nghiệm / Điền từ vào câu / Nghe xong viết lại`) cho cả Bài học chuẩn lẫn Bộ từ cá nhân, tách rõ câu khuyết chỗ trống `_____` & fallback TTS `0.75x/1.0x`, và mở rộng luồng Import nhận thêm file từ vựng (`.xlsx`, `.csv`, `.pdf`, `.docx`, `.txt`) + ảnh bảng từ vựng không cần gạch chân.

### Tests (TDD — viết trước) ⚠️

- [x] T055 [P] [US1] Extend `back-end/tests/unit/reading-import-file-validator.spec.ts` and add `back-end/tests/unit/vocab-spreadsheet-parser.spec.ts` (validate `.xlsx`/`.csv` signatures, header auto-detection EN/VI, skip row numbers/headers, clean word normalization, ≤5MB limit)
- [x] T056 [P] [US3] Extend `back-end/tests/unit/personal-practice.service.spec.ts` and add unit tests for `DistractorService.buildQuestionsSnapshot` with `practiceMode` (`mixed` | `multiple_choice` | `typing` | `dictation`), verifying full-lesson mode application, `clozeSentence` masking, and TTS-compatible dictation questions without `audioUrl`

### Implementation

- [x] T057 [P] [US1] Create migration `back-end/src/database/migrations/1700000000009-AllowSpreadsheetImportSourceTypes.ts` updating `user_reading_import_sets.source_type` CHECK constraint to `('image', 'pdf', 'docx', 'txt', 'xlsx', 'csv')` and update `ReadingSourceType` in `user-reading-import-set.entity.ts`
- [x] T058 [P] [US1] Implement `VocabSpreadsheetParserService` (`back-end/src/modules/reading-import/services/vocab-spreadsheet-parser.service.ts`) using `exceljs` for `.xlsx` and UTF-8/BOM CSV parsing with flexible EN/VI column mapping + update `FileValidatorService` to accept `.xlsx` and `.csv`
- [x] T059 [US1] Extend `ExtractReadingDto`, `GeminiExtractorService`, `ReadingImportService`, and `ReadingImportController` to accept `importKind` (`auto` | `reading_passage` | `vocabulary_list`), auto-detect & extract vocabulary lists/tables from images/PDF/DOCX/TXT/XLSX/CSV without requiring underlines, enrich missing phonetic/meaning/context sentences, and return `detectedImportKind`
- [x] T060 [P] [US3] Extend `DistractorService.buildQuestionsSnapshot`, `LearningService`, `LearningController`, and `LearningDto` (`002`) to accept optional `practiceMode` (`mixed` | `multiple_choice` | `typing` | `dictation`) applying the selected mode across the entire lesson / mixed quiz
- [x] T061 [P] [US3] Extend `CreatePracticeSessionDto` and `PersonalPracticeService` (`008`) to accept `practiceMode`, build `clozeSentence` (masked `_____`) for `typing`, allow `dictation` with TTS fallback (`spokenWord` returned cleanly or via audio player), and enforce strict mode across all questions
- [x] T062 [P] [US1] Update `FileDropzoneCard.tsx`, `ReadingImportPage.tsx`, `readingImportApi.ts`, and `readingImport.types.ts` to add `importKind` selector (`Tự động nhận diện` / `Bài đọc` / `Danh sách & Ảnh từ vựng`) and accept `.xlsx`, `.csv` in dropzone & validation
- [x] T063 [P] [US3] Update `LessonPracticePage.tsx`, `learning.api.ts`, and `ReviewCenterPage.tsx` (`004`) to expose clear full-lesson mode selector (`Tổng hợp` / `Trắc nghiệm` / `Điền từ vào câu` / `Nghe xong viết lại`), clear labels separating Dictation vs Fill-in-the-Blank, and TTS + speed (`0.7×`/`1.0×`) support
- [x] T064 [P] [US3] Update `PersonalPracticePage.tsx` (`008`) to add full-lesson mode selector (`Tổng hợp` / `Trắc nghiệm` / `Điền từ vào câu` / `Nghe xong viết lại`), render `clozeSentence` (`_____`) for Fill-in-the-Blank, and use `AudioPlayerControls` (audioUrl + browser TTS fallback + `0.75×`/`1.0×` speed) for Dictation
- [x] T065 [P] Run backend migration, unit tests, and build (`npm run build && npm test` in `back-end/`) + frontend typecheck, unit tests, and build (`npm run typecheck && npm run build && npm test` in `font-end/web/`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Bắt đầu ngay, không phụ thuộc.
- **Phase 2 (Foundational)**: Phụ thuộc Phase 1 — **CHẶN** toàn bộ User Stories cho đến khi hoàn thành (bao gồm `chunkPersonalLessonIds` dùng chung cho cả Phase 4 và Phase 5).
- **Phase 3 (US1 - P1)** & **Phase 4 (US2 - P1)**: Tạo thành lõi **MVP**. US2 phụ thuộc một phần vào UI của US1 (`ReadingImportPage`), nhưng backend service & test của US2 có thể phát triển song song ngay sau Phase 2.
- **Phase 5 (US3 - P2)** & **Phase 6 (US4 - P2)**: Cả hai chỉ phụ thuộc Phase 2 (entities, migration & `chunkPersonalLessonIds`) và dùng controller tách biệt hoàn toàn nên có thể triển khai song song nhau.
- **Phase 7 (Polish)**: Chạy sau khi hoàn tất các User Story mong muốn.

### Parallel Opportunities

- **Phase 2**: `T005`, `T006`, `T007`, `T008`, `T009`, `T012`, `T013` chạy song song hoàn toàn (khác file).
- **Phase 3 (US1)**: Toàn bộ 4 test (`T014`–`T017`) chạy song song; `T018`, `T019`, `T020`, `T024` chạy song song trước khi ghép `T021` → `T022` → `T023`.
- **Phase 4 (US2)**: `T025`–`T027` song song; `T028` & `T031` song song.
- **Phase 5 (US3)** & **Phase 6 (US4)**: Hai team/agent có thể chạy song song toàn bộ Phase 5 và Phase 6 sau khi Phase 2 hoàn tất.

---

## Parallel Example: User Story 1

```text
# Viết song song 4 bộ test TDD trước (Red):
T014 [P] [US1] back-end/tests/unit/reading-import-file-validator.spec.ts
T015 [P] [US1] back-end/tests/unit/docx-highlight-parser.spec.ts
T016 [P] [US1] back-end/tests/unit/reading-import-extract.spec.ts
T017 [P] [US1] back-end/tests/integration/reading-import-extract.e2e-spec.ts

# Triển khai song song các thành phần độc lập (Green):
T018 [P] [US1] back-end/src/modules/reading-import/dto/extract-reading.dto.ts
T019 [P] [US1] back-end/src/modules/reading-import/services/file-validator.service.ts
T020 [P] [US1] back-end/src/modules/reading-import/services/docx-highlight-parser.service.ts
T024 [P] [US1] font-end/web/src/features/reading-import/components/FileDropzoneCard.tsx
```

---

## Implementation Strategy

### MVP First (Phase 1 → Phase 2 → US1 → US2)

1. Hoàn tất Phase 1 (Setup) + Phase 2 (Migration & 4 Entities).
2. Hoàn tất Phase 3 (US1: Upload & AI/DOCX Extract) + Phase 4 (US2: Review Table & Commit Merge).
3. **STOP & VALIDATE**: Kiểm thử trọn luồng upload → duyệt → lưu gộp từ trùng vào PostgreSQL.

### Incremental Delivery

1. **Đợt 1 (MVP)**: Phase 1 + Phase 2 + US1 + US2.
2. **Đợt 2 (Học & SM-2)**: Phase 5 (US3: Chunking 1–14 / 15–18, Flashcard → Bài tập, SM-2).
3. **Đợt 3 (Thư viện & Export)**: Phase 6 (US4: Bảng quản lý + Export `.docx`, `.xlsx`, `.pdf`).
4. **Đợt 4 (Hoàn thiện)**: Phase 7 (Router, Contract Check, Quickstart SQL Verification).
