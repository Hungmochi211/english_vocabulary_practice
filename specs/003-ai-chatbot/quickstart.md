# Quickstart & Validation Guide: `003-ai-chatbot`

**Feature Branch**: `003-ai-chatbot`  
**References**: [spec.md](./spec.md) · [plan.md](./plan.md) · [data-model.md](./data-model.md) · [contracts/openapi.yaml](./contracts/openapi.yaml)

---

## 1. Điều kiện tiên quyết (Prerequisites)

1. Docker đang chạy PostgreSQL 16 (`pgvector/pgvector:pg16`) và Redis (`docker compose up -d` tại thư mục gốc).
2. Dữ liệu Oxford 3000 đã được nạp từ `001-vocabulary-data` (`3.813` bản ghi trong `vocabularies`).
3. Biến môi trường trong `back-end/.env` (đồng bộ mẫu trong `back-end/.env.example`):
   - `GEMINI_API_KEY` (khóa API Google Gemini — **tuyệt đối không commit**)
   - `GEMINI_MODEL=gemini-3.1-flash-lite`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
   - `AI_DAILY_QUOTA_LIMIT=30`
   - `AI_MINUTE_RATE_LIMIT=5`
   - `AI_PHONETIC_CACHE_TTL_SECONDS=1814400`
   - `AI_REQUEST_TIMEOUT_MS=6000`

---

## 2. Chạy Migration & Cài đặt phụ thuộc

```powershell
# 1. Cài đặt SDK Gemini mới trong back-end
cd back-end
npm install

# 2. Chạy migration 1700000000004 (tạo chat_conversations, chat_messages, vocabulary_embeddings, pg_trgm/unaccent indexes)
npm run typeorm:migration:run

# 3. (Tùy chọn khi có GEMINI_API_KEY thật) Nạp vector embeddings cho pgvector RAG
npm run seed:embeddings
```

---

## 3. Kiểm chứng tự động (Automated Test Gates)

```powershell
# Backend Unit + Integration Tests (sử dụng MockAiProvider, không tốn quota Gemini)
cd back-end
npm test

# Frontend Unit + Integration Tests (DictionaryPage Tìm kiếm nâng cao + AiChatPage)
cd ..\font-end\web
npm test
```

**Kỳ vọng:**
- 100% test của `001-vocabulary-data`, `002-backend-core`, `003-ai-chatbot` và `004-frontend-webapp` đều **PASS (Green)**.
- Toàn bộ kịch bản `Given/When/Then` (`US1-AS1..3`, `US1B-AS1..5`, `US2-AS1..3`, `US3-AS1..4`, `US4-AS1..4`) có test bao phủ tương ứng.

---

## 4. Kiểm chứng SQL trên PostgreSQL (Done Gate)

Chạy kiểm tra trực tiếp trên PostgreSQL để xác nhận schema và tính bất biến 9 cột `vocabularies`:

```sql
-- 1. Kiểm tra extension đã kích hoạt
SELECT extname FROM pg_extension WHERE extname IN ('vector', 'pg_trgm', 'unaccent');

-- 2. Kiểm tra 3 bảng mới của 003-ai-chatbot tồn tại
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('vocabulary_embeddings', 'chat_conversations', 'chat_messages');

-- 3. Kiểm tra 9 cột chuẩn của bảng vocabularies KHÔNG bị sửa đổi
SELECT column_name FROM information_schema.columns
WHERE table_name = 'vocabularies'
ORDER BY ordinal_position;

-- 4. Kiểm tra hội thoại AI chỉ lưu type = 'ai_assistant' và có vết tool_calls
SELECT id, user_id, type, title, updated_at FROM chat_conversations ORDER BY updated_at DESC LIMIT 5;
SELECT id, conversation_id, sender, feedback_type, tool_calls, tokens_used FROM chat_messages ORDER BY id DESC LIMIT 10;
```

---

## 5. Kịch bản Kiểm chứng End-to-End trên Trình duyệt & API

1. **Tìm kiếm thường (`< 300ms`, 0 token AI — `FR-009`, `FR-013`, `SC-005`)**:
   - Mở trang **Tra từ** (`/dictionary`), gõ `"moi truong"` hoặc chọn lọc `B1` + `n` → kết quả xuất hiện tức thì `< 300ms`, Network tab chỉ có `GET /api/v1/vocabularies/search`, **không** phát sinh gọi `/ai-chat/phonetic-lookup`.
2. **Tìm kiếm nâng cao bằng ô icon màu sắc đặc biệt (`US1B-AS1`)**:
   - Trỏ chuột (hover/focus) vào **ô chứa icon tìm kiếm màu sắc đặc biệt** trên thanh tìm kiếm → hiện nhãn/tooltip **"Tìm kiếm nâng cao"**.
   - Nhập `"vi zít"` và bấm vào ô icon đó → `POST /api/v1/ai-chat/phonetic-lookup` trả về `visit` ở **vị trí #1**, tách rõ `verb` và `noun` từ Oxford 3000 kèm IPA `/ˈvɪzɪt/`, nút nghe phát âm chuẩn/chậm và câu ví dụ.
3. **Dòng hỗ trợ tự động sổ xuống khi Tìm kiếm thường ra 0 kết quả (`US1B-AS2`)**:
   - Gõ `"in vai rờ mần"` ở Tìm kiếm thường → 0 kết quả → giao diện tự động **sổ ra dòng hỗ trợ Tìm kiếm nâng cao** mà chưa gọi AI.
   - Nhấn vào dòng hỗ trợ đó → AI trả về `environment` ở vị trí #1.
4. **Redis Cache 21 ngày & Không trừ quota ngày (`US1B-AS5`, `FR-006`, `FR-011`)**:
   - Gửi lại `"  VI ZÍT  "` → response trả `"cached": true` trong `< 300ms` và `quota.dailyUsed` không tăng.
5. **Chống spam 5 lượt/phút (`FR-006`, `US4-AS2`)**:
   - Gửi liên tiếp 6 yêu cầu AI trong 1 phút → yêu cầu thứ 6 trả HTTP `429` kèm thông báo tiếng Việt rõ thời điểm hỏi lại.
6. **Trợ lý AI 3 tools + Lưu lịch sử bền vững (`US1`–`US4`)**:
   - Mở trang **Trợ lý AI** (`/ai-chat`), gửi: *"Giải thích từ 'close' kèm ví dụ"*, *"Hôm nay mình cần ôn bao nhiêu từ?"*, *"Tạo 5 câu hỏi nhanh chủ đề Travel mức A2"*.
   - Xác nhận: dữ liệu khớp hoàn toàn với DB cá nhân, Quick Quiz **không** thay đổi SM-2/Streak/mở khóa bài, tải lại trang lịch sử vẫn còn nguyên.
