# Technical Research & Design Decisions: `003-ai-chatbot`

**Feature Branch**: `003-ai-chatbot`  
**Date**: 2026-12-15  
**Spec**: [spec.md](./spec.md)

---

## 1. Google Gemini SDK & Model Selection (Level 2 Function Calling + Structured Output)

- **Decision**: Sử dụng SDK chính thức **`@google/genai`** (Node.js / TypeScript) với model mặc định **`gemini-2.5-flash`** (cấu hình được qua biến môi trường `GEMINI_MODEL`, mặc định `gemini-2.5-flash`) và model nhúng **`gemini-embedding-001`** (`outputDimensionality: 768`) cho `pgvector`.
- **Rationale**:
  - `@google/genai` là SDK chuẩn mới nhất của Google hỗ trợ đồng thời **Function Calling (Tools)** lẫn **Structured Outputs (`responseMimeType: 'application/json'` + `responseSchema`)** với độ trễ thấp, phù hợp SLA `< 5s` (`SC-003`, `SC-005`).
  - Tách biệt lớp gọi Gemini sau một interface **`AiProviderPort`** (Injection Token trong NestJS) giúp toàn bộ Unit Test / Integration Test và E2E Test có thể chạy giả lập (`MockAiProvider`) 100% deterministic mà không cần kết nối mạng hoặc tiêu tốn quota API.
  - Hỗ trợ `AbortSignal.timeout(4500)` để chặn treo request và kích hoạt graceful fallback an toàn (`FR-008`).
- **Alternatives considered**:
  - *`@google/generative-ai` (SDK cũ)*: Đang bị Google chuyển dần sang `@google/genai`, kém đồng nhất khi kết hợp `responseSchema` và `tools`.
  - *LangChain / LangGraph / Autonomous Agent Framework*: Vi phạm Nguyên tắc IV (Cấm Autonomous Multi-agent loop) và Nguyên tắc V (YAGNI — quá nặng cho đề tài sinh viên).

---

## 2. Kiến trúc Tìm kiếm nâng cao theo Phiên âm Việt hóa (Vietnamese Phonetic AI Lookup)

- **Decision**: Triển khai mô hình **2-Tier Hybrid Lookup + Grounding vào Oxford 3000** trong một dịch vụ dùng chung `PhoneticLookupService` (vừa phục vụ endpoint `POST /api/v1/ai-chat/phonetic-lookup`, vừa được gọi bởi tool `lookup_vocabulary` khi phát hiện chế độ đoán âm Việt hóa).
  1. **Không sửa bảng `vocabularies`** (0 cột mới, 0 công nhập tay phiên âm Việt hóa).
  2. **Chuẩn hóa khóa đầu vào**: `normalizedQuery = query.trim().toLowerCase().replace(/\s+/g, ' ')` (`1–100` ký tự).
  3. **Redis Cache**: Kiểm tra `ai:phonetic:<sha256_or_normalized>` (`TTL = 1814400s` — 21 ngày). Cache HIT trả dữ liệu đã grounding trong `< 300ms` và **không trừ quota ngày** (`FR-006`, `FR-011`).
  4. **Gemini Structured Output**: Khi Cache MISS, gửi chuỗi người dùng như dữ liệu thuần (tách khỏi system instruction chống Prompt Injection) với `responseSchema` ép trả tối đa **5 ứng viên** `{ word, phonetic_similarity: 'high' | 'medium' | 'low', pronunciation_hint, context_examples }`, `maxOutputTokens: 600`, `temperature: 0.2`.
  5. **Grounding vào PostgreSQL (`vocabularies` + `topics`)**: Truy vấn toàn bộ bản ghi `WHERE LOWER(word) IN (...)`, gom nhóm theo `word` nhưng giữ nguyên từng bản ghi từ loại (`part_of_speech`, `sense_number`, `phonetic`, `vietnamese_meaning`, `cefr_level`, `audio_url`, `example_en`, `example_vi`). Từ không khớp DB gắn `in_oxford_3000 = false`.
  6. **Luật xếp hạng xác định (Deterministic Ranking — `FR-010`)**:
     - Tiêu chí 1: `similarityRank` (`high = 3 > medium = 2 > low = 1`)
     - Tiêu chí 2: `in_oxford_3000` (`true > false`)
     - Tiêu chí 3: `minCefrRank` (`A1 = 1 < A2 = 2 < B1 = 3 < B2 = 4`)
     - Cắt tối đa `5` từ ứng viên.
