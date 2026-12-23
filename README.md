# LexiTag — Website Hỗ trợ Học Từ Vựng Tiếng Anh Thông Minh

> **Đề tài Thực tập Chuyên ngành — Nhóm 51**  
> **Khoa Công nghệ Thông tin — Học viện Nông nghiệp Việt Nam (VNUA)**  
> **Giảng viên hướng dẫn:** Th.S. Nguyễn Thị Huyền

**LexiTag** là nền tảng web học và ôn luyện từ vựng tiếng Anh thông minh theo chuẩn **Oxford 3000 (CEFR A1–B2)**, kết hợp các thuật toán ghi nhớ khoa học (**SM-2**, **Leitner 5 hộp**), thuật toán xử lý chuỗi/phát âm (**Damerau-Levenshtein**, **Soundex/Double Metaphone**), luyện **Nghe & Nói (Dictation)**, luyện **từ loại theo ngữ cảnh (POS-Cloze)** và hệ sinh thái **AI (Gemini / OpenRouter + `pgvector`)**.

---

## 1. Tính năng nổi bật

### Học tập & Lộ trình Oxford 3000 (CEFR A1–B2)
- **Kho từ vựng chuẩn hóa:** 138 bài học (2.303 thẻ từ), 4.537 URL phát âm US/UK, phân bổ 15–18 từ/bài tối ưu tải nhận thức.
- **Chu trình sư phạm 2 bước:** Học nạp kiến thức qua **Flashcard 3D** (IPA, audio US/UK, ví dụ song ngữ) → Luyện tập phản xạ (Trắc nghiệm 4 đáp án, Gõ từ, Nghe chép chính tả), mở khóa bài kế tiếp khi đạt >= 80%.

### Thuật toán học tập & chấm điểm thông minh
- **SuperMemo SM-2 + 5 hộp Leitner:** Tự động tính hệ số độ dễ `EF` và chu kỳ ôn tập cá nhân hóa theo chất lượng phản hồi `q` (0–5), đồng bộ trực quan lên 5 hộp Leitner.
- **Damerau-Levenshtein:** Nhận diện lỗi gõ sai <= 1 ký tự hoặc hoán vị 2 ký tự liền kề để phản hồi *"Gần đúng"* thay vì đánh rớt oan.
- **Soundex & Double Metaphone:** Phân biệt lỗi chính tả với lỗi nghe trong bài tập Dictation.
- **Distractor Selection + Fisher-Yates:** Tự động tuyển chọn 3 đáp án nhiễu cùng từ loại/chủ đề và xáo trộn xác suất đồng đều.

### Luyện Nghe & Nói Dictation (`pronunciation`)
- Tích hợp **YouTube InnerTube** cho bài luyện nghe chép chính tả theo ngữ cảnh thực tế.
- Công cụ AI chuyển đổi bài đọc, file Word hoặc hình ảnh sang bài luyện Dictation, hỗ trợ lưu/tiếp tục tiến độ (progress resume), hiệu ứng âm thanh phản hồi và điều khiển audio US/UK mượt mà.

### Luyện Từ Loại theo Ngữ Cảnh (`pos-practice`)
- Hệ thống bài tập **POS-Cloze** (điền đúng dạng từ loại vào ngữ cảnh câu) gắn với bảng **Word Family** (họ từ) và **POS AI Tutor** giải thích chi tiết từng câu.

