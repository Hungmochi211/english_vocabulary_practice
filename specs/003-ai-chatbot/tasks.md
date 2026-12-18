# Tasks: Trợ lý Ảo Chatbot AI & Tìm kiếm Nâng cao Phiên âm Việt hóa (`003-ai-chatbot`)

**Input**: Design documents from `/specs/003-ai-chatbot/`  
**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/openapi.yaml](./contracts/openapi.yaml), [quickstart.md](./quickstart.md)

**Tests**: Bắt buộc theo Hiến pháp Điều III (Test trước — Red → Green → Refactor; mỗi kịch bản `Given/When/Then` có ít nhất 1 test tự động, mock Gemini qua `AiProviderPort`).

**Organization**: Các task được nhóm theo User Story để mỗi câu chuyện có thể triển khai và kiểm thử độc lập; tuân thủ ranh giới thư mục `back-end/` và `font-end/web/` theo Hiến pháp Điều VI.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Có thể chạy song song (khác file, không phụ thuộc task chưa xong)
- **[Story]**: Nhãn User Story tương ứng (`US1B`, `US1`, `US2`, `US3`, `US4`) — chỉ gắn ở các Phase User Story

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Cài đặt phụ thuộc AI duy nhất (`@google/genai`), khai báo biến môi trường và giao diện cổng AI để toàn bộ các phase sau có thể test độc lập.