- **Rationale**: Giải quyết triệt để rủi ro AI bịa nghĩa/IPA/audio, giữ tốc độ Tìm kiếm thường `< 300ms` (`0` token), không cần bảo trì từ điển phiên âm Việt thủ công, và kết quả xếp hạng kiểm thử được 100% bằng Unit Test.
- **Alternatives considered**:
  - *Lưu thêm cột phiên âm Việt hóa cho 3.813 từ*: Mất công nhập tay lớn, cứng nhắc theo vùng miền (*"vi zít"* vs *"vi dít"*), và vi phạm Nguyên tắc I (cấm sửa 9 cột chuẩn Oxford 3000).
  - *Gọi AI tự động theo debounce trên ô Tìm kiếm thường*: Phá vỡ SLA `< 300ms` của `004-frontend-webapp` và làm cạn quota API chỉ sau vài phút gõ.

---

## 3. Truy xuất ngữ nghĩa `pgvector` cho `lookup_vocabulary` (Read-Only RAG)

- **Decision**: Tạo bảng `vocabulary_embeddings` (`vocabulary_id INT UNIQUE`, `embedding vector(768)`, `content_text TEXT`, chỉ mục `HNSW` với `vector_cosine_ops`) kết hợp **Script nạp vector riêng (`seed:embeddings`)** và **cơ chế suy thoái an toàn (graceful fallback)** khi bảng `vocabulary_embeddings` chưa có vector (rơi về tìm kiếm `unaccent` + `pg_trgm` trên `word` + `vietnamese_meaning`).
- **Rationale**:
  - Bám đúng thiết kế ERD v3.2 (`DATABASE_DESIGN_ERD.md`) và Hiến pháp Điều IV (PostgreSQL 16 + `pgvector` read-only RAG).
  - Cho phép chạy toàn bộ bộ kiểm thử CI/local ngay cả khi máy chưa chạy script tạo embedding bằng Gemini API (không làm gãy `lookup_vocabulary`).
- **Alternatives considered**:
  - *Chạy Vector DB riêng (Pinecone / Qdrant / Chroma)*: Tăng độ phức tạp hạ tầng không cần thiết, trái Hiến pháp Điều IV (đã chuẩn hóa trên `pgvector/pgvector:pg16`).

---

## 4. Đồng bộ Tìm kiếm thường (`GET /api/v1/vocabularies/search`) Tương thích ngược

- **Decision**: Nâng cấp `VocabularyService.searchVocabularies` và `SearchVocabDto` trong `back-end/src/modules/vocabulary/` để hỗ trợ:
  - `q` tùy chọn (nếu truyền `q`, hỗ trợ đồng thời: khớp tiền tố `LOWER(word) LIKE 'q%'`, khớp nghĩa tiếng Việt không dấu qua PostgreSQL `unaccent` / hàm chuẩn hóa `immutable_unaccent`, và gợi ý gần đúng `pg_trgm` khi kết quả chính xác ít).
  - Các bộ lọc tùy chọn: `level` (`A1..B2`), `partOfSpeech` (`n`, `v`, `adj`, `adv`, `prep`... khớp linh hoạt có/không có dấu chấm `.`), `topicId`, `page`, `limit` (`1..50`).
  - **Tương thích ngược 100% với `001-vocabulary-data`**: Khi client gọi dạng cũ `GET /api/v1/vocabularies/search?q=close` (không truyền `page`), vẫn trả mảng `VocabularyItem[]` và giữ nguyên hành vi `400` khi `q` rỗng mà không có bộ lọc nào (hoặc khi truyền `page`/filter thì `vocabularyApi.normalizeSearchResponse` ở Frontend đã hỗ trợ cả 2 định dạng).
- **Rationale**: Khắc phục phát hiện `I2` từ bước `speckit-analyze`, đảm bảo Tìm kiếm thường đáp ứng chuẩn `FR-009` của `004-frontend-webapp` với độ trễ `< 300ms` mà không làm vỡ bất kỳ test nào của `001-vocabulary-data`.
- **Alternatives considered**:
  - *Giữ nguyên chỉ tìm `LOWER(word) LIKE 'q%'` ở Backend và tải hết 3.813 từ về Frontend để lọc*: Tốn băng thông tải ban đầu và không đúng kiến trúc tìm kiếm phía máy chủ.

---

## 5. Kiểm soát Hạn mức (Rate Limit & Daily Quota) & Lưu trữ Hội thoại

