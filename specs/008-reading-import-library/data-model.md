# Data Model: Nhập Bài Đọc, Trích Xuất Từ Vựng & Thư Viện Cá Nhân (`008-reading-import-library`)

**Date**: 2026-12-21  
**Database**: PostgreSQL 16+ (`UTF-8`, timezone `Asia/Ho_Chi_Minh`)  
**Migration**: `back-end/src/database/migrations/1700000000008-CreateReadingImportLibraryTables.ts`

---

## Nguyên tắc thiết kế

1. **Bất biến bảng chuẩn**: Tuyệt đối không thêm/sửa/xóa cột trên `vocabularies` (Oxford 3000) và không thay đổi ràng buộc của `user_sm2_reviews`.
2. **Không lưu nhị phân**: Không có cột `BYTEA` hay `TEXT` chứa Base64 của ảnh chụp, file PDF/DOCX hay audio. Chỉ lưu `audio_url VARCHAR(500) NULL`.
3. **Gộp từ thông minh (Q1 = Option A)**: Một người dùng chỉ có tối đa 1 bản ghi `user_reading_vocabularies` cho mỗi cặp `(word, part_of_speech)`, nhưng có thể liên kết tới nhiều `user_reading_import_sets` thông qua bảng trung gian `user_reading_vocab_appearances`.

---

## Sơ đồ Quan hệ (ERD)

```text
users (1) ──< (N) user_reading_import_sets (1) ──< (N) user_reading_vocab_appearances
  │                                                               │
  │ (1)                                                           │ (N)
  ▼                                                               ▼
user_reading_vocabularies (1) ───────────────────────────────< (N)
  │           │
  │ (N..0..1) │ (1..1)
  ▼           ▼
vocabularies  user_reading_sm2_reviews
(Oxford 3000)
```

---

## Chi tiết các Bảng

### 1. `user_reading_import_sets` (Bộ tài liệu nhập)

Lưu thông tin nguồn của từng lần người học xác nhận lưu từ một bài đọc.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `SERIAL` (`int`) | `PRIMARY KEY` | Mã định danh bộ tài liệu |
| `user_id` | `INT` | `NOT NULL`, `FK -> users(id) ON DELETE CASCADE` | Chủ sở hữu |
| `source_title` | `VARCHAR(200)` | `NOT NULL` | Tên nguồn bài đọc (vd: "IELTS Cam 18 - Passage 1") |
| `source_type` | `VARCHAR(20)` | `NOT NULL`, `CHECK IN ('image', 'pdf', 'docx', 'txt', 'xlsx', 'csv')` | Loại tệp đầu vào (bổ sung bảng tính từ vựng `xlsx`, `csv`) |
| `original_filename` | `VARCHAR(255)` | `NULL` | Tên tệp gốc để hiển thị tham chiếu |
| `saved_word_count` | `INT` | `NOT NULL DEFAULT 0` | Số từ người học đã duyệt lưu trong bộ này |
| `client_request_id` | `UUID` | `NULL` | Mã idempotency chống bấm lưu đúp (unique theo `user_id`) |
| `request_payload_hash` | `VARCHAR(64)` | `NULL` | SHA-256 hex của payload commit chuẩn hóa để phát hiện xung đột `409 Conflict` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm lưu |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật |

- **Indexes**:
  - `idx_reading_sets_user_created (user_id, created_at DESC)`
  - `UNIQUE uq_reading_sets_client_req (user_id, client_request_id) WHERE client_request_id IS NOT NULL`

---

### 2. `user_reading_vocabularies` (Mục từ vựng cá nhân)

