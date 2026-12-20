# Feature Specification: Luyện Điền Từ Loại theo Ngữ cảnh (4-POS Cloze) & Trợ giảng AI (`005-contextual-topic-review`)

**Feature Directory**: `specs/005-contextual-topic-review`  
**Status**: Approved (Plan ratified)  
**Date**: 2026-12-19  
**Source Dataset**: `docs/quiz_254_four_pos_by_topic_level.md` (254 họ từ × 4 từ loại `n./v./adj./adv.` × 16 chủ đề × 4 cấp độ `A1–B2`)

---

## 1. Mục tiêu & Phạm vi

Bổ sung phân hệ **Luyện tập phân biệt 4 từ loại (`n.`, `v.`, `adj.`, `adv.`) điền vào chỗ trống theo ngữ cảnh** cùng lớp **Trợ giảng AI sư phạm** giúp học viên:
1. Luyện nhận diện chính xác chức năng ngữ pháp và biến đổi hình thái của 254 họ từ đủ 4 từ loại trong ngữ cảnh thật (bao gồm 84 họ từ đồng mặt chữ như `back`, `fast`, `risk`, `light` và 5 câu khuyết đầu câu).
2. Nhận **Gợi ý Socratic 2 nấc không lộ đáp án** khi phân vân, **Giải thích đối chiếu cá nhân hóa lỗi sai** ngay khi chọn nhầm, và **Bản đồ Họ từ & Cảnh báo Bẫy nghĩa** — tất cả được cache 30 ngày trên Redis để cắt >90% chi phí token.
3. Theo dõi **Ma trận Nhầm lẫn Từ loại 4×4 (POS Confusion Matrix)** từ lịch sử làm bài thực tế trong PostgreSQL và tích hợp đọc/hỏi mượt mà qua đúng **3 công cụ Chatbot AI Level 2** chuẩn Hiến pháp v2.0.0 (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`).

### Phạm vi triển khai Đợt 1 (Core — đã duyệt)
- CSDL PostgreSQL 16+ (5 bảng chuẩn hóa 3NF, không chỉnh sửa 9 cột bảng `vocabularies`).
- Pipeline tạo dữ liệu chuẩn `tools/pos_cloze_254.json` + Seeder idempotent vào PostgreSQL (liên kết `vocabulary_id` cho 510 dạng `OX`, giữ nguyên `NULL` cho 506 dạng `+ext`).
- Module Backend `pos-practice` (lọc đề, tạo phiên xáo trộn Fisher-Yates, nộp bài & lưu vết nhầm lẫn POS, Ma trận nhầm lẫn 4×4, tùy chọn cộng điểm giữ Streak khi làm ≥ 10 câu/ngày mà không đụng SM-2).
- Trợ giảng AI Đợt 1 có Redis Cache (30 ngày, trúng cache không trừ quota ngày):
  1. Gợi ý Socratic 2 nấc (`ai-hint`) có guardrail chống lộ đáp án.
  2. Giải thích đối chiếu lỗi sai cá nhân hóa (`ai-explain-mistake`).
  3. Bản đồ Họ từ & Cảnh báo bẫy nghĩa (`ai-family-map`).
- Mở rộng đúng 3 công cụ Chatbot AI Level 2 (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`) giữ nguyên backward-compatibility 100%.

---

## 2. User Stories & Kịch bản Nghiệm thu (Given / When / Then)