### AI Chatbot, Từ điển Động & Tra cứu Phiên âm (`ai-chat`, `dictionary-ai`)
- **AI Chatbot (Function Calling + RAG):** Tích hợp Google Gemini / OpenRouter ở cấp độ Tool Use (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`) kết hợp truy xuất ngữ nghĩa trên **`pgvector`**, có guardrail và giới hạn quota theo ngày/phút.
- **Từ điển động & Tra cứu phiên âm:** Chuẩn hóa từ vựng, tra cứu thông minh theo phiên âm và tự động mở rộng kho từ điển.

### Nhập Tài liệu Đọc hiểu bằng AI & Kho từ Cá nhân (`reading-import`)
- Hỗ trợ upload **DOCX / PDF / ảnh** có kiểm tra magic bytes và bóc tách trực tiếp các đoạn highlight từ XML trong `.docx`.
- Trích xuất từ vựng qua **Gemini API** kèm bảng duyệt nháp, luyện tập SM-2 riêng theo bộ tài liệu và xuất kho từ ra **PDF (font tiếng Việt Roboto) / DOCX / XLSX / CSV**.

### Gamification, Trải nghiệm người dùng & Quản trị
- Giao diện gamification (màu sắc trực quan, Dark/Light mode, phím tắt, biểu đồ tiến độ tuần, chuỗi ngày học **Streak**, bảng xếp hạng **Leaderboard**).
- Tác vụ nền **Cron + BullMQ (Redis)** quét streak và gửi email nhắc học tự động.
- Xác thực **JWT (Access/Refresh)**, **Google OAuth 2.0**, quên mật khẩu **OTP 6 số**, đồng bộ lịch sử học/từ đã lưu/thông báo, hệ thống **Ticket hỗ trợ** và **Admin Portal** quản trị toàn diện.

---

## 2. Nhóm thực hiện (Nhóm 51 — Lớp K68CNTTF)

| STT | Thành viên | MSSV | Đóng góp chính trong dự án |
| --- | --- | --- | --- |
| 1 | **Trần Mạnh Hùng** | `687643` | Kiến trúc hệ thống & Spec-Driven workflow, Backend cốt lõi (Auth/OAuth/OTP, thuật toán SM-2/Leitner/Levenshtein/Soundex/Fisher-Yates, Cron/BullMQ), ETL pipeline Oxford 3000, hệ thống Support & Admin Portal, phân hệ Reading Import AI, redesign UI & chuyển đổi OpenRouter, Docker Compose |
| 2 | **Nguyễn Hoài Nam** | `683520` | Xây dựng nền tảng Frontend Web App (React 19, Dashboard, luồng học/ôn tập, Dark mode, US/UK audio, phím tắt, API normalizer), phát triển phân hệ Nghe & Nói Dictation (YouTube InnerTube, AI chuyển tài liệu/ảnh sang bài nghe, progress resume, hiệu ứng âm thanh) |
| 3 | **Trần Đức Văn** | `687875` | Đặc tả SRS, thiết kế ERD & Database schema ban đầu, chuẩn hóa dữ liệu từ vựng A1/B1, phát triển AI Chatbot Gemini (Function Calling + RAG), tra cứu phiên âm & từ điển mở rộng AI, bảng xếp hạng (Leaderboard) và luồng email đặt lại mật khẩu |
| 4 | **Lại Hoàng Vũ** | `687887` | Phát triển phân hệ luyện điền từ loại theo ngữ cảnh (POS-Cloze, Word Family, POS AI Tutor), tối ưu hóa SQL, xây dựng animation giao diện và hỗ trợ phát triển/kiểm thử Frontend |

---

## 3. Công nghệ sử dụng

| Lớp hệ thống | Công nghệ |
| --- | --- |
| **Backend** | NestJS 10, TypeScript, TypeORM, Swagger/OpenAPI, Passport (JWT, Google OAuth 2.0), Nodemailer |
| **Frontend** | React 19, TypeScript, Vite 6, TailwindCSS v4, TanStack Query, React Router v7, Zod |
| **Database & Queue** | PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7, BullMQ |
| **AI & Xử lý tài liệu** | Google Gemini API (`@google/genai`), OpenRouter, `adm-zip`, `fast-xml-parser`, `mammoth`, `pdfmake`, `pdf-lib`, `docx`, `exceljs` |
| **Data Pipeline & Test** | Node.js & Python ETL (`tools/pipeline/`), Jest, Supertest, Vitest, MSW |
| **DevOps** | Docker, Docker Compose, Nginx |

---

## 4. Cấu trúc thư mục

```text
english_vocabulary_practice/
├── back-end/                 # NestJS API, thuật toán học tập, migrations, seeds, Jest tests
│   └── src/modules/          # auth, users, vocabulary, learning, review, algorithm,
│                             # gamification, notifications, support, audit,
│                             # ai-chat, dictionary-ai, pos-practice, pronunciation, reading-import
├── font-end/
│   └── web/                  # React 19 + Vite + TailwindCSS web app & Vitest tests
├── tools/
│   ├── pipeline/             # Pipeline ETL 5 bước chuẩn hóa Oxford 3000 + test từng bước
│   ├── oxford_3000_vocabulary.xlsx
│   ├── lesson_curriculum.json
│   └── audio_url_map.json
├── specs/                    # Đặc tả Spec-Driven Development (001 -> 008: spec, plan, contracts, tasks)
├── docs/                     # Sơ đồ Use Case, ERD và tài liệu thiết kế hệ thống
├── .specify/                 # Hiến pháp kỹ thuật (constitution.md) và cấu hình Spec Kit
└── docker-compose.yml        # PostgreSQL (pgvector), Redis, Backend, Frontend
```

---

## 5. Hướng dẫn cài đặt & chạy

### Yêu cầu môi trường
- **Docker & Docker Compose** (khuyên dùng), hoặc:
- **Node.js >= 20**, **PostgreSQL 16 (pgvector)**, **Redis 7** (nếu chạy local).

### Cách 1: Chạy toàn bộ bằng Docker Compose

1. Tạo file biến môi trường từ mẫu:
   ```powershell
   Copy-Item back-end\.env.example back-end\.env
   Copy-Item font-end\web\.env.example font-end\web\.env
   ```
   Cập nhật các khóa cấu hình trong `back-end/.env` (`JWT_ACCESS_SECRET`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, cấu hình SMTP/YouTube nếu cần).

2. Khởi chạy toàn bộ dịch vụ (Backend tự động chạy migration khi khởi động):
   ```powershell
   docker compose up -d --build
   ```

3. Nạp dữ liệu từ vựng, giáo trình và bộ câu hỏi POS-Cloze lần đầu:
   ```powershell
   docker exec -it vocab-backend node dist/database/seeds/run-seed.js
   docker exec -it vocab-backend node dist/database/seeds/run-lessons-seed.js
   docker exec -it vocab-backend node dist/database/seeds/run-pos-cloze-seed.js
   ```

4. Truy cập ứng dụng:
   - **Web App:** `http://localhost:5173`
   - **Backend API:** `http://localhost:3000/api/v1`
   - **Swagger UI:** `http://localhost:3000/api/docs`
   - **PostgreSQL:** `localhost:5433` · **Redis:** `localhost:6380`

### Cách 2: Chạy Local (Development)

1. Khởi chạy PostgreSQL và Redis bằng Docker:
   ```powershell
   docker compose up -d postgres redis
   ```

2. Chạy Backend:
   ```powershell
   cd back-end
   npm install
   npm run typeorm:migration:run
   npm run seed:vocab
   npm run seed:lessons
   npm run seed:pos-cloze
   npm run start:dev
   ```

3. Chạy Frontend (mở terminal mới):
   ```powershell
   cd font-end\web
   npm install
   npm run dev
   ```

---

## 6. Kiểm thử & Tài liệu tham khảo

```powershell
# Backend unit & integration tests (30 suites)
cd back-end
npm test

# Frontend tests (Vitest)
cd font-end\web
npm test

# Chạy benchmark hiệu năng
cd back-end
npm run bench
```

- [Backend README](./back-end/README.md)
- [Frontend README](./font-end/README.md)
- [Data Tools README](./tools/README.md)
- [Hiến pháp kỹ thuật (Constitution)](./.specify/memory/constitution.md)
- [Đặc tả yêu cầu phần mềm (SRS)](./SOFTWARE_REQUIREMENTS_SPECIFICATION.md)
- [Thiết kế cơ sở dữ liệu (ERD)](./DATABASE_DESIGN_ERD.md)

---

## 7. Lưu ý bảo mật

- Không commit file `.env`, API key (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`), secret JWT hay mật khẩu SMTP lên kho lưu trữ.
- Toàn bộ API phản hồi theo định dạng thống nhất `{ success, data, error }` và có đặc tả OpenAPI trong `specs/<feature>/contracts/`.