Lưu danh sách từ vựng duy nhất theo cặp `(user_id, word, part_of_speech)` trong thư viện cá nhân.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `SERIAL` (`int`) | `PRIMARY KEY` | Mã định danh mục từ cá nhân |
| `user_id` | `INT` | `NOT NULL`, `FK -> users(id) ON DELETE CASCADE` | Chủ sở hữu |
| `word` | `VARCHAR(100)` | `NOT NULL` | Từ gốc sạch (lowercase, không số homonym, không ngoặc, không `\xa0`) |
| `part_of_speech` | `VARCHAR(30)` | `NOT NULL` | Loại từ chuẩn theo `VALID_PARTS_OF_SPEECH` (`n.`, `v.`, `adj.`, ...) |
| `topic_id` | `INT` | `NOT NULL`, `FK -> topics(id) ON DELETE RESTRICT` | Chủ đề chuẩn (1 trong 16 `topics`) lấy từ Oxford 3000 hoặc phân loại AI, phục vụ chọn distractor đúng chuẩn Hiến pháp II |
| `phonetic` | `VARCHAR(100)` | `NOT NULL DEFAULT ''` | Phiên âm IPA |
| `vietnamese_meaning` | `VARCHAR(255)` | `NOT NULL` | Nghĩa tiếng Việt |
| `user_note` | `TEXT` | `NULL` | Ghi chú tổng hợp của người học (nối thêm khi gộp từ trùng) |
| `latest_context_sentence` | `TEXT` | `NULL` | Câu ngữ cảnh mới nhất để hiển thị nhanh trên bảng/Flashcard |
| `oxford_vocabulary_id` | `INT` | `NULL`, `FK -> vocabularies(id) ON DELETE SET NULL` | Tham chiếu tới Oxford 3000 nếu khớp |
| `audio_url` | `VARCHAR(500)` | `NULL` | URL tĩnh tệp phát âm (lấy từ Oxford 3000 nếu có) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật |

- **Constraints**:
  - `UNIQUE uq_user_reading_vocab (user_id, word, part_of_speech)` — đảm bảo gộp 1 bản ghi duy nhất (Q1 = A).
- **Indexes**:
  - `idx_user_reading_vocab_user (user_id)`
  - `idx_user_reading_vocab_word (user_id, word)`

---

### 3. `user_reading_vocab_appearances` (Liên kết nguồn bài đọc)

Ghi nhận mỗi lần một từ xuất hiện trong một bộ tài liệu nhập cụ thể.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `SERIAL` (`int`) | `PRIMARY KEY` | Mã định danh |
| `user_reading_vocab_id` | `INT` | `NOT NULL`, `FK -> user_reading_vocabularies(id) ON DELETE CASCADE` | Tham chiếu mục từ cá nhân |
| `import_set_id` | `INT` | `NOT NULL`, `FK -> user_reading_import_sets(id) ON DELETE CASCADE` | Tham chiếu bộ tài liệu nhập |
| `origin` | `VARCHAR(20)` | `NOT NULL`, `CHECK IN ('annotated', 'suggested')` | `annotated` (tự gạch) hoặc `suggested` (AI gợi ý) |
| `context_sentence` | `TEXT` | `NULL` | Câu ngữ cảnh trích từ bài đọc này |
| `source_note` | `TEXT` | `NULL` | Ghi chú gốc của người học tại bài đọc này |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm gắn liên kết |

- **Constraints**:
  - `UNIQUE uq_reading_vocab_appearance (user_reading_vocab_id, import_set_id)`
- **Indexes**:
  - `idx_reading_appearances_set (import_set_id)`
  - `idx_reading_appearances_origin (origin)`

---

### 4. `user_reading_sm2_reviews` (Trạng thái ôn tập SM-2 cá nhân)

Lưu tiến độ SM-2 và 5 Hộp Leitner (1-1 với `user_reading_vocabularies`), dùng chung công thức `Sm2LeitnerService`.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `SERIAL` (`int`) | `PRIMARY KEY` | Mã định danh |
| `user_id` | `INT` | `NOT NULL`, `FK -> users(id) ON DELETE CASCADE` | Chủ sở hữu |
| `user_reading_vocab_id` | `INT` | `NOT NULL`, `UNIQUE`, `FK -> user_reading_vocabularies(id) ON DELETE CASCADE` | Mục từ cá nhân tương ứng |
| `easiness_factor` | `DECIMAL(4,2)` | `NOT NULL DEFAULT 2.50` | Hệ số độ dễ $EF$ ($EF_{min} = 1.30$) |
| `repetitions` | `INT` | `NOT NULL DEFAULT 0` | Số lần ôn đúng liên tiếp |
| `interval_days` | `INT` | `NOT NULL DEFAULT 0` | Chu kỳ ngày ôn tiếp theo |
| `next_review_date` | `DATE` | `NOT NULL DEFAULT CURRENT_DATE` | Ngày đến hạn ôn |
| `leitner_box` | `SMALLINT` | `NOT NULL DEFAULT 1`, `CHECK (leitner_box BETWEEN 1 AND 5)` | Hộp Leitner (1–5) |
| `last_quality_rating` | `SMALLINT` | `NULL`, `CHECK (last_quality_rating BETWEEN 0 AND 5)` | Điểm chất lượng phản hồi $q$ gần nhất |
| `last_reviewed_at` | `TIMESTAMPTZ` | `NULL` | Thời điểm ôn gần nhất |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm khởi tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Thời điểm cập nhật |

