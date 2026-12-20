# Feature Specification: Từ điển Mở rộng Động bằng AI (`006-dynamic-ai-dictionary`)

**Feature Directory**: `specs/006-dynamic-ai-dictionary`  
**Status**: Approved (Plan ratified via `implementation_plan.md`)  
**Date**: 2026-12-19

---

## 1. Mục tiêu & Phạm vi

Xây dựng cơ chế **Tra cứu ngữ cảnh & Tự động làm giàu Từ điển Hệ thống bằng AI** khi người học nhấn vào bất kỳ từ tiếng Anh nào chưa có trong kho chuẩn Oxford 3000 (trong các câu luyện tập điền từ loại 4-POS Cloze, câu giải thích/ví dụ do AI tạo, câu tiếng Anh trong Chatbot AI và màn hình tổng kết).

### Phạm vi Đợt 1 (Core — đã duyệt)
1. **Tách bảng dữ liệu mở rộng (`extended_vocabularies` + `word_lookup_aliases`)** trong PostgreSQL 16+, giữ nguyên 100% cấu trúc 9 cột và độ tinh khiết dữ liệu của bảng `vocabularies` (Oxford 3000).
2. **Mở rộng `user_saved_words`** (nullable `vocabulary_id` / `extended_vocabulary_id` kèm ràng buộc `CHECK` đúng 1 FK khác `NULL`) để người học lưu được cả từ Oxford 3000 lẫn từ `Mở rộng AI`.
3. **Tra cứu 5 tầng tiết kiệm token & chống khớp sai** (`POST /api/v1/dictionary/resolve-word`):
   - Tầng 1: Khớp chính xác `vocabularies` (Oxford 3000) — **0 token, 0 quota**.
   - Tầng 2: Khớp chính xác `extended_vocabularies` — **0 token, 0 quota**: nếu `status <> 'rejected'` thì trả bản ghi và tăng `lookup_count`; nếu từ đã bị Admin đánh dấu `status = 'rejected'` thì trả ngay `resolution: "skipped"`, `skipReason: "rejected_by_admin"` (không gọi lại Gemini, giữ nguyên quyết định từ chối cho tới khi Admin tự mở lại).
   - Tầng 3: Khớp `word_lookup_aliases` (`surface_form → lemma`) — **0 token, 0 quota** (nếu trỏ tới bản ghi `extended_vocabularies` có `status = 'rejected'` cũng trả ngay `resolution: "skipped"`, `skipReason: "rejected_by_admin"`).
   - Tầng 4: Local conservative stemmer khớp chính xác DB (loại trừ blacklist `-ly` đổi nghĩa) — **0 token, 0 quota**.
   - Tầng 5: Redis cache (30 ngày) + Redis lock (`SET NX EX 15`) + gọi **single-shot structured JSON** trên Gemini (`classifyContextualWord`, KHÔNG thêm tool thứ 4 cho Chatbot).
4. **Phân loại từ hợp lý & chống rác**:
   - Đưa về dạng nguyên thể sạch (`lemma`), không số, không ngoặc đơn, không `\xa0`.
   - Từ loại thuộc `VALID_PARTS_OF_SPEECH`; chủ đề thuộc đúng 16 `topics.code` chuẩn.
   - Giữ `cefr_level` (`A1–B2`, ánh xạ C1/C2 → `B2`) và lưu `estimated_cefr` (`A1–C2`) để hiển thị chính xác.
   - Chặn tên riêng, từ viết tắt, số, chuỗi vô nghĩa (`shouldPersist: false`).
   - Chống lộ đáp án ô trống (`hasBlank: true`).
   - Không lưu nhị phân âm thanh (Blob/Base64); chỉ lưu `audio_url VARCHAR(500) NULL`.
5. **Tích hợp giao diện Đợt 1**:
   - Component dùng chung `InteractiveSentenceLookup`.
   - `InteractiveClozeSentence.tsx`, `PosAiHelpPanel.tsx` (`exampleWithSelectedWord.en`), `PosClozePracticePage.tsx` (summary `completedSentence`), `AiChatPage.tsx` (câu/cụm tiếng Anh trong tin nhắn AI), `DictionaryPage.tsx` (tìm kiếm gộp + bộ lọc nguồn `Tất cả | Oxford 3000 | Mở rộng AI` + badge + bookmark).
