# Data Model: Luyện Điền Từ Loại 4-POS Cloze & Trợ giảng AI (`005-contextual-topic-review`)

**Feature Directory**: `specs/005-contextual-topic-review`  
**Date**: 2026-12-19  
**Spec**: [spec.md](./spec.md)

---

## 1. Bất biến Dữ liệu

1. Không chỉnh sửa bất kỳ cột nào trong 9 cột chuẩn của bảng `vocabularies`.
2. 506 dạng từ mở rộng (`+ext`) lưu tại `word_family_forms` với `source_type = 'extension'` và `vocabulary_id IS NULL` (ràng buộc `CHECK` ở tầng PostgreSQL).
3. 510 dạng từ Oxford 3000 lưu tại `word_family_forms` với `source_type = 'oxford_3000'` và liên kết `vocabulary_id -> vocabularies(id) ON DELETE SET NULL`.
4. Toàn bộ bảng mới tuân thủ chuẩn PostgreSQL 16 (`INT GENERATED ALWAYS AS IDENTITY`, `TIMESTAMPTZ`, múi giờ nghiệp vụ `Asia/Ho_Chi_Minh`).

---

## 2. ENUMs (Migration `1700000000005-CreatePosClozePracticeTables`)

- **Tái sử dụng ENUM hiện có:** `cefr_level_enum` (`'A1' | 'A2' | 'B1' | 'B2'`), `quiz_attempt_status_enum` (`'in_progress' | 'submitted'`).
- **ENUM mới:**
  - `pos_core_enum`: `'n.' | 'v.' | 'adj.' | 'adv.'`
  - `word_form_source_enum`: `'oxford_3000' | 'extension'`
  - `pos_question_source_enum`: `'curated_254' | 'ai_generated' | 'admin_authored'`

---

## 3. Chi tiết 5 Bảng PostgreSQL Mới

### 3.1. `word_families` (254 họ từ gốc)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `root_word` | `VARCHAR(100)` | `UNIQUE, NOT NULL, CHECK clean lowercase` | Từ gốc sạch (`predict`, `back`, `fast`...) |
| `core_meaning_vi` | `VARCHAR(255)` | `NOT NULL` | Nghĩa lõi tiếng Việt của họ từ |
| `topic_id` | `INT` | `NOT NULL, FK -> topics(id) ON DELETE RESTRICT` | Khớp 1-1 với 16 chủ đề chuẩn |
| `cefr_level` | `cefr_level_enum` | `NOT NULL` | Cấp độ CEFR đại diện (`A1..B2`) |
| `has_homograph_forms` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `TRUE` cho 84 họ từ có ít nhất 2 POS trùng mặt chữ |
| `source_order` | `INT` | `UNIQUE, NULLABLE, CHECK >= 1` | Thứ tự gốc `1..254` từ bộ đề chuẩn |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật |

### 3.2. `word_family_forms` (1.016 dạng từ loại = 254 × 4)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `word_family_id` | `INT` | `NOT NULL, FK -> word_families(id) ON DELETE CASCADE` | Thuộc họ từ |
| `part_of_speech` | `pos_core_enum` | `NOT NULL` | `'n.' | 'v.' | 'adj.' | 'adv.'` |
| `word` | `VARCHAR(100)` | `NOT NULL, CHECK clean lowercase` | Mặt chữ sạch không `\xa0`, không số/ngoặc |
| `vietnamese_meaning` | `VARCHAR(255)` | `NOT NULL` | Nghĩa tiếng Việt ứng với từ loại |
| `source_type` | `word_form_source_enum` | `NOT NULL` | `'oxford_3000'` (510) hoặc `'extension'` (506) |
| `source_tag` | `VARCHAR(20)` | `NOT NULL` | Nhãn gốc (`'OX A1'`, `'OX A1/A2'`, `'OX B1'`, `'OX B2'`, `'+ext'`) |
| `vocabulary_id` | `INT` | `NULLABLE, FK -> vocabularies(id) ON DELETE SET NULL` | Cầu nối lấy IPA/audio cho 510 dạng Oxford; `NULL` cho `+ext` |
| `morphological_suffix` | `VARCHAR(30)` | `NULLABLE` | Hậu tố hình thái (`'-tion'`, `'-able'`, `'-ly'`, `'zero_derivation'`...) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |

- **Unique Constraints:** `uq_family_pos (word_family_id, part_of_speech)`, `uq_family_form_id_family_pos (id, word_family_id, part_of_speech)`.
- **Check Constraints:** `source_type <> 'extension' OR vocabulary_id IS NULL`.

