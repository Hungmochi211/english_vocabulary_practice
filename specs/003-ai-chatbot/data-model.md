# Data Model: Trợ lý Ảo Chatbot AI & Tìm kiếm Nâng cao (`003-ai-chatbot`)

**Feature Branch**: `003-ai-chatbot`  
**Date**: 2026-12-15  
**Spec**: [spec.md](./spec.md)

---

## 1. Nguyên tắc bất biến về Dữ liệu

- **KHÔNG sửa đổi cấu trúc 9 cột chuẩn của bảng `vocabularies`** (kế thừa từ `001-vocabulary-data`).
- **KHÔNG lưu nhị phân audio (Blob/Base64)** trong PostgreSQL; mọi `audio_url` đều dùng chuỗi tĩnh `VARCHAR(500)`.
- **KHÔNG tạo bảng/cột lưu phiên âm Việt hóa thủ công**; phiên âm Việt hóa được suy luận động bởi Gemini và cache trong 21 ngày (`1.814.400s`) trên Redis.
- Toàn bộ bảng mới tuân thủ quy ước PostgreSQL 16 (`INT GENERATED ALWAYS AS IDENTITY`, `TIMESTAMPTZ`, múi giờ nghiệp vụ `Asia/Ho_Chi_Minh` / `UTC+7`) và đồng bộ với `DATABASE_DESIGN_ERD.md` v3.2.

---

## 2. Thực thể PostgreSQL (Migration `1700000000004-CreateAiChatAndSearchIndexTables`)

### 2.1. Extensions & Hàm hỗ trợ Tìm kiếm (đồng bộ Tìm kiếm thường)

- `CREATE EXTENSION IF NOT EXISTS vector;` *(đã bật ở migration `001`)*
- `CREATE EXTENSION IF NOT EXISTS pg_trgm;` *(tìm kiếm gần đúng / sửa lỗi chính tả)*
- `CREATE EXTENSION IF NOT EXISTS unaccent;` *(tìm nghĩa tiếng Việt không dấu)*
- Hàm bất biến (Immutable wrapper) `immutable_unaccent(text)` để hỗ trợ tạo chỉ mục `GIN` (`gin_trgm_ops`) trên `LOWER(word)` và `immutable_unaccent(LOWER(vietnamese_meaning))` của bảng `vocabularies` mà **không làm thay đổi bất kỳ cột nào** của bảng.

### 2.2. ENUMs mới

- `chat_type_enum`: `'ai_assistant' | 'admin_support'`
- `chat_status_enum`: `'open' | 'closed'`
- `chat_sender_enum`: `'user' | 'assistant' | 'admin'`
- `ai_feedback_type_enum`: `'grammar_check' | 'explanation' | 'example_generation' | 'phonetic_lookup' | 'quick_quiz' | 'study_status' | 'general'`

### 2.3. Bảng `vocabulary_embeddings` *(Read-only Vector RAG)*

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `vocabulary_id` | `INT` | `UNIQUE, NOT NULL, FK -> vocabularies(id) ON DELETE CASCADE` | Quan hệ 1:1 tới mục từ chuẩn Oxford 3000 |
| `content_text` | `TEXT` | `NOT NULL` | Chuỗi ngữ nghĩa tổng hợp (`word + pos + level + meaning_vi + example_en + example_vi`) dùng để tạo vector |
| `embedding` | `vector(768)` | `NOT NULL` | Vector ngữ nghĩa 768 chiều (`gemini-embedding-001`) |
| `model_name` | `VARCHAR(80)` | `NOT NULL, DEFAULT 'gemini-embedding-001'` | Tên model tạo vector |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm cập nhật vector |

- **Index**: `idx_vocab_embeddings_hnsw` dùng `USING hnsw (embedding vector_cosine_ops)`.

### 2.4. Bảng `chat_conversations` *(Phiên hội thoại AI bền vững)*

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `user_id` | `INT` | `NOT NULL, FK -> users(id) ON DELETE CASCADE` | Học viên sở hữu hội thoại |
| `type` | `chat_type_enum` | `NOT NULL, DEFAULT 'ai_assistant'` | Phân biệt hội thoại AI (`'ai_assistant'`) |
| `status` | `chat_status_enum` | `NOT NULL, DEFAULT 'open'` | Trạng thái phiên (`'open' | 'closed'`) |
| `title` | `VARCHAR(200)` | `NOT NULL, DEFAULT 'Hội thoại từ vựng mới'` | Tiêu đề tóm tắt (tự cập nhật theo câu hỏi đầu tiên) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm có tin nhắn mới nhất |

- **Index**: `idx_chat_conversations_user_updated` trên `(user_id, type, updated_at DESC, id DESC)`.
- **Quy tắc bảo mật**: Mọi thao tác đọc/gửi/xóa đều lọc cứng `WHERE id = :conversationId AND user_id = :currentUserId AND type = 'ai_assistant'`.
- **Ghi chú đồng bộ ERD v3.2**: Hai cột tùy chọn cho hỗ trợ QTV (`assigned_admin_id`, `read_at`) được lược bỏ có chủ đích tại migration `004` vì luồng hỗ trợ quản trị viên đã được triển khai riêng tại `support_messages` và `support_tickets` ở migration `1700000000003`.

### 2.5. Bảng `chat_messages` *(Tin nhắn & Vết Function Calling Level 2)*