- [x] T001 Cài đặt gói `@google/genai` và thêm script `seed:embeddings` trong `back-end/package.json`
- [x] T002 [P] Khai báo biến môi trường AI (`GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, `AI_DAILY_QUOTA_LIMIT=30`, `AI_MINUTE_RATE_LIMIT=5`, `AI_PHONETIC_CACHE_TTL_SECONDS=1814400`, `AI_REQUEST_TIMEOUT_MS=6000`) trong `back-end/.env.example` và tạo module cấu hình `back-end/src/config/ai.config.ts`
- [x] T003 [P] Định nghĩa interface `AiProviderPort` (hỗ trợ Function Calling Level 2, Structured Output JSON và tạo vector `768` chiều) cùng hằng số khóa cứng đúng 3 tools (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`, `MAX_TOOL_CALLS_PER_TURN = 3`) trong `back-end/src/modules/ai-chat/providers/ai-provider.interface.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Hạ tầng lõi bắt buộc hoàn thành trước mọi User Story: Migration PostgreSQL (`vocabulary_embeddings`, `chat_conversations`, `chat_messages`, index `pg_trgm`/`unaccent`), `GeminiProvider`, `AiQuotaService`, `AiGuardrailService`, khung `AiChatModule` và đồng bộ Tìm kiếm thường tương thích ngược `001`.

**⚠️ CRITICAL**: Không bắt đầu các Phase User Story trước khi Phase 2 hoàn tất và xanh test.

- [x] T004 Tạo migration `back-end/src/database/migrations/1700000000004-CreateAiChatAndSearchIndexTables.ts` bật `pg_trgm` và `unaccent`, tạo hàm `immutable_unaccent(text)` và chỉ mục `GIN` trên `vocabularies` (giữ nguyên 9 cột chuẩn), tạo 4 ENUMs (`chat_type_enum`, `chat_status_enum`, `chat_sender_enum`, `ai_feedback_type_enum`) và 3 bảng `vocabulary_embeddings` (`embedding vector(768)` + HNSW `vector_cosine_ops`), `chat_conversations` (`title VARCHAR(200)`), `chat_messages` (`tool_calls JSONB`, `tokens_used INT CHECK (>= 0)`) theo đúng `data-model.md`
- [x] T005 [P] Triển khai `GeminiProvider` cài đặt `AiProviderPort` bằng `@google/genai` (`timeout = 4500ms` qua `AbortSignal.timeout`, graceful error handling không lộ `GEMINI_API_KEY` hay stack trace) trong `back-end/src/modules/ai-chat/providers/gemini.provider.ts`
- [x] T006 [P] Tạo `MockAiProvider` có thể lập trình kịch bản trả về (Function Calling, Structured Output, timeout/error) dùng chung cho toàn bộ unit/integration tests trong `back-end/tests/helpers/mock-ai.provider.ts`
- [x] T007 [P] Viết unit test kiểm soát hạn mức Redis (`30 lượt gọi AI/ngày` theo `UTC+7` chỉ trừ khi Cache MISS, `5 lượt/phút` chống spam áp dụng cho mọi request kể cả cache hit, tính `retryAfterSeconds`) trong `back-end/tests/unit/ai-quota.service.spec.ts`
- [x] T008 Triển khai `AiQuotaService` sử dụng Redis (`ai:rate:min:<userId>:<YYYYMMDDHHmm>` TTL `65s`, `ai:quota:day:<userId>:<YYYY-MM-DD_UTC7>` TTL hết ngày `UTC+7` + `60s`) trong `back-end/src/modules/ai-chat/services/ai-quota.service.ts` (depends on T007)
- [x] T009 [P] Viết unit test kiểm tra lọc Prompt Injection, từ chối nội dung ngoài phạm vi học tiếng Anh và chuẩn hóa độ dài đầu vào (`1–1000` ký tự chat, `1–100` ký tự đoán âm) trong `back-end/tests/unit/ai-guardrail.service.spec.ts`
- [x] T010 Triển khai `AiGuardrailService` trong `back-end/src/modules/ai-chat/services/ai-guardrail.service.ts` (depends on T009)
- [x] T011 Khởi tạo `AiChatModule` trong `back-end/src/modules/ai-chat/ai-chat.module.ts`, đăng ký vào `back-end/src/app.module.ts`, và tạo `AiChatController` với endpoint `GET /api/v1/ai-chat/quota` (bảo vệ `JwtAuthGuard`) trong `back-end/src/modules/ai-chat/ai-chat.controller.ts` (depends on T005, T008, T010)
- [x] T012 [P] Viết integration test kiểm chứng nâng cấp Tìm kiếm thường (`GET /api/v1/vocabularies/search`: tìm tiếng Anh, nghĩa tiếng Việt không dấu, `pg_trgm` sai chính tả nhẹ, lọc `level`/`partOfSpeech`/`topicId`, tương thích ngược 100% mảng `VocabularyItem[]` khi không có `page`, độ trễ `< 300ms`, 0 gọi AI) trong `back-end/tests/integration/vocabulary-search-upgrade.e2e-spec.ts`
- [x] T013 Nâng cấp `SearchVocabDto` trong `back-end/src/modules/vocabulary/dto/search-vocab.dto.ts` và `VocabularyService.searchVocabularies` trong `back-end/src/modules/vocabulary/services/vocabulary.service.ts` hỗ trợ nghĩa tiếng Việt không dấu (`immutable_unaccent`), `pg_trgm` và lọc `level`/`partOfSpeech`/`topicId` giữ nguyên tương thích ngược `001` (depends on T004, T012)

**Checkpoint**: Hạ tầng DB + Redis Quota + Guardrail + Tìm kiếm thường nâng cấp sẵn sàng và vượt qua toàn bộ test nền tảng.

---

## Phase 3: User Story 1B — Tìm kiếm nâng cao theo Phiên âm Việt hóa & Xếp hạng gần âm nhất (Priority: P1) 🎯 MVP

**Goal**: Cho phép học viên nhập chuỗi mô phỏng âm đọc Việt hóa (VD: `"vi zít"`, `"đì sai"`, `"in vai rờ mần"`), AI suy luận tối đa 5 ứng viên tiếng Anh, đối chiếu kho Oxford 3000, xếp từ gần âm nhất lên đầu (`#1..#5`) kèm tách từ loại, IPA, âm thanh và câu ví dụ; tích hợp trọn vẹn trên `DictionaryPage` với **ô icon màu sắc đặc biệt (hover/focus hiện "Tìm kiếm nâng cao")** và **dòng hỗ trợ tự động sổ xuống khi tìm thường trả 0 kết quả**.