### US1 — Chuẩn hóa dữ liệu & Nạp CSDL PostgreSQL 3NF
- **US1-AS1:** **Given** file `docs/quiz_254_four_pos_by_topic_level.md` và bảng `topics` + `vocabularies` đã được seed, **When** chạy script chuyển đổi `tools/build_pos_cloze_dataset.mjs` và `seedPosClozeBank()`, **Then** PostgreSQL chứa đúng **254** `word_families`, **1.016** `word_family_forms` (**510** `oxford_3000`, **506** `extension` với `vocabulary_id IS NULL`), và **254** `pos_cloze_questions` (84 `requires_pos_label = TRUE`, 5 `capitalize_options = TRUE`).
- **US1-AS2:** **Given** dữ liệu đã được seed 1 lần, **When** chạy lại `seedPosClozeBank()` lần thứ 2, **Then** thao tác hoàn toàn idempotent — số lượng bản ghi vẫn chính xác 254 / 1.016 / 254 và bảng `vocabularies` không bị thay đổi bất kỳ dòng/cột nào.
- **US1-AS3:** **Given** ràng buộc Composite FK `(target_form_id, word_family_id, target_pos)` và các `CHECK` constraints, **When** cố tình chèn câu hỏi thiếu `_____`, chèn `target_form_id` thuộc họ từ khác, hoặc gán `vocabulary_id` cho bản ghi `extension`, **Then** PostgreSQL bắt buộc từ chối lệnh ghi.

### US2 — Tạo phiên luyện tập 4-POS Cloze & Chấm bài ghi nhận Ma trận nhầm lẫn
- **US2-AS1:** **Given** học viên đã đăng nhập chọn bộ lọc (`topicId`, `cefrLevel`, `targetPos`, `mode = 'standard' | 'homograph_focus' | 'weakness_drill'`), **When** gọi `POST /api/v1/pos-practice/attempts/start`, **Then** hệ thống chọn tối đa `count` câu hỏi (mặc định 10, tối đa 30), xáo trộn 4 `word_family_forms` của từng câu bằng **Fisher-Yates Shuffle**, lưu bất biến vào `pos_quiz_attempts.questions_snapshot`, tự gắn nhãn `(n.)/(v.)/(adj.)/(adv.)` cho câu đồng mặt chữ và viết hoa chữ cái đầu cho câu `capitalize_options = TRUE`, đồng thời **ẩn đáp án đúng** trong response trả về.
- **US2-AS2:** **Given** học viên nộp đáp án theo `selectedFormId` (`POST /api/v1/pos-practice/attempts/:attemptId/submit`), **When** câu trả lời hợp lệ, **Then** hệ thống chấm đúng/sai theo `expectedFormId`, ghi nguyên tử vào `pos_quiz_attempt_answers` kèm cặp `(expected_pos, selected_pos)` và `hint_used`, trả về đầy đủ câu hoàn chỉnh, bản dịch tiếng Việt, giải thích ngữ pháp, nghĩa 4 từ loại cùng `phonetic`/`audioUrl` liên kết từ `vocabularies`, và giữ nguyên trạng thái `user_sm2_reviews`.
- **US2-AS3:** **Given** học viên hoàn thành phiên làm bài với số câu đạt ≥ 10 (hoặc cộng dồn trong ngày ≥ 10 câu), **When** hệ thống ghi nhận tiến độ ngày, **Then** `daily_study_logs` và `user_streaks` được cập nhật giữ chuỗi ngày học hợp lệ mà không thay đổi bất kỳ bản ghi SM-2 nào.
- **US2-AS4:** **Given** học viên đã nộp ít nhất 1 phiên luyện tập, **When** gọi `GET /api/v1/pos-practice/confusion-matrix`, **Then** hệ thống trả về Ma trận Nhầm lẫn 4×4 (`expected_pos × selected_pos`), tỷ lệ chính xác theo từng từ loại và top các mẫu `grammar_clue_tag` hay sai nhất.
- **US2-AS5:** **Given** học viên từng làm sai câu hỏi `Q` ở phiên cũ nhưng sau đó đã làm **đúng** lại chính câu `Q` ở lần trả lời gần nhất, **When** khởi tạo phiên chế độ `weakness_drill`, **Then** hệ thống chỉ xét trạng thái lần trả lời mới nhất của mỗi câu (`DISTINCT ON (question_id) ORDER BY created_at DESC, id DESC`), loại `Q` khỏi nhóm ưu tiên câu sai (`tierMissed`) và chỉ ưu tiên các câu vẫn đang sai ở lần gần nhất (`latest.is_correct = FALSE`).
- **US2-AS6:** **Given** học viên làm nhiều phiên liên tiếp ở chế độ `standard` hoặc `homograph_focus` (hoặc phần bù của `weakness_drill`), **When** pool khớp bộ lọc còn đủ câu chưa làm hoặc câu đã làm từ các phiên cũ hơn, **Then** hệ thống phân tầng theo độ gần (`chưa làm` → `đã làm lâu nhất trước`, chia theo từng đợt kích thước `count` và xáo trộn `Fisher-Yates` bên trong từng đợt) để tránh lặp câu giữa các phiên liên tiếp.
- **US2-AS7:** **Given** học viên đang chọn tổ hợp 4 bộ lọc trên Hub (`Chủ đề` + `CEFR` + `Từ loại` + `Chế độ`), **When** tải `GET /api/v1/pos-practice/filters`, **Then** API trả kèm mảng thống kê tổ hợp `combinations` (`topicId`, `cefrLevel`, `targetPos`, `requiresPosLabel`, `count`) giúp Hub tính tức thì số câu khớp: nếu bằng `0` thì khóa nút "Bắt đầu" kèm cảnh báo và nút đặt lại bộ lọc (không để bấm rồi văng lỗi `404`); nếu `0 < matchingCount < count` thì hiển thị rõ số câu thực tế sẽ luyện.

