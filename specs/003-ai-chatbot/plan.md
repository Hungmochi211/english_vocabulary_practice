# Implementation Plan: Trợ lý Ảo Chatbot AI & Tìm kiếm Nâng cao Phiên âm Việt hóa (`003-ai-chatbot`)

**Branch**: `003-ai-chatbot` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-ai-chatbot/spec.md`

---

## Summary

Xây dựng trọn gói (End-to-End theo từng phase) phân hệ **Trợ lý Ảo Chatbot AI Level 2** và **Tìm kiếm Nâng cao theo Phiên âm Việt hóa** trên nền kiến trúc NestJS + PostgreSQL 16 (`pgvector`, `pg_trgm`, `unaccent`) + Redis + ReactJS:
- **Backend AI (`back-end/src/modules/ai-chat/`)**: Tích hợp Google Gemini API (`@google/genai`, `gemini-3.1-flash-lite` + fallback 3 tầng) ở cấp độ **Level 2 Function Calling** với đúng **3 công cụ read-only** (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`, tối đa 3 lượt gọi công cụ/tin nhắn), lưu bền vững lịch sử hội thoại trên PostgreSQL (`chat_conversations`, `chat_messages`), truy xuất ngữ nghĩa `pgvector` HNSW (`vocabulary_embeddings`), Tìm kiếm nâng cao âm Việt hóa theo luồng **AI Structured Output → Grounding Oxford 3000 → Deterministic Ranking (top 5)** có **Redis Cache 21 ngày (`1814400s`)**, và bộ kiểm soát hạn mức **30 lượt gọi AI/ngày (`UTC+7`) + 5 lượt/phút** (lượt trúng cache không trừ quota ngày).
- **Đồng bộ Tìm kiếm thường (`back-end/src/modules/vocabulary/`)**: Nâng cấp tương thích ngược `GET /api/v1/vocabularies/search` hỗ trợ tìm nghĩa tiếng Việt không dấu (`unaccent`), gợi ý sửa lỗi chính tả (`pg_trgm`) và lọc đa tiêu chí (`level`, `partOfSpeech`, `topicId`) dưới `300ms`, `0` token AI.
- **Tích hợp Frontend Web (`font-end/web/`)**: Gắn **ô chứa icon tìm kiếm màu sắc đặc biệt** (hiện nhãn **"Tìm kiếm nâng cao"** khi trỏ tới) và **dòng hỗ trợ tự động sổ xuống khi tìm thường trả 0 kết quả** trên `DictionaryPage.tsx` (hiển thị list ứng viên xếp hạng từ gần âm nhất kèm phân loại từ, IPA, nút nghe phát âm và ví dụ), đồng thời kết nối `AiChatPage.tsx` vào API hội thoại bền vững thật của `003-ai-chatbot`.

---

## Technical Context

