# LexiTag — Smart English Vocabulary Learning Platform

Nền tảng web hỗ trợ học từ vựng tiếng Anh thông minh theo chuẩn **Oxford 3000 (CEFR A1–B2)**, kết hợp thuật toán ghi nhớ khoa học (**SM-2**, **Leitner 5 hộp**), chấm điểm phản xạ (**Damerau-Levenshtein**, **Soundex/Double Metaphone**), nhập tài liệu đọc hiểu bằng **AI (Gemini/OpenRouter)** và phát triển theo quy trình **Spec-Driven Development**.

---

## 1. Tính năng chính

- **Lộ trình học Oxford 3000 chuẩn hóa (A1–B2):**
  - **138 bài học (2.303 thẻ từ)** chia cân bằng 15–18 từ/bài kèm **4.537 URL phát âm**.
  - Chu trình sư phạm 2 bước: **Học nạp kiến thức** (Flashcard 3D, IPA, audio US/UK, ví dụ song ngữ) → **Luyện tập áp dụng** (Trắc nghiệm, Gõ từ, Nghe chép chính tả), mở khóa bài kế tiếp khi đạt >= 80%.
- **Thuật toán học tập & kiểm tra tự động:**
  - **SuperMemo SM-2 + 5 hộp Leitner:** Lên lịch ôn tập cá nhân hóa theo chất lượng phản hồi `q` (0–5), tự động reset chu kỳ khi quên (`q < 3`).
  - **Damerau-Levenshtein:** Nhận diện lỗi gõ sai <= 1 ký tự hoặc hoán vị 2 ký tự liền kề để phản hồi *"Gần đúng"* thay vì đánh rớt oan.
  - **Soundex & Double Metaphone:** Phân biệt lỗi chính tả với lỗi nghe trong bài Dictation.
  - **Distractor Selection + Fisher-Yates:** Sinh 3 đáp án nhiễu cùng từ loại & chủ đề, xáo trộn đồng đều.
- **Nhập tài liệu đọc hiểu bằng AI & Kho từ cá nhân (`008-reading-import-library`):**
  - Upload **DOCX / PDF / ảnh** có kiểm tra magic bytes và bóc tách trực tiếp các đoạn highlight từ XML trong file `.docx`.
  - Trích xuất từ vựng qua **Gemini API**, màn hình duyệt nháp trước khi lưu, luyện tập SM-2 riêng theo bộ tài liệu và xuất kho từ ra **PDF (font tiếng Việt Roboto) / DOCX / XLSX / CSV**.
