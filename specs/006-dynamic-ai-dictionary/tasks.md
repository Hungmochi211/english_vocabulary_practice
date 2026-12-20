# Tasks: Từ điển Mở rộng Động bằng AI (`006-dynamic-ai-dictionary`)

- [x] T001 [US1] Tạo migration `1700000000006-CreateExtendedDictionaryTables.ts` (bảng `extended_vocabularies`, `word_lookup_aliases`, mở rộng nullable `user_saved_words.extended_vocabulary_id`)
- [x] T002 [P] [US1] Tạo entities `ExtendedVocabulary` và `WordLookupAlias`
- [x] T003 [US2] Mở rộng `AiProviderPort`, `GeminiProvider` (`classifyContextualWord` structured JSON schema + `ThinkingLevel.LOW` + anti-spoiler) và `MockAiProvider`
- [x] T004 [US1] Viết failing unit tests `back-end/tests/unit/word-normalizer.spec.ts` (Red)
- [x] T005 [US2] Viết failing unit tests `back-end/tests/unit/dictionary-ai.service.spec.ts` (Red)
- [x] T006 [US1] Cài đặt `word-normalizer.util.ts` và DTO `resolve-word.dto.ts`
- [x] T007 [US2] Cài đặt `DictionaryAiService`, `DictionaryAiController`, `AdminExtendedVocabController`, `DictionaryAiModule` và đăng ký vào `AppModule`
- [x] T008 [US3] Mở rộng `SearchVocabDto` (`source`) và `VocabularyService` (`searchVocabularies`, `listSavedWords`) để truy vấn gộp `oxford_3000` + `ai_extension`
- [x] T009 [US1] Chạy unit tests backend, `npm run build`, và kiểm tra migration PostgreSQL
- [x] T010 [P] [US4] Tạo `dictionaryAi.api.ts`, cập nhật `models.ts`, `vocabulary.api.ts`, `savedWords.adapter.ts`
- [x] T011 [US4] Xây dựng shared component `InteractiveSentenceLookup.tsx`
- [x] T012 [US4] Tích hợp `InteractiveSentenceLookup` vào `InteractiveClozeSentence.tsx`, `PosAiHelpPanel.tsx`, `PosClozePracticePage.tsx`, `AiChatPage.tsx`
- [x] T013 [US3] Cập nhật `DictionaryPage.tsx` (bộ lọc nguồn, huy hiệu `Mở rộng AI`, nhãn `estimatedCefr`, trạng thái kiểm duyệt, bookmark)
- [x] T014 [US4] Viết & chạy frontend tests (`interactive-sentence-lookup.test.tsx`) + build (`tsc -b && vite build`)
- [x] T015 [US5] Kiểm chứng E2E thực tế trên Docker (`vocab-postgres`, `vocab-redis`, `vocab-backend`, `vocab-frontend`) và xuất `walkthrough.md`
