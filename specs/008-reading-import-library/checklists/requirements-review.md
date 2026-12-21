# Requirements Quality Checklist: Nhập bài đọc và thư viện cá nhân

**Purpose**: Rà độ đầy đủ, rõ ràng, nhất quán và khả năng nghiệm thu của các yêu cầu feature.
**Created**: 2026-12-21
**Feature**: [spec.md](../spec.md)

**Note**: Checklist này đánh giá chất lượng nội dung yêu cầu, không đánh giá trạng thái triển khai.
**Review Ownership**: Reviewer quyết định mục nào đạt yêu cầu chất lượng trước khi đánh dấu `[x]`.
**Marker Semantics**: `[x]` nghĩa là reviewer đã xem xét và xác nhận tiêu chí chất lượng yêu cầu; không có nghĩa code đã hoàn thành.

## Requirement Completeness

- [x] CHK001 - Are supported input formats, file size, page limits, and validation behavior specified consistently for each upload type? [Completeness, Spec §FR-001]
- [x] CHK002 - Are extraction requirements defined for marked vocabulary, handwritten notes, suggested words, source context, and low-confidence results? [Completeness, Spec §FR-002–FR-007]
- [x] CHK003 - Are user-visible outcomes and recovery requirements specified for empty extraction, corrupt files, failed analysis, and retry? [Coverage, Spec §Edge Cases, FR-005]
- [x] CHK004 - Are all required personal vocabulary fields and source appearance fields defined for both Oxford matches and words outside Oxford 3000? [Completeness, Spec §Key Entities, FR-004]
- [x] CHK005 - Are edit and delete consequences for shared vocabulary items, source appearances, and review progress fully specified? [Completeness, Spec §FR-008, FR-012]

## Requirement Clarity and Measurability

- [x] CHK006 - Are “important suggested words” and the selection criteria for system suggestions defined clearly enough to produce consistent acceptance decisions? [Ambiguity, Spec §FR-002]
- [x] CHK007 - Is “low recognition confidence” tied to a defined threshold or an explicitly reviewer-controlled criterion? [Clarity, Spec §FR-007]
- [x] CHK008 - Are the grouping rules for more than 18 words, the 20-word tail, and the 1–14-word feature exception mutually clear for all counts? [Clarity, Spec §FR-010, Constitution §II]
- [x] CHK009 - Are the 85% recognition target and under-two-minute import target defined with a repeatable measurement method and representative input set? [Measurability, Spec §SC-001–SC-002]
- [x] CHK010 - Is the requirement to “immediately” delete temporary uploads defined with an observable completion boundary, including timeouts and process interruption? [Clarity, Spec §FR-005]

## Requirement Consistency

- [x] CHK011 - Do the current no-limit import requirement and the plan’s Redis limits (5 per 10 minutes and 20 per day) agree, and is one source of truth identified? [Conflict, Spec §FR-014, Plan §Technical Context]
- [x] CHK012 - Does the plan’s 15–18-word grouping policy preserve the clarified 1–14-word exception for this feature and match the amended Constitution §II? [Consistency, Spec §FR-010, Plan §Constitution Check]
- [x] CHK013 - Are “immediate” SM-2 integration on save and “sync after starting review” defined consistently as one lifecycle? [Ambiguity, Spec §FR-011, SC-004]

## Scenario and Edge Case Coverage

- [x] CHK014 - Are duplicate-word cases with different parts of speech, conflicting meanings, or repeated source appearances addressed? [Coverage, Spec §FR-003, FR-008, Key Entities]
- [x] CHK015 - Are concurrent edits, repeated save submissions, and deletion while a review session is active covered by requirements? [Gap, Spec §Edge Cases, FR-008, FR-012]
- [x] CHK016 - Are authorization requirements explicit for every read, update, export, and delete path, including access by administrators? [Coverage, Spec §FR-012]
- [x] CHK017 - Are empty filtered exports, export failures, and limits beyond the stated 500-word performance target specified? [Coverage, Spec §FR-013, SC-005]
- [x] CHK018 - Are application-level expectations for accessibility and Vietnamese/English localization defined for upload, review, library, and export flows? [Gap, Spec §User Stories, FR-006, FR-012–FR-013]

## Dependencies and Assumptions

- [x] CHK019 - Are external AI/OCR dependency expectations, timeouts, privacy handling, and service failure outcomes stated without relying on unstated provider behavior? [Dependency, Spec §Edge Cases, Assumptions]
- [x] CHK020 - Are ownership and retention rules for temporary uploads, imported sets, personal vocabulary, and exported files clearly bounded? [Completeness, Spec §FR-005, FR-012–FR-013, Key Entities]

## Notes