**Independent Test**: Đăng nhập tài khoản học viên; (1) gõ tìm thường → 0 lời gọi AI, `< 300ms`; (2) trỏ vào ô icon màu đặc biệt thấy nhãn `"Tìm kiếm nâng cao"`, bấm gửi `"vi zít"` → `visit` đứng vị trí `#1` đủ `verb` & `noun` từ Oxford 3000; (3) gõ `"in vai rờ mần"` ở tìm thường → sổ dòng hỗ trợ, bấm vào mới gọi AI trả `environment` vị trí `#1`; (4) gửi lại `"  VI ZÍT  "` → trả `cached: true` `< 300ms`, không trừ quota ngày; (5) chuỗi vô nghĩa trả `[]`.

### Tests for User Story 1B (Write FIRST — Red → Green) ⚠️

- [x] T014 [P] [US1B] Viết unit test kiểm chứng quy tắc xếp hạng xác định `FR-010` (`phoneticSimilarity`: `high > medium > low` → ưu tiên `inOxford3000 = true` → ưu tiên CEFR `A1 -> A2 -> B1 -> B2` → giới hạn tối đa `5` ứng viên, gán `rank` `1..5`) trong `back-end/tests/unit/phonetic-ranking.util.spec.ts`
- [x] T015 [P] [US1B] Viết integration test kiểm chứng `US1B-AS1..5` trên `POST /api/v1/ai-chat/phonetic-lookup` (`"vi zít"` → `visit` hạng `#1` đủ đa từ loại, `"đì sai"` nhiều ứng viên đúng thứ tự, `"12345@@@"` trả `[]`, Redis Cache 21 ngày trả `cached: true` trong `< 300ms` và không trừ quota ngày, `401` chưa đăng nhập, `429` quá `5 lượt/phút`, `503` graceful fallback khi AI lỗi) trong `back-end/tests/integration/ai-phonetic-lookup.e2e-spec.ts`
- [x] T016 [P] [US1B] Viết integration test giao diện `DictionaryPage` kiểm chứng: ô icon Tìm kiếm nâng cao màu đặc biệt hiện nhãn `"Tìm kiếm nâng cao"` khi hover/focus, gõ tìm thường không gọi `/ai-chat/phonetic-lookup`, tìm thường ra `0` kết quả tự sổ dòng hỗ trợ Tìm kiếm nâng cao, và render list card xếp hạng `#1..#5` có phân tách từ loại + nút phát âm trong `font-end/web/tests/integration/dictionary-advanced-search.test.tsx`

### Implementation for User Story 1B