**Language/Version**: TypeScript 5.6 (Node.js 20+ Backend NestJS 10; React 18 + Vite Frontend)  
**Primary Dependencies**:
- Backend: `@nestjs/*`, `typeorm`, `pg`, `ioredis`, `class-validator`, `class-transformer`, `@google/genai` *(gói mới duy nhất)*
- Frontend: `react`, `react-router-dom`, `@tanstack/react-query`, `lucide-react`, `tailwindcss`
**Storage**: PostgreSQL 16 (`pgvector/pgvector:pg16` với `vector`, `pg_trgm`, `unaccent`) + Redis (`ioredis` cho Phonetic Cache 21 ngày & Rate Limit/Quota)  
**Testing**: Jest + Supertest (`back-end/`), Vitest + Testing Library + MSW (`font-end/web/`); giả lập AI qua `AiProviderPort` (`MockAiProvider`) để test 100% deterministic  
**Target Platform**: Web Application (Linux/Docker backend + modern desktop/mobile browsers `320px–1440px+`)  
**Project Type**: Full-stack Web Application (Modular Monolith Backend `back-end/` + SPA Frontend `font-end/web/`)  
**Performance Goals**:
- Tìm kiếm thường (`GET /api/v1/vocabularies/search`): `< 300ms`, `0` lời gọi AI (`SC-005`)
- Tìm kiếm nâng cao trúng Redis Cache: `< 300ms`, `0` lời gọi AI (`SC-005`)
- Hội thoại AI & Tìm kiếm nâng cao chưa cache: 95% hoàn tất `< 5s` (`SC-003`, `SC-005`, timeout Gemini `4.5s`)
**Constraints**:
- Level 2 Function Calling đúng 3 tools (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`), tối đa 3 lượt gọi tool/tin nhắn, tuyệt đối read-only với dữ liệu học tập
- Hạn mức `30 lượt gọi AI/ngày (UTC+7)` và `5 lượt/phút`; đầu vào chat `1–1.000` ký tự, truy vấn đoán âm `1–100` ký tự
- Mọi API bọc chuẩn `{ success, data, error }` và có hợp đồng OpenAPI 3.0.3 trong `contracts/openapi.yaml`
**Scale/Scope**: Kho 3.813 bản ghi Oxford 3000 (A1–B2), 16 chủ đề, nhóm sinh viên học tập đồng thời

---

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked after Phase 1 design.*

| Nguyên tắc Hiến pháp (v2.0.0) | Kiểm tra trước thiết kế | Kiểm tra sau thiết kế (Phase 1) | Trạng thái |
| :--- | :--- | :--- | :---: |
| **I. Kho từ vựng & 9 cột chuẩn Oxford 3000** | Không sửa 9 cột bảng `vocabularies`; không lưu binary audio | Migration `1700000000004` chỉ thêm index `pg_trgm`/`unaccent` và 3 bảng mới; audio dùng `audio_url` tĩnh; đoán âm không thêm cột phiên âm Việt | **PASS** |
| **II. Chuẩn mực sư phạm & Thuật toán** | Không ảnh hưởng chu trình 2 bước, SM-2, Leitner, Levenshtein, Soundex | `generate_quick_quiz` dùng chung quy tắc lọc cùng loại từ/chủ đề + Fisher-Yates, chỉ mang tính tham khảo (`US3-AS4`), không chạm SM-2/Streak/mở khóa | **PASS** |
| **III. Test trước & Given/When/Then** | Mọi kịch bản nghiệm thu đều phải có test tự động, viết test trước | Thiết kế `AiProviderPort` để mock Gemini 100% deterministic; toàn bộ `US1`, `US1B`, `US2`, `US3`, `US4` và ranking biên đều kiểm thử tự động được | **PASS** |
| **IV. Hợp đồng API & Ranh giới Kiến trúc** | OpenAPI 3.0.3, envelope `{ success, data, error }`, Level 2 đúng 3 tools + `pgvector` read-only | Đã ban hành [contracts/openapi.yaml](./contracts/openapi.yaml); khóa cứng danh sách 3 tools; `PhoneticLookupService` gắn trong `lookup_vocabulary`; cấm vòng lặp tự trị | **PASS** |
| **V. Bảo mật cơ bản & Đơn giản trước** | `.env` cho `GEMINI_API_KEY`, DTO `class-validator`, YAGNI | Không dùng LangChain/framework phức tạp; dùng trực tiếp `@google/genai` + Redis `ioredis` sẵn có; lọc Prompt Injection và khóa chặt theo `user.id` từ JWT | **PASS** |
| **VI. Phân định ranh giới thư mục** | Backend trong `back-end/`, Frontend trong `font-end/`, không sửa chéo ngoài phạm vi | Toàn bộ file sửa/tạo khu trú đúng trong `back-end/src/modules/ai-chat/`, `back-end/src/modules/vocabulary/`, `back-end/src/database/migrations/` và `font-end/web/src/features/{dictionary,ai-chat}/` | **PASS** |

---

## Project Structure

### Documentation (this feature)

```text
specs/003-ai-chatbot/
├── spec.md                  # Đặc tả đã chốt sau speckit-clarify (16/16 checklist pass)
├── plan.md                  # File kế hoạch kiến trúc này
├── research.md              # Phase 0: Quyết định kỹ thuật (@google/genai, Phonetic Pipeline, Cache/RateLimit)
├── data-model.md            # Phase 1: Schema PostgreSQL (3 bảng mới + index) & khóa Redis
├── quickstart.md            # Phase 1: Hướng dẫn cài đặt & kịch bản kiểm chứng E2E + SQL
├── contracts/
│   └── openapi.yaml         # Phase 1: Hợp đồng API chuẩn OpenAPI 3.0.3
├── checklists/
│   └── requirements.md      # Checklist chất lượng spec (16/16 pass)
└── tasks.md                 # Phase 2: Sẽ được sinh bởi /speckit-tasks
```

### Source Code (repository root)

```text
back-end/
├── .env.example                                              # Thêm biến GEMINI_* và AI_* quota/TTL
├── package.json                                              # Thêm @google/genai + script seed:embeddings
├── src/
│   ├── app.module.ts                                         # Đăng ký AiChatModule
│   ├── config/
│   │   └── ai.config.ts                                      # Cấu hình biến môi trường Gemini & hạn mức AI
│   ├── database/
│   │   ├── migrations/
│   │   │   └── 1700000000004-CreateAiChatAndSearchIndexTables.ts
│   │   └── seeds/
│   │       └── embedding.seeder.ts                           # Nạp vocabulary_embeddings (pgvector) có thể chạy lại idempotent
│   └── modules/
│       ├── vocabulary/                                       # Đồng bộ Tìm kiếm thường tương thích ngược (FR-013)
│       │   ├── dto/search-vocab.dto.ts
│       │   └── services/vocabulary.service.ts
│       └── ai-chat/                                          # Module mới của Feature 003
│           ├── ai-chat.module.ts
│           ├── ai-chat.controller.ts                         # REST endpoints theo contracts/openapi.yaml
│           ├── dto/
│           │   ├── create-conversation.dto.ts
│           │   ├── send-message.dto.ts
│           │   └── phonetic-lookup.dto.ts
│           ├── providers/
│           │   ├── ai-provider.interface.ts                  # Port cho Gemini & MockAiProvider
│           │   └── gemini.provider.ts                        # Gọi @google/genai (Function Calling + Structured Output)
│           ├── services/
│           │   ├── ai-quota.service.ts                       # Redis Rate Limit (5/phút) & Daily Quota (30/ngày UTC+7)
│           │   ├── ai-guardrail.service.ts                   # Lọc Prompt Injection, lạc đề & độ dài input
│           │   ├── ai-tools.service.ts                       # Thực thi đúng 3 tools read-only (lookup_vocabulary, get_user_study_status, generate_quick_quiz)
│           │   ├── phonetic-lookup.service.ts                # Pipeline đoán âm Việt hóa + Redis Cache 21 ngày + Grounding + Ranking
│           │   └── ai-chat.service.ts                        # Điều phối hội thoại bền vững PostgreSQL + tối đa 3 tool calls/turn
│           └── utils/
│               └── phonetic-ranking.util.ts                  # Hàm xếp hạng xác định (FR-010) dễ unit-test
└── tests/
    ├── helpers/
    │   └── mock-ai.provider.ts
    ├── unit/
    │   ├── phonetic-ranking.util.spec.ts
    │   ├── ai-quota.service.spec.ts
    │   ├── ai-guardrail.service.spec.ts
    │   ├── ai-tools-lookup.spec.ts
    │   ├── ai-tools-study-status.spec.ts
    │   └── ai-tools-quick-quiz.spec.ts
    └── integration/
        ├── vocabulary-search-upgrade.e2e-spec.ts
        ├── ai-phonetic-lookup.e2e-spec.ts
        └── ai-chat.e2e-spec.ts

font-end/web/
├── src/
│   ├── types/models.ts                                       # Bổ sung kiểu PhoneticLookupResult, AiQuotaStatus
│   ├── services/
│   │   ├── api/aiChat.api.ts                                 # Client gọi /ai-chat/* (conversations, messages, quota, phonetic-lookup)
│   │   └── adapters/aiTutor.adapter.ts                       # Nâng cấp nối trực tiếp API máy chủ thật của 003-ai-chatbot
│   └── features/
│       ├── dictionary/
│       │   ├── DictionaryPage.tsx                            # Ô icon Tìm kiếm nâng cao màu đặc biệt (hover/focus tooltip) + dòng hỗ trợ khi 0 kết quả
│       │   └── PhoneticResultsPanel.tsx                      # List Card ứng viên xếp hạng #1..#5 tách từ loại, IPA, audio & ví dụ
│       └── ai-chat/
│           └── AiChatPage.tsx                                # Hiển thị quota ngày/phút, Anchor Cards, xử lý 429/503 thân thiện
└── tests/
    └── integration/
        ├── dictionary-advanced-search.test.tsx
        └── ai-chat-server.test.tsx
```

**Structure Decision**: Giữ nguyên kiến trúc 2 thư mục gốc (`back-end/` và `font-end/web/`) theo Hiến pháp Điều VI, tổ chức triển khai theo **5 Phase rõ ràng** để kiểm chứng độc lập từng chặng:
1. **Phase 1 — Hạ tầng Dữ liệu & Tìm kiếm thường**: Migration `1700000000004`, nâng cấp `GET /api/v1/vocabularies/search` tương thích ngược `001` (tiếng Việt không dấu + `pg_trgm` + lọc đa tiêu chí), và cấu hình `@google/genai` + `AiProviderPort`.
2. **Phase 2 — Tìm kiếm nâng cao Phiên âm Việt hóa (`US1B`)**: `AiQuotaService` (30/ngày + 5/phút), `PhoneticRankingUtil`, `PhoneticLookupService` (Redis Cache 21 ngày + Grounding Oxford 3000) và endpoint `POST /api/v1/ai-chat/phonetic-lookup`.
3. **Phase 3 — Trợ lý AI Level 2 với 3 Tools & Lưu hội thoại bền vững (`US1`, `US2`, `US3`, `US4`)**: `AiToolsService` (3 tools read-only + `pgvector` RAG fallback), `AiGuardrailService`, `AiChatService` và CRUD `/ai-chat/conversations*`.
4. **Phase 4 — Tích hợp Giao diện Web (`font-end/web/`)**: Ô icon Tìm kiếm nâng cao màu đặc biệt + dòng hỗ trợ khi 0 kết quả trên `DictionaryPage.tsx`, `PhoneticResultsPanel.tsx`, và nối `AiChatPage.tsx` vào API thật.
5. **Phase 5 — Kiểm thử Nghiệm thu, Nạp Embedding & Đối soát Done Gate**: Full Jest + Vitest suite, SQL checks theo `quickstart.md`, kiểm thử fallback khi Gemini tắt/timeout.

---

## Complexity Tracking

> Không có vi phạm Hiến pháp nào cần giải trình ngoại lệ. Toàn bộ thiết kế tuân thủ 100% Hiến pháp v2.0.0 với duy nhất 1 thư viện bổ sung (`@google/genai`) đúng chuẩn ngăn xếp Google Gemini API đã phê duyệt.