6. **API Admin cơ bản**: `GET / PATCH / DELETE /api/v1/admin/extended-vocabularies` để duyệt/chỉnh sửa/ẩn từ mở rộng.

### Ngoài phạm vi Đợt 1 (Đợt 2)
- Giao diện Admin Portal quản lý từ mở rộng.
- Tích hợp click từng từ vào `SrsFlashcardStage.tsx`, `TypingQuestionStage.tsx`, và nút thêm từ trên `PhoneticResultsPanel.tsx`.

---

## 2. User Stories & Kịch bản Nghiệm thu (Given / When / Then)

### US1 — Tra cứu chính xác không khớp sai & tiết kiệm quota AI
- **US1-AS1:** **Given** từ `"predict"` tồn tại trong `vocabularies`, **When** học viên gọi `POST /api/v1/dictionary/resolve-word` với `word: "predict"`, **Then** hệ thống trả ngay `sourceType: "oxford_3000"`, `resolution: "oxford_hit"`, **không gọi Gemini** và **không trừ quota AI ngày hay giới hạn phút**.
- **US1-AS2:** **Given** từ `"launched"` chưa có bản ghi nguyên văn nhưng `"launch"` có trong `vocabularies`, **When** học viên click `"launched"`, **Then** local stemmer khớp chính xác `"launch"` trong Oxford 3000, trả `aliasFrom: "launched"`, `sourceType: "oxford_3000"`, **0 token AI**.
- **US1-AS3:** **Given** từ `"hardly"` là trạng từ có nghĩa khác `"hard"`, **When** local stemmer chạy cho `"hardly"`, **Then** hệ thống **không** tự quy chiếu về `"hard"` (blacklist chống stem sai).
- **US1-AS4:** **Given** từ `"sustainability"` đã được lưu trước đó trong `extended_vocabularies`, **When** học viên khác click `"sustainability"`, **Then** hệ thống trả ngay `sourceType: "ai_extension"`, `resolution: "extended_hit"`, tăng `lookup_count` lên 1 và **0 token AI**.

### US2 — AI dịch nghĩa, phân loại hợp lý & tự động lưu vào từ điển hệ thống
- **US2-AS1:** **Given** từ `"sustainability"` chưa có trong `vocabularies`, `extended_vocabularies`, `word_lookup_aliases`, **When** học viên click `"sustainability"` trong câu ngữ cảnh, **Then** hệ thống gọi Gemini `classifyContextualWord` (JSON schema nghiêm ngặt), hậu kiểm deterministic (từ sạch, POS hợp lệ, topic thuộc 16 chủ đề chuẩn, IPA `/.../`), lưu vào `extended_vocabularies` (`status = 'pending_review'`), trả `resolution: "created_by_ai"`, trừ đúng 1 lượt quota ngày, và **số dòng bảng `vocabularies` không thay đổi**.
- **US2-AS2:** **Given** từ `"employees"` chưa khớp local stem hoặc AI lemmatize động từ bất quy tắc `"sought" → "seek"` (trong khi `"seek"` đã có trong Oxford 3000), **When** AI trả `lemma: "seek"`, **Then** hệ thống **không** nhân bản vào `extended_vocabularies`, chỉ ghi `word_lookup_aliases (sought → seek)` và trả bản ghi Oxford 3000 (`resolution: "alias_matched"`).
- **US2-AS3:** **Given** AI phân loại một từ ở trình độ `C1` hoặc `C2`, **When** ghi vào PostgreSQL, **Then** `cefr_level` lưu `'B2'` (tương thích `cefr_level_enum`) và `estimated_cefr` lưu `'C1'` hoặc `'C2'`.
- **US2-AS4:** **Given** học viên click vào tên riêng (`"Vietnam"`), viết tắt (`"don't"`), hoặc chuỗi vô nghĩa (`"123!!"`), **When** xử lý yêu cầu, **Then** hệ thống không ghi bản ghi rác vào `extended_vocabularies` (`resolution: "skipped"`) và cache trường hợp AI skip trên Redis 30 ngày.
- **US2-AS5:** **Given** hai người dùng gửi đồng thời 2 request cho cùng từ mới `"ubiquitous"`, **When** request thứ 1 giữ Redis lock `ai:dict:lock:ubiquitous`, **Then** hệ thống đảm bảo không gọi trùng và không lỗi unique constraint (`ON CONFLICT`).
- **US2-AS6:** **Given** `hasBlank = true` (câu 4-POS Cloze có `_____` chưa kiểm tra), **When** gọi Gemini, **Then** prompt có cờ chống lộ đáp án ô trống và chỉ giải thích từ được nhấn.
- **US2-AS7:** **Given** Gemini trả lỗi 503 hoặc timeout, **When** xử lý yêu cầu, **Then** hệ thống **không** ghi dữ liệu rác vào DB và trả `{ resolution: "ai_unavailable", fallbackMode: true }` kèm thông báo thân thiện.