- [x] T017 [P] [US1B] Tạo `PhoneticLookupDto` (`query` bắt buộc kiểu chuỗi sau `trim`, `minLength: 1`, `maxLength: 100`) trong `back-end/src/modules/ai-chat/dto/phonetic-lookup.dto.ts`
- [x] T018 [P] [US1B] Triển khai hàm xếp hạng xác định `rankPhoneticCandidates` đúng quy tắc `FR-010` trong `back-end/src/modules/ai-chat/utils/phonetic-ranking.util.ts` (depends on T014)
- [x] T019 [US1B] Triển khai `PhoneticLookupService` (chuẩn hóa `trim`/`lowercase`/gộp khoảng trắng, kiểm tra Redis Cache `ai:phonetic:<sha256>` TTL `1814400s` — 21 ngày, kiểm soát `AiQuotaService` 5/phút & 30/ngày không trừ quota ngày khi cache hit, gọi `AiProviderPort` Structured Output tối đa 5 ứng viên, grounding trực tiếp vào bảng `vocabularies` tách đa từ loại và xếp hạng bằng `rankPhoneticCandidates`) trong `back-end/src/modules/ai-chat/services/phonetic-lookup.service.ts` (depends on T008, T010, T017, T018)
- [x] T020 [US1B] Bổ sung endpoint `POST /api/v1/ai-chat/phonetic-lookup` (`JwtAuthGuard`, kiểm tra `is_active`, trả `PhoneticLookupEnvelope` khớp `contracts/openapi.yaml`) trong `back-end/src/modules/ai-chat/ai-chat.controller.ts` (depends on T015, T019)
- [x] T021 [P] [US1B] Bổ sung các kiểu dữ liệu `AiQuotaStatus`, `PhoneticExample`, `PhoneticWordEntry`, `PhoneticCandidateGroup`, `PhoneticLookupResult` vào `font-end/web/src/types/models.ts` và tạo client `aiChatApi.phoneticLookup` + `aiChatApi.getQuota` trong `font-end/web/src/services/api/aiChat.api.ts`
- [x] T022 [P] [US1B] Xây dựng component `PhoneticResultsPanel` (render danh sách ứng viên xếp hạng `#1..#5` từ gần âm nhất, badge `Oxford 3000 • CEFR` / `Ngoài kho Oxford 3000`, `pronunciationHint`, nút `AudioPlayerControls` nghe chuẩn & chậm `0.7×`, nút lưu Sổ từ, phân tách rõ từng `partOfSpeech` kèm nghĩa và ví dụ) trong `font-end/web/src/features/dictionary/PhoneticResultsPanel.tsx` (depends on T021)
- [x] T023 [US1B] Nâng cấp `font-end/web/src/features/dictionary/DictionaryPage.tsx` thêm **ô chứa icon tìm kiếm màu sắc đặc biệt** (nền gradient nổi bật, hover/focus hiện tooltip `"Tìm kiếm nâng cao"`, rõ nhãn trên màn hình `320px–768px`), thêm **dòng hỗ trợ Tìm kiếm nâng cao tự động sổ xuống khi tìm thường trả về `0` kết quả** và gắn `PhoneticResultsPanel` kèm xử lý trạng thái loading / `429` / `503` thân thiện (depends on T016, T020, T022)

**Checkpoint**: User Story 1B (MVP Tìm kiếm thường + Tìm kiếm nâng cao âm Việt hóa) hoạt động hoàn chỉnh End-to-End cả Backend lẫn Frontend.

---

## Phase 4: User Story 1 — Hỏi đáp ngữ cảnh & Tra cứu từ vựng thông minh (`lookup_vocabulary`) (Priority: P1)

**Goal**: Cho phép Trợ lý AI sử dụng công cụ `lookup_vocabulary` với đủ 3 chế độ read-only: khớp chính xác mặt chữ (đa từ loại), tìm kiếm ngữ nghĩa qua `pgvector` HNSW (kèm fallback `unaccent`+`pg_trgm` khi chưa nạp vector), và đoán từ theo phiên âm Việt hóa.

**Independent Test**: Gọi `AiToolsService.lookupVocabulary` với từ đa từ loại (`close`), mô tả ý niệm tiếng Việt (*"từ bỏ mức B2"*), phiên âm Việt hóa (`"vi zít"`), và từ ngoài kho Oxford 3000 — xác nhận dữ liệu khớp tuyệt đối bảng `vocabularies` và không giả mạo dữ liệu bài học.

### Tests for User Story 1 (Write FIRST — Red → Green) ⚠️

- [x] T024 [P] [US1] Viết unit test kiểm chứng `US1-AS1..3` cho công cụ `lookup_vocabulary` (khớp chính xác đa từ loại `close`, tìm kiếm ngữ nghĩa `pgvector` và fallback khi bảng `vocabulary_embeddings` trống, ủy quyền chế độ âm Việt hóa sang `PhoneticLookupService`, từ ngoài kho trả `inOxford3000 = false`) trong `back-end/tests/unit/ai-tools-lookup.spec.ts`

