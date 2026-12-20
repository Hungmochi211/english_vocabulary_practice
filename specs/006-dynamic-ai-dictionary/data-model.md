# Data Model: `006-dynamic-ai-dictionary`

## 1. Enum mới

- `extended_vocab_status_enum`: `'pending_review' | 'verified' | 'rejected'`
- `extended_vocab_context_enum`: `'pos_cloze' | 'ai_chat' | 'ai_explanation' | 'review_example' | 'dictionary'`

## 2. Bảng `extended_vocabularies`

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `id` | `INT IDENTITY` | `PK` | |
| `word` | `VARCHAR(100)` | `NOT NULL`, `chk_ext_vocab_word_clean` | Lemma sạch (chữ thường, trim, không số/ngoặc/`\xa0`) |
| `cefr_level` | `cefr_level_enum` | `NOT NULL` | `'A1'..'B2'` (C1/C2 quy chiếu `'B2'`) |
| `estimated_cefr` | `VARCHAR(4)` | `NOT NULL DEFAULT 'B2'`, `CHECK ('A1'..'C2')` | Nhãn trình độ thực tế hiển thị UI |
| `part_of_speech` | `VARCHAR(30)` | `NOT NULL`, `chk_ext_vocab_pos_valid` | Khớp `VALID_PARTS_OF_SPEECH` (ràng buộc `CHECK` ở tầng PostgreSQL từ Migration `007`) |
| `sense_number` | `SMALLINT` | `NOT NULL DEFAULT 1`, `CHECK >= 1` | |
| `phonetic` | `VARCHAR(100)` | `NOT NULL` | Chuẩn `/.../` |
| `vietnamese_meaning` | `VARCHAR(255)` | `NOT NULL` | Nghĩa ngắn gọn đúng ngữ cảnh |
| `example_en` | `TEXT` | `NOT NULL` | Câu ví dụ tiếng Anh không lộ đáp án ô trống |
| `example_vi` | `TEXT` | `NOT NULL` | Dịch nghĩa câu ví dụ |
| `topic_id` | `INT` | `NOT NULL FK -> topics(id) ON DELETE RESTRICT` | Thuộc 16 chủ đề chuẩn |
| `audio_url` | `VARCHAR(500)` | `NULL` | Cấm Blob/Base64 |
| `source_context_type` | `extended_vocab_context_enum` | `NOT NULL DEFAULT 'pos_cloze'` | Nơi phát sinh từ lần đầu |
| `source_context_sample` | `TEXT` | `NULL` | Câu ngữ cảnh gốc (≤ 400 ký tự) |
| `status` | `extended_vocab_status_enum` | `NOT NULL DEFAULT 'pending_review'` | Trạng thái kiểm duyệt |
| `confidence_score` | `NUMERIC(3,2)` | `NULL`, `CHECK 0..1` | Độ tin cậy từ AI |
| `lookup_count` | `INT` | `NOT NULL DEFAULT 1`, `CHECK >= 1` | Số lần người học tra cứu |
| `ai_model` | `VARCHAR(80)` | `NULL` | Model tạo dữ liệu |
| `created_by_user_id` | `INT` | `NULL FK -> users(id) ON DELETE SET NULL` | |
| `verified_by_user_id` | `INT` | `NULL FK -> users(id) ON DELETE SET NULL` | |
| `verified_at` | `TIMESTAMPTZ` | `NULL` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

Unique: `uq_ext_vocab_word_pos_sense (word, part_of_speech, sense_number)`.  
Indexes (Migration `006` + `007`):
- `idx_ext_vocab_word_lower` (`LOWER(word) text_pattern_ops`) — prefix search
- `idx_ext_vocab_word_eq` (`word`) — exact match & `= ANY(...)` không cần bọc `LOWER()`
- `idx_ext_vocab_word_trgm` (GIN `pg_trgm`) — tìm gần đúng lỗi chính tả tiếng Anh
- `idx_ext_vocab_vi_unaccent_trgm` (GIN `pg_trgm` + `immutable_unaccent`) — tìm nghĩa tiếng Việt không dấu
- `idx_ext_vocab_status_topic` (`status, topic_id, cefr_level`) — lọc danh mục từ điển
- `idx_ext_vocab_admin_queue` (`status, created_at DESC, id DESC`) — hàng đợi kiểm duyệt Admin

Storage tuning (Migration `007`): `fillfactor = 85` giúp lệnh tăng `lookup_count` (không đụng cột có index và không cập nhật `updated_at`) chạy theo cơ chế PostgreSQL HOT-update, tránh gây write amplification lên 2 GIN index.

## 3. Bảng `word_lookup_aliases`

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `id` | `INT IDENTITY` | `PK` | |
| `surface_form` | `VARCHAR(100)` | `NOT NULL UNIQUE`, `chk_alias_surface_clean` | Từ bề mặt (vd: `"launched"`, `"sought"`) |
| `lemma_word` | `VARCHAR(100)` | `NOT NULL` | Dạng gốc (`"launch"`, `"seek"`) |
| `vocabulary_id` | `INT` | `NULL FK -> vocabularies(id) ON DELETE CASCADE` | |
| `extended_vocabulary_id` | `INT` | `NULL FK -> extended_vocabularies(id) ON DELETE CASCADE` | |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | |

Constraint: `chk_alias_exactly_one_target` (`(vocabulary_id IS NOT NULL) <> (extended_vocabulary_id IS NOT NULL)`).

## 4. Mở rộng `user_saved_words`

- `vocabulary_id` đổi sang `NULLABLE` (giữ FK `ON DELETE CASCADE`).
- Thêm `extended_vocabulary_id INT NULL REFERENCES extended_vocabularies(id) ON DELETE CASCADE`.
- Constraint: `chk_saved_word_exactly_one_target` (`(vocabulary_id IS NOT NULL) <> (extended_vocabulary_id IS NOT NULL)`).
- Giữ `uq_user_saved_word (user_id, vocabulary_id)` (hoặc partial unique index `WHERE vocabulary_id IS NOT NULL`) và thêm `uq_user_saved_ext_word (user_id, extended_vocabulary_id) WHERE extended_vocabulary_id IS NOT NULL`.