### US3 — Tìm kiếm, hiển thị nguồn & đánh dấu trong Từ điển
- **US3-AS1:** **Given** từ `"sustainability"` đã được AI thêm vào `extended_vocabularies`, **When** học viên gọi `GET /api/v1/vocabularies/search?q=sustainability&source=all` (hoặc `source=ai_extension`), **Then** kết quả chứa bản ghi đó kèm `sourceType: "ai_extension"`, `estimatedCefr`, `verificationStatus`.
- **US3-AS2:** **Given** người dùng lọc `source=oxford_3000`, **When** tìm `"sustainability"`, **Then** kết quả **không** chứa bản ghi AI mở rộng.
- **US3-AS3:** **Given** học viên đăng nhập bấm lưu một từ mở rộng AI trên trang Từ điển, **When** gọi `POST /api/v1/dictionary/extended/:id/save`, **Then** `user_saved_words` lưu được bản ghi với `extended_vocabulary_id` (`vocabulary_id IS NULL`) và đồng bộ lên Sổ từ đã lưu.

### US4 — Trải nghiệm click từng từ dùng chung (Frontend)
- **US4-AS1:** **Given** học viên mở câu 4-POS Cloze, **When** click một từ chưa có trong Oxford 3000, **Then** tooltip hiển thị trạng thái đang dịch & phân loại, sau đó hiển thị nghĩa tiếng Việt, từ loại, IPA, chủ đề, huy hiệu `Đã thêm vào Từ điển AI`, nút loa phát âm và liên kết `/dictionary?q=<lemma>`.
- **US4-AS2:** **Given** AI giải thích lỗi sai sinh câu ví dụ `exampleWithSelectedWord.en` hoặc AI Chat trả tin nhắn chứa câu ví dụ tiếng Anh, **When** học viên click vào từ tiếng Anh trong câu đó, **Then** tooltip tra cứu/thêm từ hoạt động giống hệt 4-POS Cloze mà không gạch chân phần tiếng Việt.

### US5 — API Admin kiểm duyệt từ mở rộng
- **US5-AS1:** **Given** Admin đã đăng nhập gọi `GET /api/v1/admin/extended-vocabularies?status=pending_review`, **When** thực hiện `PATCH /api/v1/admin/extended-vocabularies/:id` để sửa nghĩa/POS/chủ đề hoặc duyệt `status: 'verified'`, **Then** dữ liệu cập nhật kèm ghi `audit_logs`. Người học thường gọi endpoint Admin bị từ chối `403`.

---

## 3. Yêu cầu Chức năng (Functional Requirements)

- **FR-001:** Giữ nguyên 100% schema 9 cột và số dòng Oxford 3000 trong `vocabularies`.
- **FR-002:** Không thêm tool thứ 4 vào `ALLOWED_AI_TOOLS`; giữ nguyên `MAX_TOOL_CALLS_PER_TURN = 3`.
- **FR-003:** Cấm lưu Binary Audio vào PostgreSQL (`audio_url VARCHAR(500) NULL`).
- **FR-004:** Mọi bản ghi `extended_vocabularies` phải qua validator sạch (chữ thường, trim, không số, không ngoặc, không `\xa0`, IPA `/.../`, POS hợp lệ, topic thuộc 16 mã chuẩn).
- **FR-005:** Mọi API phản hồi theo envelope chuẩn `{ success, data, error }`.