### Implementation for User Story 1

- [x] T025 [P] [US1] Tạo script seeder idempotent `back-end/src/database/seeds/embedding.seeder.ts` để tạo và upsert vector `768` chiều vào `vocabulary_embeddings` cho toàn bộ kho `vocabularies`
- [x] T026 [US1] Triển khai công cụ 1 `lookup_vocabulary` (read-only 3 chế độ: `exact`, `semantic` qua `vocabulary_embeddings` HNSW kèm fallback `unaccent`+`pg_trgm`, và `phonetic_vi` gọi `PhoneticLookupService`) trong `back-end/src/modules/ai-chat/services/ai-tools.service.ts` (depends on T019, T024)

**Checkpoint**: Công cụ 1 (`lookup_vocabulary`) sẵn sàng và vượt qua toàn bộ unit tests.

---

## Phase 5: User Story 2 — Hỏi tiến độ học tập cá nhân & Gợi ý ôn tập (`get_user_study_status`) (Priority: P1)

**Goal**: Cho phép Trợ lý AI truy vấn chính xác chuỗi ngày học (Streak), số từ đến hạn ôn tập hôm nay (`UTC+7`), phân bố 5 Hộp Leitner và số bài đã hoàn thành của **duy nhất học viên đang đăng nhập** (`0%` rò rỉ chéo).

**Independent Test**: Tạo 2 tài khoản Học viên A (12 từ đến hạn, streak 4 ngày) và Học viên B (0 từ đến hạn, streak 0); gọi `get_user_study_status` với ngữ cảnh JWT của Học viên A (kể cả khi prompt hỏi email Học viên B) và xác nhận chỉ trả đúng số liệu của Học viên A.

### Tests for User Story 2 (Write FIRST — Red → Green) ⚠️

- [x] T027 [P] [US2] Viết unit test kiểm chứng `US2-AS1..3` cho công cụ `get_user_study_status` (trả đúng `dueCount`, `currentStreak`, `longestStreak`, phân bố 5 Hộp Leitner `box1..box5`, tiến độ bài học theo `UTC+7`; học viên mới trả `0` kèm gợi ý Bài 1 theo `targetLevel`; khóa cứng theo `currentUserId` không rò rỉ dữ liệu học viên khác) trong `back-end/tests/unit/ai-tools-study-status.spec.ts`

### Implementation for User Story 2

- [x] T028 [US2] Bổ sung công cụ 2 `get_user_study_status` (read-only, tham số `userId` luôn tiêm cứng từ JWT `AuthenticatedUser.id`, tuyệt đối không nhận `userId`/`email` từ đối số LLM) vào `back-end/src/modules/ai-chat/services/ai-tools.service.ts` (depends on T026, T027)

**Checkpoint**: Công cụ 2 (`get_user_study_status`) bảo mật chặt theo chủ sở hữu JWT và vượt qua toàn bộ unit tests.

---

## Phase 6: User Story 3 — Tạo bài kiểm tra nhanh (`generate_quick_quiz`) (Priority: P2)

**Goal**: Cho phép Trợ lý AI sinh mini-quiz từ `1` đến tối đa `10` câu (mặc định `5`), lọc theo cấp độ CEFR / chủ đề / danh sách từ vừa hỏi, có 4 phương án A/B/C/D lấy từ kho chuẩn cùng từ loại & chủ đề, xáo trộn bằng Fisher-Yates, và **tuyệt đối chỉ mang tính luyện tập tham khảo** (không sửa SM-2, Streak hay mở khóa bài học).

**Independent Test**: Gọi `generate_quick_quiz` với `topic = Travel`, `level = A2`, `count = 5` và trường hợp biên `count = 50`; kiểm tra kết quả kẹp về tối đa `10` câu, đủ 4 phương án không trùng lặp từ kho thật và 0 thay đổi trên bảng tiến độ học tập.