| Cột | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY, IDENTITY ALWAYS` | Khóa chính |
| `conversation_id` | `INT` | `NOT NULL, FK -> chat_conversations(id) ON DELETE CASCADE` | Thuộc cuộc hội thoại |
| `sender` | `chat_sender_enum` | `NOT NULL` | `'user'` hoặc `'assistant'` |
| `sender_user_id` | `INT` | `NULLABLE, FK -> users(id) ON DELETE SET NULL` | `userId` nếu là `'user'`, `NULL` nếu là `'assistant'` |
| `content` | `TEXT` | `NOT NULL` | Nội dung tin nhắn (user: `1..1000` ký tự) |
| `related_vocabulary_id` | `INT` | `NULLABLE, FK -> vocabularies(id) ON DELETE SET NULL` | Từ vựng đính kèm ngữ cảnh (tùy chọn) |
| `feedback_type` | `ai_feedback_type_enum` | `NOT NULL, DEFAULT 'general'` | Phân loại câu trả lời sư phạm |
| `tool_calls` | `JSONB` | `NULLABLE` | Vết 3 công cụ Level 2 đã gọi (tối đa 3 lượt/tin nhắn) + dữ liệu Anchor Cards để render UI |
| `tokens_used` | `INT` | `NULLABLE, CHECK (>= 0)` | Tổng số token Gemini tiêu thụ (nếu có) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |

- **Index**: `idx_chat_messages_conv_created` trên `(conversation_id, created_at ASC, id ASC)`.

---

## 3. Cấu trúc Dữ liệu Tạm trên Redis (`ioredis`)

| Khóa Redis | Giá trị | TTL | Mục đích |
| :--- | :--- | :---: | :--- |
| `ai:phonetic:<sha256(normalized_query)>` | JSON danh sách ứng viên từ Gemini + `match_strategy` | `1814400s` (21 ngày) | Cache kết quả đoán âm Việt hóa dùng chung giữa mọi học viên (`FR-011`) |
| `ai:rate:min:<userId>:<YYYYMMDDHHmm>` | Số nguyên (counter) | `65s` | Giới hạn tốc độ tối đa **5 lượt/phút** (`FR-006`) |
| `ai:quota:day:<userId>:<YYYY-MM-DD_UTC7>` | Số nguyên (counter) | Đến `23:59:59 UTC+7` + `60s` | Giới hạn **30 lượt gọi AI thực tế/ngày**; **không tăng** khi Tìm kiếm nâng cao trúng cache (`FR-006`) |

---

## 4. Cấu trúc Domain DTO / Model cho Tìm kiếm nâng cao (`PhoneticLookupResult`)

```text
PhoneticLookupResponse:
├── query: string                       # Chuỗi gốc người dùng nhập (1..100 ký tự)
├── normalizedQuery: string             # Chuỗi đã trim + lowercase + gộp khoảng trắng
├── matchStrategy: 'ai_phonetic'        # Luôn phân biệt rõ với tìm kiếm thường
├── cached: boolean                     # true nếu lấy từ Redis Cache (không trừ quota ngày)
├── quota: { dailyUsed, dailyLimit, dailyRemaining, minuteUsed, minuteLimit, resetAtUtc7 }
└── results: PhoneticCandidateGroup[]   # Tối đa 5 từ, đã xếp hạng theo FR-010
    ├── rank: number                    # 1..5 (1 = gần âm nhất)
    ├── word: string                    # Từ tiếng Anh sạch
    ├── inOxford3000: boolean           # true nếu khớp bảng vocabularies
    ├── phoneticSimilarity: 'high' | 'medium' | 'low'
    ├── pronunciationHint: string       # Giải thích ngắn vì sao gần âm
    └── entries: PhoneticWordEntry[]    # Tách bạch theo từng từ loại (part_of_speech)
        ├── vocabularyId: number | null # null nếu ngoài Oxford 3000
        ├── partOfSpeech: string
        ├── cefrLevel: 'A1' | 'A2' | 'B1' | 'B2' | null
        ├── phonetic: string
        ├── audioUrl: string | null
        ├── vietnameseMeaning: string
        ├── dbExample: { en: string, vi: string } | null
        └── aiExamples: Array<{ en: string, vi: string }>
```

---

## 5. Quy tắc Chuyển trạng thái & Toàn vẹn Nghiệp vụ

1. **Quy tắc xếp hạng ứng viên Tìm kiếm nâng cao (`FR-010`)**:
   - Sắp xếp tăng dần theo tuple: `(-similarityWeight, inOxford3000 ? 0 : 1, minCefrOrder, word.localeCompare)`.
   - `similarityWeight`: `high = 3`, `medium = 2`, `low = 1`.
   - `minCefrOrder`: `A1 = 1`, `A2 = 2`, `B1 = 3`, `B2 = 4`, `null = 99`.
2. **Quy tắc giới hạn Function Calling (`FR-002`, `FR-007`)**:
   - Danh sách tool hợp lệ bị khóa cứng bằng hằng số: `['lookup_vocabulary', 'get_user_study_status', 'generate_quick_quiz']`.
   - Số lượt gọi công cụ tối đa trong 1 tin nhắn người dùng: `MAX_TOOL_CALLS_PER_TURN = 3`.
   - Tuyệt đối không có hàm ghi vào `user_vocabulary_progress`, `user_lesson_progress`, `user_streaks`, `study_sessions` hay `review_logs`.
3. **Quy tắc tiêu đề hội thoại**:
   - Khi tạo hội thoại mới chưa có tiêu đề, mặc định `'Hội thoại từ vựng mới'`.
   - Sau tin nhắn người dùng đầu tiên, tự động rút gọn tiêu đề từ nội dung tin nhắn (tối đa `80` ký tự).
