# Implementation Plan: Từ điển Mở rộng Động bằng AI (`006-dynamic-ai-dictionary`)

**Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

## 1. Constitution Check

| Nguyên tắc | Đánh giá | Cách tuân thủ |
|---|---|---|
| I. Kho từ vựng Oxford 3000 bất biến | PASS | Tách riêng `extended_vocabularies` + `word_lookup_aliases`; không sửa 9 cột hay dữ liệu `vocabularies`, không đụng seeder/distractor/streak. `word` sạch 100%, `audio_url` chỉ URL tĩnh/NULL. |
| II. Chuẩn mực sư phạm & thuật toán | PASS | Không ảnh hưởng SM-2, Leitner, Damerau-Levenshtein, Soundex hay Fisher-Yates của bài học Oxford 3000. |
| III. Test trước (Given/When/Then) | PASS | Viết unit tests (`word-normalizer.spec.ts`, `dictionary-ai.service.spec.ts`) và frontend tests (`InteractiveSentenceLookup.test.tsx`) chạy đỏ trước khi implement (Red → Green → Refactor). |
| IV. Hợp đồng API & Ranh giới AI Level 2 | PASS | OpenAPI 3.0.3 tại `contracts/openapi.yaml`, envelope `{ success, data, error }`. Gemini gọi single-shot structured JSON qua `AiProviderPort.classifyContextualWord`, **không thêm tool thứ 4** vào `ALLOWED_AI_TOOLS`. |
| V. Bảo mật cơ bản & Đơn giản trước | PASS | DTO + `class-validator`, prompt injection isolation (`JSON.stringify`), Redis lock/cache/rate-limit, không hardcode secret. |
| VI. Ranh giới thư mục | PASS | Toàn bộ BE trong `back-end/`, FE trong `font-end/web/`, đặc tả trong `specs/006-dynamic-ai-dictionary/`. |

## 2. Architecture & Component Order

1. **DB Layer**: Migration `1700000000006-CreateExtendedDictionaryTables.ts` (tạo `extended_vocabularies`, `word_lookup_aliases`, mở rộng nullable `user_saved_words.extended_vocabulary_id`).
2. **AI Port**: Bổ sung `classifyContextualWord` trên `AiProviderPort`, `GeminiProvider` (JSON `responseSchema` nghiêm ngặt + `ThinkingLevel.LOW` + model fallback sẵn có) và `MockAiProvider`.
3. **Backend Module `dictionary-ai`**:
   - `utils/word-normalizer.util.ts` (normalize, conservative local stemmer với `-ly` blacklist, deterministic validator).
   - `entities/extended-vocabulary.entity.ts`, `entities/word-lookup-alias.entity.ts`.
   - `dto/resolve-word.dto.ts`.
   - `dictionary-ai.service.ts` (5-tier lookup, Redis cache 30d, Redis lock 15s, atomic upsert, alias dedup, save/unsave extended word, admin CRUD + audit log).
   - `dictionary-ai.controller.ts` + `admin-extended-vocab.controller.ts` + `dictionary-ai.module.ts`.
   - Đăng ký `DictionaryAiModule` trong `AppModule`.
4. **Backend Unified Search**: Mở rộng nhẹ `SearchVocabDto` (`source?: 'all' | 'oxford_3000' | 'ai_extension'`) và `VocabularyService.searchVocabularies` + `listSavedWords` để trả gộp cả Oxford 3000 và `Mở rộng AI` (khi `source !== 'oxford_3000'`).
5. **Frontend**:
   - `services/api/dictionaryAi.api.ts`, cập nhật `types/models.ts`, `services/api/vocabulary.api.ts`, `services/adapters/savedWords.adapter.ts`.
   - Shared component `components/common/InteractiveSentenceLookup.tsx`.
   - Tích hợp vào `InteractiveClozeSentence.tsx`, `PosAiHelpPanel.tsx`, `PosClozePracticePage.tsx`, `AiChatPage.tsx`, `DictionaryPage.tsx`.

## 3. Complexity Tracking

- **Không thêm service/queue/infrastructure mới** — tái sử dụng hoàn toàn PostgreSQL 16+, Redis (`REDIS_CLIENT`), `AiChatModule` (`AI_PROVIDER_PORT`, `AiQuotaService`, `AiGuardrailService`), `AuditModule` (global), và `useVocabularyAudio`.