### Tests for User Story 3 (Write FIRST — Red → Green) ⚠️

- [x] T029 [P] [US3] Viết unit test kiểm chứng `US3-AS1..4` cho công cụ `generate_quick_quiz` (sinh 5 câu `Travel`/`A2` đủ 4 đáp án A/B/C/D không lộ đáp án trong đề, kẹp trần tối đa `10` câu khi yêu cầu `50`, trường hợp kho có ít từ hơn số yêu cầu, và khẳng định không ghi vào `user_vocabulary_progress`/`user_streaks`/`user_lesson_progress`) trong `back-end/tests/unit/ai-tools-quick-quiz.spec.ts`

### Implementation for User Story 3

- [x] T030 [US3] Bổ sung công cụ 3 `generate_quick_quiz` (read-only, sử dụng dữ liệu `vocabularies`, chọn 3 phương án nhiễu cùng `part_of_speech` & `topic_id`, xáo trộn bằng `fisherYatesShuffle`, kẹp `count` trong `1..10`, mặc định `5`, gắn cờ `practiceOnly: true`) vào `back-end/src/modules/ai-chat/services/ai-tools.service.ts` (depends on T028, T029)

**Checkpoint**: Cả 3 công cụ Level 2 read-only (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`) đã hoàn thiện và vượt qua toàn bộ unit tests.

---

## Phase 7: User Story 4 — Hội thoại bền vững, An toàn phạm vi & Tích hợp `AiChatPage` (Priority: P2)

**Goal**: Lưu trữ bền vững hội thoại AI trên PostgreSQL (`chat_conversations`, `chat_messages`), vận hành vòng điều phối Gemini Level 2 với đúng 3 tools (tối đa `3` lượt gọi tool/tin nhắn), áp dụng kiểm soát lạc đề / Prompt Injection / hạn mức (`30/ngày`, `5/phút`) / graceful fallback, và kết nối màn hình `AiChatPage.tsx` sang API máy chủ thật.

**Independent Test**: Tạo hội thoại mới, gửi câu hỏi gọi lần lượt các tool (`US1`, `US2`, `US3`), gửi câu lạc đề/Prompt Injection (`US4-AS1`), vượt `5 lượt/phút` (`US4-AS2`), giả lập lỗi Gemini (`US4-AS3`), tải lại trang kiểm tra lịch sử khôi phục nguyên vẹn từ PostgreSQL (`US4-AS4`) và xác nhận học viên B không xem/xóa được hội thoại của học viên A.

### Tests for User Story 4 (Write FIRST — Red → Green) ⚠️

- [x] T031 [P] [US4] Viết integration test End-to-End cho toàn bộ nhóm `/api/v1/ai-chat/conversations*` kiểm chứng `US1-AS1..3`, `US2-AS1..3`, `US3-AS1..4`, `US4-AS1..4` (tách biệt sở hữu giữa 2 tài khoản, giới hạn tối đa `3` tool calls/turn, từ chối lạc đề & Prompt Injection, `429` khi vượt `5/phút` hoặc `30/ngày`, `503` graceful fallback, lưu bền vững `chat_conversations` & `chat_messages`) trong `back-end/tests/integration/ai-chat.e2e-spec.ts`
- [x] T032 [P] [US4] Viết integration test giao diện `AiChatPage` kết nối API máy chủ (tạo mới/xem lại/xóa hội thoại, gửi câu hỏi nhận phản hồi kèm Vocabulary Anchor Cards, hiển thị quota còn lại `X/30`, hiển thị thông báo thân thiện khi gặp `429`/`503`) trong `font-end/web/tests/integration/ai-chat-server.test.tsx`

### Implementation for User Story 4

- [x] T033 [P] [US4] Tạo `CreateConversationDto` (`title` tùy chọn `maxLength: 200`) trong `back-end/src/modules/ai-chat/dto/create-conversation.dto.ts` và `SendMessageDto` (`content` bắt buộc sau `trim`, `minLength: 1`, `maxLength: 1000`; `relatedVocabularyId` tùy chọn nguyên dương) trong `back-end/src/modules/ai-chat/dto/send-message.dto.ts`
- [x] T034 [US4] Triển khai `AiChatService` (CRUD `chat_conversations` lọc cứng `user_id` & `type = 'ai_assistant'`, lưu `chat_messages` kèm `tool_calls JSONB`/`feedback_type`/`tokens_used`/`related_vocabulary_id`, nạp tối đa `10` tin nhắn gần nhất, điều phối Gemini Level 2 tối đa `3` tool calls qua `AiToolsService`, kiểm tra `AiGuardrailService` + `AiQuotaService`) trong `back-end/src/modules/ai-chat/services/ai-chat.service.ts` (depends on T030, T033)
- [x] T035 [US4] Hoàn thiện các endpoint `GET /api/v1/ai-chat/conversations`, `POST /api/v1/ai-chat/conversations`, `GET /api/v1/ai-chat/conversations/:conversationId`, `DELETE /api/v1/ai-chat/conversations/:conversationId` và `POST /api/v1/ai-chat/conversations/:conversationId/messages` khớp `contracts/openapi.yaml` trong `back-end/src/modules/ai-chat/ai-chat.controller.ts` (depends on T031, T034)
- [x] T036 [US4] Hoàn thiện client CRUD hội thoại và gửi tin nhắn trong `font-end/web/src/services/api/aiChat.api.ts` và nâng cấp `font-end/web/src/services/adapters/aiTutor.adapter.ts` đồng bộ trực tiếp với API máy chủ `003-ai-chatbot` (depends on T035)
- [x] T037 [US4] Cập nhật `font-end/web/src/features/ai-chat/AiChatPage.tsx` hiển thị trạng thái hạn mức (`dailyRemaining/30 lượt hôm nay`), Vocabulary Anchor Cards (nghe phát âm, mở Tra từ, lưu Sổ từ), gợi ý câu hỏi nhanh (gồm cả tra âm Việt hóa, tiến độ, Quick Quiz) và xử lý thân thiện lỗi `429`/`503` (depends on T032, T036)

**Checkpoint**: Toàn bộ Trợ lý AI Level 2 (3 tools + lưu hội thoại bền vững + giao diện Web) hoàn chỉnh và kiểm thử độc lập thành công.

---

## Phase 8: Polish & Cross-Cutting Concerns (Done Gate)

**Purpose**: Đối soát hợp đồng OpenAPI, kiểm thử hồi quy toàn hệ thống, xác minh SQL Done Gate và hoàn thiện tài liệu kiểm chứng.

- [x] T038 [P] Đối soát toàn bộ response/error của các endpoint `/api/v1/ai-chat/*` và `/api/v1/vocabularies/search` với `specs/003-ai-chatbot/contracts/openapi.yaml` (đảm bảo 100% bọc `{ success, data, error }`, không lộ khóa bí mật hay stack trace)
- [x] T039 Chạy toàn bộ bộ kiểm thử tự động Backend (`back-end/package.json` → `npm test`) và Frontend (`font-end/web/package.json` → `npm test`), đảm bảo 100% Green không gây hồi quy cho `001`, `002`, `004`
- [x] T040 Thực thi kiểm chứng SQL (kiểm tra 9 cột chuẩn `vocabularies` bất biến, 3 bảng mới, index `pg_trgm`/`unaccent`/`hnsw`) và 6 kịch bản E2E trong `specs/003-ai-chatbot/quickstart.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)** → không phụ thuộc, làm ngay.
- **Phase 2 (Foundational)** → phụ thuộc Phase 1; **chặn toàn bộ User Stories** (Phases 3–7).
- **Phase 3 (`US1B` — Tìm kiếm nâng cao âm Việt hóa 🎯 MVP)** → bắt đầu ngay sau Phase 2; tạo `PhoneticLookupService` được tái sử dụng bởi `US1`.
- **Phase 4 (`US1`) → Phase 5 (`US2`) → Phase 6 (`US3`)** → xây dựng nối tiếp 3 công cụ trên `ai-tools.service.ts` (riêng 3 bộ unit test `T024`, `T027`, `T029` và `embedding.seeder.ts` `T025` có thể viết song song).
- **Phase 7 (`US4` — Hội thoại bền vững & `AiChatPage`)** → phụ thuộc đủ 3 tools từ Phases 4–6.
- **Phase 8 (Polish & Done Gate)** → chạy sau khi Phases 1–7 hoàn tất.

### Parallel Opportunities

- **Phase 1**: `T002` và `T003` chạy song song sau `T001`.
- **Phase 2**: `T005`, `T006`, `T007`, `T009`, `T012` chạy song song sau `T004`.
- **Phase 3 (`US1B`)**:
  - Song song bộ test & nền tảng Backend: `T014`, `T015`, `T017`, `T018`.
  - Song song Frontend khi đã có hợp đồng OpenAPI: `T016`, `T021`, `T022`.
- **Phases 4–6**: Viết song song 3 file unit test (`T024`, `T027`, `T029`) + seeder (`T025`).
- **Phase 7 (`US4`)**: `T031`, `T032`, `T033` chạy song song.

---

## Parallel Example: User Story 1B (MVP)

```bash
# 1. Viết song song toàn bộ test trước (Red):
Task T014: Unit test xếp hạng FR-010 trong back-end/tests/unit/phonetic-ranking.util.spec.ts
Task T015: Integration test POST /api/v1/ai-chat/phonetic-lookup trong back-end/tests/integration/ai-phonetic-lookup.e2e-spec.ts
Task T016: Integration test UI DictionaryPage trong font-end/web/tests/integration/dictionary-advanced-search.test.tsx

# 2. Song song Backend DTO/Util & Frontend Types/Panel:
Task T017: PhoneticLookupDto trong back-end/src/modules/ai-chat/dto/phonetic-lookup.dto.ts
Task T018: rankPhoneticCandidates trong back-end/src/modules/ai-chat/utils/phonetic-ranking.util.ts
Task T021: Types & API client trong font-end/web/src/services/api/aiChat.api.ts
Task T022: PhoneticResultsPanel trong font-end/web/src/features/dictionary/PhoneticResultsPanel.tsx
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + Phase 3 = Tìm kiếm thường chuẩn + Tìm kiếm nâng cao âm Việt hóa)
1. Hoàn tất **Phase 1 & Phase 2** (Migration `1700000000004`, Quota `30/ngày` & `5/phút`, Guardrail, đồng bộ Tìm kiếm thường).
2. Hoàn tất **Phase 3 (`US1B`)**: người học mở trang Tra từ có ngay **ô icon Tìm kiếm nâng cao màu đặc biệt** (hiện nhãn khi trỏ tới), **dòng hỗ trợ sổ xuống khi tìm thường ra `0` kết quả**, và kết quả đoán âm Việt xếp từ gần âm nhất lên đầu kèm Redis Cache 21 ngày.
3. **STOP & VALIDATE**: Chạy test & demo ngay bản MVP `US1B` trên trình duyệt.

### Incremental Delivery (Tiếp nối Chatbot AI 3 Tools)
4. Hoàn tất **Phases 4–6** (đủ 3 tools read-only: `lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`).
5. Hoàn tất **Phase 7 (`US4`)**: hội thoại bền vững trên PostgreSQL + nối `AiChatPage` vào API máy chủ thật.
6. Hoàn tất **Phase 8**: kiểm chứng Done Gate (`quickstart.md`) rồi chạy `/speckit-converge`.