### 3.3. `pos_cloze_questions` (254+ câu điền chỗ trống)

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `question_code` | `VARCHAR(30)` | `UNIQUE, NOT NULL` | Mã ổn định `'POS-001'` .. `'POS-254'` |
| `word_family_id` | `INT` | `NOT NULL, FK -> word_families(id) ON DELETE CASCADE` | Họ từ được kiểm tra |
| `target_form_id` | `INT` | `NOT NULL` | Đáp án đúng (Composite FK 3 cột tới `word_family_forms`) |
| `target_pos` | `pos_core_enum` | `NOT NULL` | Từ loại đáp án đúng (đồng bộ chặt bởi Composite FK) |
| `topic_id` | `INT` | `NOT NULL, FK -> topics(id) ON DELETE RESTRICT` | Chủ đề ngữ cảnh |
| `cefr_level` | `cefr_level_enum` | `NOT NULL` | Cấp độ câu hỏi |
| `sentence_template` | `TEXT` | `NOT NULL, CHECK exact 1 '_____'` | Câu có đúng 1 chỗ trống `_____` (`array_length(string_to_array(sentence_template, '_____'), 1) = 2`) |
| `completed_sentence` | `TEXT` | `NOT NULL` | Câu hoàn chỉnh sau khi điền |
| `translation_vi` | `TEXT` | `NOT NULL` | Dịch nghĩa tiếng Việt toàn câu |
| `explanation_vi` | `TEXT` | `NOT NULL` | Giải thích lý do ngữ pháp |
| `grammar_clue_tag` | `VARCHAR(50)` | `NULLABLE` | Mã mẫu cú pháp quanh chỗ trống (`det_adj_NOUN`, `modal_VERB`, `linking_ADJ`, `sentence_initial_ADV`...) |
| `requires_pos_label` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `TRUE` cho 84 câu đồng mặt chữ |
| `capitalize_options` | `BOOLEAN` | `NOT NULL, DEFAULT FALSE` | `TRUE` cho 5 câu khuyết đầu câu |
| `source_type` | `pos_question_source_enum` | `NOT NULL, DEFAULT 'curated_254'` | Nguồn sinh câu hỏi |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Bật/tắt phục vụ kiểm duyệt |
| `created_at`, `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời gian tạo/sửa |

### 3.4. `pos_quiz_attempts`

Lưu phiên luyện tập theo chuẩn `quiz_attempts`: `user_id`, bộ lọc (`topic_id`, `cefr_level`, `target_pos`), `mode` (`'standard' | 'weakness_drill' | 'homograph_focus'`), `status`, `questions_snapshot JSONB` (chứa 4 phương án đã xáo trộn bằng Fisher-Yates), `total_questions`, `correct_count`, `score_percentage`, `started_at`, `submitted_at`, khóa duy nhất tổ hợp `(id, user_id)`.
- **Indexes (Migration `005` + `007`):** `idx_pos_attempts_user_started (user_id, started_at DESC)` và partial index `idx_pos_attempts_user_in_progress (user_id, started_at DESC) WHERE status = 'in_progress'` tối ưu truy vấn phiên làm dở.

### 3.5. `pos_quiz_attempt_answers`

Lưu kết quả từng câu: `attempt_id`, `user_id` (Composite FK tới `pos_quiz_attempts(id, user_id)`), `question_id`, `word_family_id`, `expected_form_id`, `selected_form_id`, `expected_pos`, `selected_pos`, `is_correct`, `hint_used`, `response_time_ms`, `created_at`.
- **Indexes (Migration `005` + `007`):** `idx_pos_answers_user_confusion (user_id, is_correct, expected_pos, selected_pos)` phục vụ **Ma trận nhầm lẫn 4×4**, `idx_pos_answers_user_created (user_id, created_at DESC)`, và `idx_pos_answers_user_q_correct (user_id, question_id, is_correct)` tối ưu truy vấn mẫu cú pháp yếu (`weakGrammarClues`) và `weakness_drill`.

---

## 4. Redis Cache Keys (TTL 30 ngày = `2.592.000s`)

| Khóa Redis | Payload JSON | Trừ Daily Quota khi hit? |
| :--- | :--- | :---: |
| `ai:pos:hint:<questionId>:<tier>` | `{ tier, syntacticClue, socraticQuestion, suffixTip }` | **Không** |
| `ai:pos:mistake:<questionId>:<selectedFormId>` | `{ whySelectedWrong, correctRuleFormula, exampleWithSelectedWord }` | **Không** |
| `ai:pos:family_map:<wordFamilyId>` | `{ rootAnalysis, formsBreakdown, nuanceWarnings }` | **Không** |