- **Decision**:
  - **Hạn mức 2 tầng trên Redis (`ioredis` đã có sẵn)**:
    - **Cửa sổ phút (Anti-spam)**: `ai:rate:min:<userId>:<YYYYMMDDHHmm>` — tối đa **5 lượt/phút** (`TTL = 65s`). Áp dụng cho cả Chatbot AI và Tìm kiếm nâng cao AI (nếu vượt trả HTTP `429 Too Many Requests` kèm `retryAfterSeconds`).
    - **Cửa sổ ngày (`UTC+7`)**: `ai:quota:day:<userId>:<YYYY-MM-DD>` — tối đa **30 lượt gọi AI thực tế/ngày** (`TTL` tới hết ngày `UTC+7` + 60s). **Lượt Tìm kiếm nâng cao trúng Redis Cache (`cached = true`) KHÔNG tăng bộ đếm ngày** (`FR-006`).
  - **Lưu trữ hội thoại bền vững trên PostgreSQL**: Tạo migration `1700000000004-CreateAiChatAndSearchIndexTables.ts` cho 2 bảng `chat_conversations` (`type = 'ai_assistant'`) và `chat_messages` (kèm `tool_calls JSONB`, `feedback_type`, `tokens_used`, `related_vocabulary_id`). Khi gửi tin nhắn vào một cuộc hội thoại, chỉ nạp tối đa **10 tin nhắn gần nhất** làm ngữ cảnh gửi Gemini để kiểm soát chi phí token và độ trễ.
- **Rationale**: Khớp hoàn toàn ERD v3.2, không phát sinh công nghệ ngoài stack, chống spam hiệu quả ở ngưỡng `5 lượt/phút` mà vẫn tối ưu trải nghiệm học nhờ Redis Cache 21 ngày.
- **Alternatives considered**:
  - *Lưu bộ đếm Rate Limit trong RAM (`Map`)*: Mất trạng thái khi restart server và không nhất quán nếu chạy nhiều instance.

---

## 6. Thiết kế Giao diện Frontend (`DictionaryPage` & `AiChatPage`)

- **Decision**:
  - **`DictionaryPage.tsx`**:
    - Giữ nguyên luồng Tìm kiếm thường debounce `150ms` gọi `GET /api/v1/vocabularies/search` (0 gọi AI).
    - Thêm **ô nút chứa icon tìm kiếm màu sắc đặc biệt** (nền gradient tím-indigo nổi bật với icon `Sparkles` + kính lúp) đặt gọn bên phải ô tìm kiếm: khi **hover hoặc focus** sẽ hiển thị tooltip/nhãn nổi **"Tìm kiếm nâng cao (Đoán từ theo âm đọc Việt hóa)"**; trên thiết bị di động (`320px–768px`) có nhãn/badge ngắn gọn dễ nhận biết. Nhấn nút này (hoặc nhấn `Enter` khi đang bật chế độ nâng cao) mới gọi `POST /api/v1/ai-chat/phonetic-lookup`.
    - Khi Tìm kiếm thường trả về **0 kết quả** (và chuỗi `q` không rỗng): tự động **sổ ra dòng hỗ trợ Tìm kiếm nâng cao** ngay phía dưới ô tìm kiếm (VD: *"Không tìm thấy kết quả cho 'vi zít' — Thử Tìm kiếm nâng cao theo âm đọc bằng AI"*). Chỉ khi học viên nhấn vào dòng này mới gọi API AI.
    - Khu vực kết quả Tìm kiếm nâng cao hiển thị dạng **List Card xếp hạng (`#1`, `#2`, ...)** từ gần âm nhất trở xuống: mỗi card hiển thị từ tiếng Anh, badge `Oxford 3000 • CEFR` (hoặc `Ngoài kho Oxford 3000`), độ khớp âm, lý do gần âm, nút nghe phát âm (`AudioPlayerControls` chuẩn & chậm `0.7×`), nút lưu vào Sổ từ, và danh sách tách bạch từng **từ loại (`part_of_speech`)** kèm nghĩa + câu ví dụ.
  - **`AiChatPage.tsx` & `aiTutor.adapter.ts`**:
    - Nâng cấp `aiTutor.adapter.ts` chuyển sang gọi API thật của `003-ai-chatbot` (`GET/POST/DELETE /api/v1/ai-chat/conversations`, `POST /api/v1/ai-chat/conversations/:id/messages`) khi người dùng đã đăng nhập, hiển thị **Vocabulary Anchor Cards** (nút nghe phát âm, mở trong Tra từ, lưu vào Sổ từ), hiển thị chỉ báo quota còn lại (`X/30 lượt hôm nay`) và xử lý lỗi mạng/429 thân thiện.
- **Rationale**: Đáp ứng chính xác UX người dùng yêu cầu, giữ trải nghiệm thống nhất với thiết kế TailwindCSS của `font-end/web/` và tái sử dụng toàn bộ `AudioPlayerControls`, `savedWordsAdapter`, `CommonUi`.