### US3 — Trợ giảng AI Đợt 1 (Socratic Hint, Mistake Diagnosis, Word Family Map) & Redis Cache
- **US3-AS1:** **Given** học viên đang làm câu hỏi `questionId` chưa biết chọn đáp án nào, **When** gọi `POST /api/v1/pos-practice/questions/:questionId/ai-hint` với `tier = 1` hoặc `tier = 2`, **Then** AI trả về gợi ý cú pháp/hậu tố có cấu trúc JSON và **tuyệt đối không lộ tên từ đáp án đúng** (có bộ lọc hậu kiểm guardrail trên Backend).
- **US3-AS2:** **Given** học viên chọn sai `selectedFormId` cho `questionId`, **When** gọi `POST /api/v1/pos-practice/questions/:questionId/ai-explain-mistake`, **Then** AI giải thích cụ thể vì sao `selectedFormId` sai ngữ pháp/nghĩa ở chỗ trống đó, đưa công thức neo của đáp án đúng và 1 câu ví dụ chuẩn dùng chính từ học viên vừa chọn sai.
- **US3-AS3:** **Given** học viên muốn nắm trọn 4 từ loại của họ từ, **When** gọi `POST /api/v1/pos-practice/word-families/:wordFamilyId/ai-map`, **Then** AI trả về cấu trúc biến đổi gốc-hậu tố, phân biệt nghĩa 4 từ loại và cảnh báo bẫy nghĩa đồng mặt chữ (vd `fast v./n. = nhịn ăn`).
- **US3-AS4:** **Given** kết quả AI cho cùng `(questionId, tier)`, `(questionId, selectedFormId)` hoặc `wordFamilyId` đã tồn tại trong Redis Cache (TTL 30 ngày), **When** bất kỳ học viên nào yêu cầu lại, **Then** hệ thống trả về ngay với `cached: true`, **không gọi LLM** và **không trừ hạn mức 30 lượt AI/ngày** (vẫn áp dụng chống spam 5 lượt/phút).

