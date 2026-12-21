# Phase 0 Research: Nhập Bài Đọc, Trích Xuất Từ Vựng & Thư Viện Cá Nhân (`008-reading-import-library`)

**Date**: 2026-12-21  
**Branch**: `008-reading-import-library`

---

## 1. Chiến lược Trích xuất Đầu vào Đa phương thức (Ảnh / PDF / DOCX / TXT)

- **Decision**: Phân nhánh xử lý theo MIME type thật (magic bytes + extension whitelist) trên bộ nhớ RAM (`Multer memoryStorage`, giới hạn ≤ 5 MB, ≤ 5 trang):
  1. **Ảnh (`image/jpeg`, `image/png`, `image/webp`) & PDF scan / PDF có đánh dấu trực quan (`application/pdf`)**: Gửi trực tiếp buffer dạng inline data sang Google Gemini Multimodal (`@google/genai`, model `gemini-2.5-flash`) với `responseMimeType: "application/json"` và `responseSchema` nghiêm ngặt để tách 2 mảng `annotated` (từ có gạch chân/khoanh/highlight + `userNote` viết tay + `confidence`) và `suggested` (từ học thuật/quan trọng theo ngữ cảnh).
  2. **DOCX (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`)**: Giải nén `word/document.xml` bằng `adm-zip` + `fast-xml-parser` (hoặc `jszip`) để trích xuất chính xác 100% các đoạn text nằm trong thẻ `<w:u>` (underline), `<w:highlight>`, hoặc `<w:b>` (bold) cùng câu bao quanh, sau đó gửi danh sách từ + văn bản nhẹ sang Gemini (text-only JSON schema) để chuẩn hóa nguyên thể (lemma), gắn POS chuẩn (`VALID_PARTS_OF_SPEECH`), dịch nghĩa theo ngữ cảnh và bổ sung `suggested`.
  3. **TXT (`text/plain`)**: Đọc UTF-8 trực tiếp, gửi text sang Gemini (text-only JSON schema) để trích xuất `suggested` kèm câu ngữ cảnh.
- **Rationale**:
  - `@google/genai` đã có sẵn trong `back-end/package.json`.
  - Gemini Multimodal đọc được cả chữ in, nét gạch chân/highlight vật lý và chữ viết tay tiếng Việt/Anh trong 1 lượt gọi (single-shot), loại bỏ hoàn toàn nhu cầu dựng pipeline OCR + object detection phức tạp (YAGNI).
  - Tách riêng nhánh parse XML cho DOCX giúp nhận dạng từ gạch chân chính xác tuyệt đối và tiết kiệm tối đa token vision.
  - Không lưu file gốc xuống đĩa lâu dài hay PostgreSQL (tuân thủ tinh thần Hiến pháp cấm lưu Blob/Base64).
- **Alternatives considered**:
  - *Tesseract.js + OpenCV detect nét gạch chân*: Độ chính xác kém với chữ viết tay nghiêng/mờ tiếng Việt, cấu hình native phức tạp trên Windows/Docker.
  - *Lưu file lên S3/MinIO rồi xử lý background worker*: Vượt phạm vi YAGNI cho đề tài sinh viên; với giới hạn ≤ 5 MB và ≤ 5 trang, xử lý đồng bộ (timeout 30s) trong bộ nhớ RAM và giải phóng ngay trong nhánh `finally` là đủ nhanh và đơn giản.

---

## 2. Kiểm tra Số trang PDF & Magic Bytes

- **Decision**:
  - Kiểm tra magic bytes thủ công nhẹ (không phụ thuộc ESM-only package) cho JPEG (`FF D8 FF`), PNG (`89 50 4E 47`), WEBP (`RIFF....WEBP`), PDF (`%PDF-`), DOCX (`PK\x03\x04` kèm kiểm tra tồn tại entry `word/document.xml`), và TXT (UTF-8 hợp lệ không chứa null byte).
  - Với PDF, dùng `pdf-lib` (thuần JS, không cần binary ngoài) để đọc chính xác `pdfDoc.getPageCount()` và từ chối ngay nếu > 5 trang trước khi gọi Gemini.
- **Rationale**: Ngăn chặn spoofing MIME type từ client và chặn file PDF hàng chục trang làm cháy quota/timeout Gemini.
- **Alternatives considered**: `pdf-parse` (thường gặp lỗi bundling với pdfjs legacy trong Jest/NestJS); `pdf-lib` ổn định, nhẹ, chạy mượt cả trên Node 22 và Jest.

---

## 3. Chuẩn hóa Từ vựng & Đối chiếu Oxford 3000

- **Decision**: Tái sử dụng `word-normalizer.util.ts` từ `back-end/src/modules/dictionary-ai/` kết hợp bộ lọc deterministic:
  - Chuyển chữ thường, trim, xóa `\xa0`, xóa số homonym cuối từ, xóa ngoặc đơn giải thích.
  - Chuẩn hóa từ loại về tập `VALID_PARTS_OF_SPEECH` (ví dụ `noun` → `n.`, `verb` → `v.`, `adjective` → `adj.`, `adverb` → `adv.`).
  - Đối chiếu hàng loạt (`IN (...)`) với bảng `vocabularies` (Oxford 3000) theo `(word, part_of_speech)` (fallback theo `word` nếu khác nhẹ POS). Nếu khớp: gán `oxford_vocabulary_id`, lấy sẵn `phonetic`, `audio_url`, `vietnamese_meaning` làm gợi ý mặc định nhưng vẫn ưu tiên giữ `user_note` và `context_sentence` từ bài đọc.
- **Rationale**: Đảm bảo 100% tuân thủ Hiến pháp I (từ sạch, tuyệt đối không sửa bảng `vocabularies`).
- **Alternatives considered**: Gọi `resolve-word` từng từ một → tốn nhiều query tuần tự; query batch `IN` trên PostgreSQL nhanh hơn nhiều.

---

## 4. Chiến lược Gộp Từ Trùng giữa Nhiều Bài Đọc (Q1 = Option A)

- **Decision**: Tách 2 bảng:
  - `user_reading_vocabularies`: lưu duy nhất 1 bản ghi cho mỗi `(user_id, word, part_of_speech)`.
  - `user_reading_vocab_appearances`: bảng liên kết N-N giữa `user_reading_vocabularies` và `user_reading_import_sets`, lưu `origin` (`annotated` | `suggested`), `context_sentence`, `source_note` riêng cho từng bài đọc.
  - Khi commit từ đã tồn tại: dùng PostgreSQL `INSERT ... ON CONFLICT (user_id, word, part_of_speech) DO UPDATE` trong transaction; nối `user_note` mới nếu không rỗng và chưa nằm trong `user_note` cũ (phân cách bằng ` | `), tạo bản ghi appearance mới cho `import_set_id` hiện tại, và giữ nguyên bản ghi SM-2 hiện có.
- **Rationale**: Không trùng lặp thẻ khi ôn SM-2, vẫn lọc được chính xác các từ theo từng bài đọc và giữ được lịch sử ngữ cảnh từng bài.
- **Alternatives considered**: Lưu trùng mỗi bài đọc 1 dòng → gây lặp thẻ SM-2 khó chịu cho người học.

---

## 5. Xuất Dữ liệu (Export) 3 Định dạng: `.xlsx`, `.docx`, `.pdf` (Q2)

- **Decision**:
  - **Excel (`.xlsx`)**: Tái sử dụng `exceljs` (`^4.4.0`) đã có sẵn trong `back-end/package.json`. Định dạng header in đậm, auto-wrap text, độ rộng cột chuẩn, hỗ trợ UTF-8 tiếng Việt tự nhiên.
  - **Word (`.docx`)**: Sử dụng thư viện `docx` (thuần TypeScript/Node, không cần LibreOffice/Word). Xuất tiêu đề bộ từ, ngày xuất, và bảng có viền rõ ràng với font `Arial`/`Calibri` hỗ trợ đầy đủ tiếng Việt.
  - **PDF (`.pdf`)**: Sử dụng `pdfmake` (hoặc `pdfkit`) kèm font TrueType nhúng hỗ trợ đầy đủ tiếng Việt (`Roboto-Regular.ttf`, `Roboto-Medium.ttf` đặt trong `back-end/src/modules/reading-import/assets/fonts/`).
  - Cả 3 định dạng đều xuất trực tiếp từ Backend qua stream/buffer với header `Content-Disposition: attachment; filename="..."` và MIME type chuẩn.
- **Rationale**: Không phụ thuộc trình duyệt hay công cụ ngoài (như Puppeteer/Chromium nặng nề), xuất 500 từ trong < 1–2 giây (vượt mục tiêu SC-005 < 5 giây), đảm bảo không bao giờ lỗi font tiếng Việt.
- **Alternatives considered**:
  - *Puppeteer render HTML → PDF*: Quá nặng cho container Docker sinh viên (~300MB RAM/Chromium).
  - *Export ở phía Frontend*: Khó kiểm soát font tiếng Việt nhất quán cho PDF và làm phình bundle React.

---

## 6. Tích hợp Học tập (Chunking 15–18 từ, Flashcard → Bài tập, SM-2)

- **Decision**:
  - **Chia bài (Chunking theo Hiến pháp v3.1.0)**: gom theo Bộ tài liệu nhập; `N = 0` → `[]`; `1–14` → 1 bài riêng; `15–20` → 1 bài (19–20 vét đuôi); `N > 20` → ưu tiên chia 15–18 (vét đuôi ≤ 20), riêng các khoảng không tách được (`21–29`, `39–44`, `57–59`) chia cân bằng `ceil(N / 18)` bài ≤ 18 từ.
  - **Luồng 2 bước**: Frontend bắt buộc hoàn thành 100% thẻ Flashcard (hiển thị `word`, `phonetic`, `vietnameseMeaning`, `userNote`, `contextSentence`, nút nghe `audioUrl` hoặc Web Speech API chỉ để nghe tham khảo trên Flashcard) trước khi mở khóa bước Bài tập áp dụng (Gõ từ dùng `damerau-levenshtein.util.ts` từ `algorithm/`, Trắc nghiệm 4 phương án dùng `fisher-yates.util.ts` + chọn chặt chẽ 3 distractor **cùng `part_of_speech` và cùng `topic_id`** từ bảng `vocabularies` hoặc tự chuyển sang Gõ từ nếu thiếu distractor, Nghe chép chính tả dùng `phonetic.util.ts` **chỉ** cho các từ có sẵn `audioUrl` chuẩn — từ thiếu `audioUrl` chuyển sang Gõ từ/Trắc nghiệm). Ngưỡng qua bài tập áp dụng tuân thủ Hiến pháp Nguyên tắc I: điểm $\ge 80\%$ (`(exact + near_match) / total * 100`).
  - **SM-2**: Dùng bảng 1-1 `user_reading_sm2_reviews` gắn với `user_reading_vocabularies.id` và gọi trực tiếp `Sm2LeitnerService` trong `back-end/src/modules/algorithm/sm2-leitner.service.ts` để đảm bảo công thức $EF'$ và 5 Hộp Leitner giống hệt lõi hệ thống.
- **Rationale**: Tái sử dụng 100% module thuật toán đã được test kỹ, không đụng phá bảng `user_sm2_reviews` hay `lessons` sẵn có.

---

## 7. Bảo mật, Quyền riêng tư & Chính sách Lượt nhập

- **Decision**:
  - **Không áp dụng giới hạn lượt nhập theo tài khoản** ở phiên bản hiện tại (khớp tuyệt đối FR-014; cơ chế phân tầng tài khoản VIP/thường sẽ tách thành feature riêng sau này).
  - **Timeout & Dọn dẹp bộ nhớ**: Mọi lệnh gọi Gemini extraction đặt timeout cứng 30 giây (`AbortSignal.timeout(30_000)`), giải phóng buffer tải lên trong khối `finally` ngay cả khi lỗi hoặc timeout.
  - **Quyền riêng tư tuyệt đối**: Mọi query trên `user_reading_*` luôn lọc chặt `WHERE user_id = req.user.id` từ JWT; không mở endpoint cho Admin xem/sửa dữ liệu cá nhân.
  - **Chống bấm lưu đúp**: Hỗ trợ trường `clientRequestId` (UUID sinh từ màn hình Preview) kết hợp `request_payload_hash` (SHA-256 trên payload commit chuẩn hóa) trên `user_reading_import_sets`: trùng mã + trùng hash trả kết quả cũ; trùng mã + khác hash trả `409 Conflict`.
- **Rationale**: Tuân thủ chặt chẽ spec đã duyệt (FR-005, FR-008, FR-012, FR-014) mà không phát sinh phức tạp không cần thiết.
