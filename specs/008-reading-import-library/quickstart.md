# Quickstart Validation Guide: Nhập Bài Đọc & Thư Viện Cá Nhân (`008-reading-import-library`)

Hướng dẫn kiểm chứng end-to-end sau khi triển khai feature `008-reading-import-library`. Chi tiết schema xem tại [data-model.md](data-model.md) và hợp đồng API xem tại [contracts/openapi.yaml](contracts/openapi.yaml).

---

## 1. Điều kiện tiên quyết

- Docker đang chạy PostgreSQL 16+ (`pgvector/pgvector:pg16`) và Redis.
- File `back-end/.env` đã cấu hình `DATABASE_URL` (hoặc các biến PG), `REDIS_*`, `JWT_SECRET`, `GEMINI_API_KEY`.
- Đã seed kho chuẩn Oxford 3000 (`npm run seed:vocab` trong `back-end/`).

---

## 2. Chạy Migration & Khởi động

```powershell
# Backend
cd back-end
npm install
npm run typeorm:migration:run
npm run start:dev

# Frontend (terminal khác)
cd font-end/web
npm install
npm run dev
```

---

## 3. Kiểm thử Tự động (Unit & Integration)

```powershell
# Backend tests (toàn bộ 11 bộ test của feature: file validator, DOCX XML parser, chunking, extract/commit, practice/SM-2, library/export)
cd back-end
npm test -- "(reading-import|docx-highlight-parser|personal-lesson-chunking|personal-practice|library-export|personal-library)"

# Chạy toàn bộ regression suite backend
npm test

# Chạy benchmark tự động SC-001a (extract <= 15s, commit < 2s) & SC-002 (accuracy >= 85%) trên bộ mẫu 10 tài liệu
npx ts-node tests/perf/reading-import-eval.ts

# Frontend tests (Upload -> Review table -> Commit -> Personal Practice -> Personal Library -> Export)
cd font-end/web
npm test -- reading-import
```

---

## 4. Kịch bản Kiểm chứng End-to-End

1. **Import & Review + UAT đo thời gian SC-001b (< 2 phút) (US1 + US2)**:
   - Bấm giờ từ lúc đăng nhập ứng dụng web → mở mục **Nhập bài đọc**.
   - Tải lên 1 file `.docx` hoặc ảnh chụp bài đọc (1–2 trang) có 5 từ gạch chân kèm ghi chú.
   - Xác nhận bảng xem trước tách đúng 2 nhóm (`Từ bạn đánh dấu` và `Từ gợi ý thêm`), có cảnh báo dòng độ tin cậy thấp (nếu ảnh mờ).
   - Sửa ghi chú 1 từ, bỏ tick 1 từ, đặt tên nguồn `"IELTS Reading Test 1"` và bấm **Lưu vào thư viện**; xác nhận tổng thời gian thao tác người học dưới 2 phút (`SC-001b`).
2. **Gộp từ trùng giữa 2 bài đọc (FR-008 / Q1=A)**:
   - Nhập tiếp `"IELTS Reading Test 2"` có chứa 1 từ trùng `(word, part_of_speech)` với bài 1 nhưng ghi chú khác.
   - Xác nhận response commit báo `mergedCount >= 1`, thư viện chỉ hiển thị 1 dòng duy nhất cho từ đó kèm cả 2 thẻ nguồn bài đọc và ghi chú đã được nối thêm.
3. **Học & Bài tập áp dụng + Ngưỡng qua bài ≥ 80% (US3)**:
   - Bấm **Học ngay** trên bộ từ vừa lưu.
   - Xác nhận hệ thống yêu cầu xem đủ 100% thẻ Flashcard trước khi mở khóa bài tập áp dụng.
   - Gõ từ lệch 1 ký tự → nhận phản hồi *"Gần đúng"* (tính là câu đạt); trả lời trắc nghiệm → đủ 4 đáp án cùng loại từ và cùng chủ đề.
   - Hoàn thành lượt ôn → kiểm tra kết quả **Đạt (≥ 80%)** / **Chưa đạt (< 80%)** và tiến độ SM-2 + Hộp Leitner được cập nhật.
4. **Thư viện Bảng & Xuất 3 định dạng (US4 / Q2)**:
   - Mở **Thư viện Cá nhân**, lọc theo `"IELTS Reading Test 1"`.
   - Bấm **Xuất dữ liệu** lần lượt với `.docx`, `.xlsx`, và `.pdf`.
   - Mở cả 3 tệp tải về và xác nhận tiếng Việt có dấu hiển thị chính xác, bố cục bảng đầy đủ cột.

---

## 5. Xác minh SQL trên PostgreSQL

```sql
-- 1. Kiểm tra 4 bảng mới đã tạo và có dữ liệu sau khi commit
SELECT COUNT(*) AS import_sets FROM user_reading_import_sets;
SELECT COUNT(*) AS personal_vocabs FROM user_reading_vocabularies;
SELECT COUNT(*) AS appearances FROM user_reading_vocab_appearances;
SELECT COUNT(*) AS sm2_rows FROM user_reading_sm2_reviews;

-- 2. Xác nhận không có từ trùng (user_id, word, part_of_speech)
SELECT user_id, word, part_of_speech, COUNT(*)
FROM user_reading_vocabularies
GROUP BY user_id, word, part_of_speech
HAVING COUNT(*) > 1;
-- Kỳ vọng: 0 dòng

-- 3. Xác nhận 100% từ sạch (không số, không ngoặc đơn, không \xa0)
SELECT id, word FROM user_reading_vocabularies
WHERE word ~ '[0-9()]' OR word LIKE '%' || chr(160) || '%';
-- Kỳ vọng: 0 dòng

-- 4. Xác nhận bảng chuẩn Oxford 3000 không bị chỉnh sửa
SELECT COUNT(*) AS oxford_count FROM vocabularies;
```