### US4 — Mở rộng 3 Tools Chatbot AI Level 2 (Không thêm tool thứ 4)
- **US4-AS1:** **Given** người học hỏi Chatbot *"Tạo cho mình 5 câu điền từ loại mức B1"*, **When** LLM gọi tool `generate_quick_quiz` với `quizMode: 'pos_cloze'`, **Then** tool truy vấn read-only bảng `pos_cloze_questions` + `word_family_forms`, xáo trộn 4 phương án bằng Fisher-Yates, trả `practiceOnly: true` và giữ tương thích 100% với `quizMode: 'meaning'` mặc định.
- **US4-AS2:** **Given** người học tra 1 từ thuộc 254 họ từ qua `lookup_vocabulary`, **When** tool trả kết quả, **Then** đính kèm thêm thông tin `wordFamily` (đủ 4 POS `n./v./adj./adv.`) mà không phá vỡ bất kỳ trường dữ liệu hiện có nào.
- **US4-AS3:** **Given** người học hỏi *"Mình hay nhầm từ loại nào nhất?"* qua `get_user_study_status`, **When** tool truy vấn tiến độ của đúng `currentUserId` từ JWT, **Then** trả thêm `posPracticeSummary` (tổng câu đã làm, độ chính xác từng POS, cặp nhầm lẫn lớn nhất) mà vẫn bảo đảm mọi truy vấn SQL chỉ đọc và khóa chặt theo `currentUserId`.

---

## 3. Yêu cầu Chức năng (Functional Requirements)

- **FR-001:** Giữ nguyên bất biến cấu trúc 9 cột của `vocabularies`; tuyệt đối không chèn 506 dạng `+ext` vào `vocabularies`.
- **FR-002:** Tách chuẩn hóa 3 tầng `word_families` → `word_family_forms` → `pos_cloze_questions` kèm Composite FK 3 cột `(target_form_id, word_family_id, target_pos)`.
- **FR-003:** Xáo trộn 4 phương án A/B/C/D bằng `fisherYatesShuffle` mỗi khi khởi tạo phiên (`pos_quiz_attempts.questions_snapshot`).
- **FR-004:** Chấm bài bằng `selectedFormId` (không so sánh mặt chữ đơn thuần để xử lý chính xác 84 câu đồng mặt chữ).
- **FR-005:** Tổng hợp Ma trận nhầm lẫn 4×4 và hỗ trợ chế độ `weakness_drill` ưu tiên chọn câu đang ở trạng thái **sai ở lần trả lời gần nhất** (`DISTINCT ON (question_id)` — loại trừ các câu đã làm đúng lại sau đó), sau đó bổ sung câu thuộc nhóm `expected_pos` hay sai nhất và câu còn lại theo thứ tự chống lặp.
- **FR-009:** Chống lặp câu giữa các phiên liên tiếp ở cả `standard`, `homograph_focus` và phần bù của `weakness_drill`: ưu tiên câu chưa từng làm (`fisherYatesShuffle`), sau đó chia các câu đã làm theo thứ tự cũ nhất trước thành từng đợt kích thước `count` và `fisherYatesShuffle` trong từng đợt.
- **FR-010:** Endpoint `GET /api/v1/pos-practice/filters` trả thêm mảng `combinations` (nhóm theo `topicId`, `cefrLevel`, `targetPos`, `requiresPosLabel`) để Frontend Hub kiểm tra tức thì số câu khớp tổ hợp 4 bộ lọc, chặn bấm "Bắt đầu" khi số câu khớp bằng `0` và hiển thị chính xác số câu thực tế khi nhỏ hơn `count`.
- **FR-006:** Ba endpoint trợ giảng AI (`ai-hint`, `ai-explain-mistake`, `ai-family-map`) chạy single-shot structured JSON (không vòng lặp multi-agent), có fallback an toàn nếu LLM trả JSON lỗi hoặc 503.
- **FR-007:** Cache Redis 30 ngày (`2.592.000s`) cho 3 endpoint AI; trúng cache trả `cached: true` và không trừ quota ngày.
- **FR-008:** Giữ nguyên hằng số `ALLOWED_AI_TOOLS = ['lookup_vocabulary', 'get_user_study_status', 'generate_quick_quiz']` và `MAX_TOOL_CALLS_PER_TURN = 3`.