- **AI Chatbot, Từ điển & Luyện kỹ năng mở rộng:**
  - Chatbot AI sử dụng Function Calling (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`) kết hợp truy xuất ngữ nghĩa trên `pgvector` (hỗ trợ **Gemini API / OpenRouter**).
  - Tra cứu từ điển mở rộng & phiên âm, luyện điền từ loại (`pos-practice`), luyện Nghe & Nói dictation (`pronunciation`).
- **Gamification, Tác vụ nền & Quản trị:**
  - Chuỗi ngày học (Streak), bảng xếp hạng tuần, biểu đồ tiến độ, lịch sử làm bài chi tiết, từ đã lưu, thông báo đồng bộ server và **Cron + BullMQ (Redis)** nhắc học tự động không chặn luồng chính.
  - Hệ thống ticket hỗ trợ người học và **Admin Portal** quản lý người dùng, kho từ vựng, bài học và yêu cầu hỗ trợ.
- **Xác thực & Bảo mật:**
  - JWT (Access/Refresh token rotation), Google OAuth 2.0, quên/đặt lại mật khẩu bằng **OTP 6 số** qua email, rate limiting, audit log và kiểm tra đầu vào bằng DTO (`class-validator`).

---

## 2. Công nghệ sử dụng

| Lớp hệ thống | Công nghệ |
| --- | --- |
| **Backend** | NestJS 10, TypeScript, TypeORM, Swagger/OpenAPI, Passport (JWT, Google OAuth 2.0), Nodemailer |
| **Frontend** | React 19, TypeScript, Vite 6, TailwindCSS v4, TanStack Query, React Router v7, Zod |
| **Database & Queue** | PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7, BullMQ |
| **AI & Xử lý tài liệu** | Google Gemini API (`@google/genai`), OpenRouter, `adm-zip`, `fast-xml-parser`, `mammoth`, `pdfmake`, `pdf-lib`, `docx`, `exceljs` |
| **Data Pipeline & Test** | Node.js & Python ETL (`tools/pipeline/`), Jest, Supertest, Vitest, MSW |
| **DevOps** | Docker, Docker Compose, Nginx |

---

## 3. Kiến trúc & Cấu trúc thư mục

```text
english_vocabulary_practice/
├── back-end/                 # NestJS API, thuật toán học tập, migrations, seeds, Jest tests
│   └── src/modules/          # auth, users, vocabulary, learning, review, algorithm,
│                             # gamification, notifications, support, audit,
│                             # ai-chat, dictionary-ai, pos-practice, pronunciation, reading-import
├── font-end/
│   └── web/                  # React 19 + Vite + TailwindCSS web app & Vitest tests
├── tools/
│   ├── pipeline/             # Pipeline ETL 5 bước chuẩn hóa Oxford 3000 + unit test từng bước
│   ├── oxford_3000_vocabulary.xlsx
│   ├── lesson_curriculum.json
│   └── audio_url_map.json
├── specs/                    # Tài liệu Spec-Driven Development (001 -> 008: spec, plan, contracts, tasks)
├── docs/                     # Sơ đồ Use Case, ERD và tài liệu thiết kế hệ thống
├── .specify/                 # Hiến pháp dự án (constitution.md) và cấu hình Spec Kit
└── docker-compose.yml        # PostgreSQL (pgvector), Redis, Backend, Frontend
```

---

## 4. Hướng dẫn cài đặt & chạy

### Yêu cầu môi trường
- **Docker & Docker Compose** (khuyên dùng), hoặc:
- **Node.js >= 20**, **PostgreSQL 16 (pgvector)**, **Redis 7** (nếu chạy local).

### Cách 1: Chạy toàn bộ bằng Docker Compose

1. Tạo file biến môi trường từ mẫu:
   ```powershell
   Copy-Item back-end\.env.example back-end\.env
   Copy-Item font-end\web\.env.example font-end\web\.env
   ```
   Cập nhật các biến cần thiết trong `back-end/.env` (`JWT_ACCESS_SECRET`, `GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, cấu hình SMTP nếu test email).

2. Khởi chạy toàn bộ stack (container backend tự chạy migration trước khi start):
   ```powershell
   docker compose up -d --build
   ```

3. Nạp dữ liệu từ vựng và giáo trình lần đầu:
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

## 5. Kiểm thử & Pipeline dữ liệu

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

- Pipeline làm sạch dữ liệu Oxford 3000 nằm trong `tools/pipeline/step1_prepare.js` → `step5_build_curriculum.js` kèm bộ test tương ứng `test_step1.js` → `test_step5.js`.
- Tài liệu chi tiết từng phần:
  - [Backend README](./back-end/README.md)
  - [Frontend README](./font-end/README.md)
  - [Data Tools README](./tools/README.md)
  - [Hiến pháp kỹ thuật (Constitution)](./.specify/memory/constitution.md)

---

## 6. Lưu ý bảo mật

- Không commit file `.env`, API key (`GEMINI_API_KEY`, `YOUTUBE_API_KEY`), secret JWT hay mật khẩu SMTP lên Git.
- Toàn bộ API trả về định dạng thống nhất `{ success, data, error }` và có hợp đồng đặc tả OpenAPI trong `specs/<feature>/contracts/`.