- **Indexes**:
  - `idx_reading_sm2_user_due (user_id, next_review_date)`
  - `idx_reading_sm2_user_box (user_id, leitner_box)`

---

## Quy tắc Chuyển đổi Trạng thái & Validation

1. **Làm sạch `word`**: Bắt buộc khớp `/^[a-z]+(?:[-' ][a-z]+)*$/`, độ dài 1–100 ký tự, không chứa số, ngoặc đơn, `\xa0`.
2. **Gộp từ trùng, ưu tiên nguồn gốc & đồng thời (Merge, Provenance & Concurrency Rules)**:
   - **Ưu tiên nguồn gốc trong cùng 1 bài đọc**: nếu cùng `(word, partOfSpeech)` vừa được đánh dấu vừa nằm trong gợi ý AI, chỉ giữ 1 dòng duy nhất với `origin = 'annotated'` (loại khỏi nhóm `suggested`).
   - **Commit song song & gộp từ trùng**: chạy trong PostgreSQL transaction với `INSERT ... ON CONFLICT (user_id, word, part_of_speech) DO UPDATE` để đảm bảo duy nhất theo từng người dùng và không văng lỗi unique constraint:
     - Giữ nguyên `id`, giữ nguyên `vietnamese_meaning` hiện có (tránh ghi đè ngoài ý muốn) và giữ nguyên bản ghi `user_reading_sm2_reviews`.
     - Nếu `incomingNote` không rỗng và chưa có trong `existing.userNote` (so sánh không phân biệt hoa thường): nối `existing.userNote + ' | ' + incomingNote`.
     - Cập nhật `latest_context_sentence` nếu bài đọc mới có câu ngữ cảnh.
     - Tạo bản ghi `user_reading_vocab_appearances` gắn với `import_set_id` mới.
   - Cùng `word` nhưng khác `partOfSpeech` được lưu thành 2 bản ghi độc lập.
   - **Idempotency (`client_request_id` + `request_payload_hash`)**: tính `SHA-256` trên JSON chuẩn hóa gồm `{ sourceTitle: trim, sourceType, items: sortedBy(word, partOfSpeech).map(word, partOfSpeech, origin, vietnameseMeaning, phonetic, userNote, contextSentence, topicId) }`. Nếu `(user_id, client_request_id)` đã tồn tại và `request_payload_hash` khớp nhau → trả lại kết quả `importSetId` cũ; nếu `request_payload_hash` khác nhau → trả `409 Conflict`.
   - **Chỉnh sửa đồng thời (`PATCH`)**: áp dụng Last-Write-Wins theo `updated_at`.
3. **Trạng thái ôn tập trên UI (derived từ `user_reading_sm2_reviews`)**:
   - `new`: `repetitions = 0` và `last_reviewed_at IS NULL`
   - `due`: `next_review_date <= CURRENT_DATE` và `last_reviewed_at IS NOT NULL`
   - `learning`: `leitner_box IN (1, 2, 3)` và `next_review_date > CURRENT_DATE`
   - `mastered`: `leitner_box IN (4, 5)` và `next_review_date > CURRENT_DATE`
4. **Xóa mục từ vs Xóa Bộ tài liệu nhập**:
   - Xóa một `user_reading_vocabularies`: tự động `CASCADE` xóa `user_reading_vocab_appearances` và `user_reading_sm2_reviews`, đồng thời cập nhật giảm `saved_word_count` trên các `user_reading_import_sets` liên quan. Nếu từ bị xóa khi phiên ôn tập đang mở, endpoint nộp đáp án trả `skipped: true, skipReason: "word_deleted"` thay vì lỗi 500.
   - Xóa một `user_reading_import_sets`: tự động `CASCADE` chỉ xóa các dòng `user_reading_vocab_appearances` gắn với bộ đó; toàn bộ `user_reading_vocabularies` và `user_reading_sm2_reviews` của người học được giữ nguyên.