- Mark items `[x]` only after reviewer confirms the requirements-quality criterion is satisfied.
- Leave items unchecked when they still require clarification, correction, or reviewer evaluation.
- `$speckit-implement` reads checklist state as a gate and must not modify markers.
- `checklists/requirements.md` is the separate built-in checklist maintained by `$speckit-specify` and `$speckit-clarify`.

## Full Feature Coverage Addendum

- [x] CHK021 - Are acceptance requirements traceable from every OpenAPI operation to one or more user stories, functional requirements, and acceptance scenarios? [Traceability, Spec §User Stories, FR-001–FR-014, Contract §paths]
- [x] CHK022 - Are request and response fields, validation constraints, error cases, and authorization rules specified consistently between the spec and every contract operation? [Consistency, Spec §FR-001–FR-014, Contract §components, §paths]
- [x] CHK023 - Are image, PDF, DOCX, and TXT extraction capabilities and their format-specific limitations separately stated where their behavior differs? [Clarity, Spec §FR-001–FR-002, Plan §Summary]
- [x] CHK024 - Are multi-page input handling, page counting, mixed content, and partial extraction behavior defined for the maximum five-page import? [Coverage, Spec §FR-001, Edge Cases]
- [x] CHK025 - Are the meaning and precedence of handwritten notes, extracted meanings, Oxford definitions, and user edits specified when those values conflict? [Conflict, Spec §FR-002, FR-004, FR-006, Key Entities]
- [x] CHK026 - Are vocabulary normalization and deduplication rules defined for capitalization, inflections, multiword terms, homonyms, and part-of-speech differences? [Clarity, Spec §FR-003, FR-008, Key Entities]
- [x] CHK027 - Are the default selection states for marked and suggested vocabulary, and the outcome when the user selects zero items, explicitly defined? [Completeness, Spec §User Story 2, FR-006]
- [x] CHK028 - Are draft lifetime, cancellation, expiration, and recovery rules defined between extraction preview and commit? [Lifecycle, Spec §User Story 2, FR-005–FR-006]
- [x] CHK029 - Are imported-set lifecycle rules defined for renaming, deleting a source set, and items that appear in multiple source sets? [Lifecycle, Spec §Key Entities, FR-008, FR-012]
- [x] CHK030 - Are review-progress initialization, first review timing, repeated reviews, and deletion effects defined consistently for newly imported and merged words? [Consistency, Spec §FR-008–FR-011, Key Entities]
- [x] CHK031 - Are grouping outcomes specified for every relevant count boundary (0, 1, 14, 15, 18, 19, 20, 21, and larger totals), including Level/Topic partitioning? [Boundary Coverage, Spec §FR-010, Constitution §II]
- [x] CHK032 - Are application-practice requirements complete for answer tolerance, distractor availability, missing audio, and the transition from flashcards to practice? [Completeness, Spec §FR-009, User Story 3]
- [x] CHK033 - Are the file retention and privacy requirements consistent across upload memory, AI-provider processing, logs, temporary files, and generated exports? [Consistency, Spec §FR-005, FR-012–FR-013, Plan §Technical Context]
- [x] CHK034 - Are export column contents, ordering, empty-result behavior, maximum row count, and Vietnamese font support specified consistently across DOCX, XLSX, and PDF? [Clarity, Spec §FR-013, SC-005, Plan §Constraints]
- [x] CHK035 - Are responsive, keyboard-accessibility, screen-reader, and localization requirements either specified for the web flows or explicitly excluded from this feature? [Gap, Spec §User Stories, FR-006, FR-012–FR-013, Plan §Target Platform]

## Remaining Cross-Document Decisions

- [x] CHK036 - Are image page count, DOCX/TXT character limits, 30-second processing timeout, and server-log redaction consistently stated in the spec and plan? [Consistency, Spec §FR-001, FR-005, Plan §Constraints]
- [x] CHK037 - Is the optional `clientRequestId` idempotency behavior defined as a user-visible requirement, including reuse and conflict outcomes, or intentionally left as plan-only detail? [Boundary, Spec §FR-006, FR-008, Plan §Constraints, Contract §Commit]
- [x] CHK038 - Are the fixed export columns and 2,000-item export cap reconciled with the spec’s table-content requirement and 500-item performance target? [Consistency, Spec §FR-013, SC-005, Plan §Constraints]
- [x] CHK039 - Is vocabulary provenance defined when the same word and part of speech is both user-marked and system-suggested in one source set? [Ambiguity, Spec §FR-002–FR-003, Key Entities, Contract §DraftVocabularyItem]
- [x] CHK040 - Are definitions for per-user uniqueness, concurrent updates, and duplicate commits consistent across the entities, plan, and API contract? [Consistency, Spec §FR-008, Key Entities, Plan §Storage, Contract §Commit]
