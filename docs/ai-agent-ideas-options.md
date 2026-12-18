# Đề xuất các Option cho AI Agent Học Từ Vựng (`003-ai-chatbot`)

> **Mục đích tài liệu:** Tổng hợp 7 ý tưởng tính năng cho Trợ lý AI xuất phát từ các vấn đề thực tế (pain points) của người học tiếng Anh, trình bày dưới dạng **Option** để các thành viên trong nhóm cùng xem, bình chọn phạm vi triển khai và đề xuất mở rộng thêm.
>
> **Ràng buộc kỹ thuật chung (theo Hiến pháp v2.0.0):**
> - Toàn bộ 7 option đều vận hành trong khung **Level 2 Function Calling** (Google Gemini API) với đúng **3 công cụ** (`lookup_vocabulary`, `get_user_study_status`, `generate_quick_quiz`) + **RAG read-only trên `pgvector`**.
> - Không cần tạo thêm bảng CSDL mới (tận dụng `vocabularies`, `vocabulary_embeddings`, `user_vocabulary_progress`, `chat_conversations`, `chat_messages`).
> - AI chỉ hỗ trợ học tập và luyện tập tham khảo, **không** tự ý ghi đè điểm SM-2 hay mở khóa bài học.

---

## 1. Bảng tổng hợp nhanh 7 Options để bình chọn

| Mã | Tên Option | Trọng tâm | Tool sử dụng | Độ phức tạp | Bình chọn |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **Option 1** | Tra ngược theo ý niệm *(Reverse Semantic Lookup)* | Tra từ thông minh | `lookup_vocabulary` (`pgvector`) | Trung bình | `[ ]` |
| **Option 2** | Bản đồ cụm từ theo công thức *(Collocation Cluster Card)* | Collocation | `lookup_vocabulary` + Prompt | Thấp | `[ ]` |
| **Option 3** | Nâng cấp câu theo nấc CEFR *(CEFR Level-Up Paraphraser)* | Paraphrase | `lookup_vocabulary` + `get_user_study_status` | Trung bình | `[ ]` |
| **Option 4** | Học từ qua truyện siêu ngắn 4 câu *(Micro-Story Weaving)* | Ghi nhớ ngữ cảnh | `lookup_vocabulary` + `get_user_study_status` | Thấp | `[ ]` |
| **Option 5** | Quick Quiz điền từ qua ngữ cảnh *(Cloze / Context-Fill Quiz)* | Luyện tập ngữ cảnh | `generate_quick_quiz` | Trung bình | `[ ]` |
| **Option 6** | Mini-Quiz ghép cặp Collocation *(Collocation Slot-Fill Quiz)* | Collocation | `generate_quick_quiz` | Trung bình | `[ ]` |
| **Option 7** | Thử thách nâng cấp đoạn văn 2 câu *(Topic Upgrade Challenge)* | Paraphrase + Collocation | `generate_quick_quiz` + Prompt chấm | Trung bình – Cao | `[ ]` |

---

## 2. Chi tiết từng Option

### Option 1: Tra ngược theo ý niệm *(Reverse Semantic Lookup)*

- **Pain point thực tế:** Người học rơi vào trạng thái *"nhớ nghĩa tiếng Việt mang máng nhưng quên mặt chữ tiếng Anh"* (Tip-of-the-Tongue). Từ điển tra theo từ khóa truyền thống không tìm ra được.
- **Cách AI hoạt động:**
  - Người học mô tả bằng tiếng Việt tự nhiên hoặc câu tiếng Anh khuyết ý (VD: *"Từ gì mức B2 nghĩa là từ bỏ hoặc bỏ mặc giữa chừng ấy nhỉ?"*).
  - AI gọi `lookup_vocabulary` sử dụng truy xuất ngữ nghĩa trên `vocabulary_embeddings` (`pgvector` HNSW), trả về **top 3–5 từ gần nghĩa nhất** trong kho Oxford 3000 (`abandon`, `quit`, `give up`...) kèm so sánh ngắn sắc thái khác nhau để người học chọn đúng từ mình cần.
- **Tích hợp kỹ thuật:** Tận dụng trực tiếp cột vector trong `vocabulary_embeddings` và chỉ mục HNSW đã có trong thiết kế DB.
- **Gợi ý phát triển thêm (tham khảo):**
  - Cho phép lọc kèm cấp độ CEFR hoặc từ loại ngay trong câu hỏi (VD: *"tìm tính từ mức B1..."*).
  - Gắn **Anchor Card** cho từng từ gợi ý để người học bấm nghe phát âm hoặc lưu ngay vào Sổ từ.

---

### Option 2: Bản đồ cụm từ theo công thức *(Collocation Cluster Card)*

- **Pain point thực tế:** Người Việt thường thuộc nghĩa đơn lẻ nhưng ghép từ theo tư duy tiếng Việt (*big rain*, *do a decision*, *drink medicine*, *open the light*).
- **Cách AI hoạt động:**
  - Khi người học tra 1 từ (qua `lookup_vocabulary`), ngoài nghĩa chuẩn, IPA và câu ví dụ từ Oxford 3000, AI hiển thị thêm **khối Collocation theo đúng công thức từ loại** kèm cảnh báo lỗi hay dính.
  - **Ví dụ khi tra `decision` (`noun`, B1):**
    - **Verb + Noun:** `make a decision`, `reach a decision`, `change your decision`
    - **Adj + Noun:** `a tough decision`, `a final decision`, `an informed decision`
    - **Tránh lỗi Vietlish:** ❌ *do a decision* → ✅ *make a decision*
- **Tích hợp kỹ thuật:** Dùng kết quả chuẩn từ `lookup_vocabulary` kết hợp định dạng đầu ra có cấu trúc trong System Prompt; phân loại tin nhắn `feedback_type = 'explanation'`.
- **Gợi ý phát triển thêm (tham khảo):**
  - Thêm nút Quick Chip *"Đặt 1 câu dùng cụm này để AI sửa"* ngay dưới bảng Collocation.
  - Cho phép người học hỏi riêng nhóm giới từ đi kèm (*dependent prepositions*: `depend on`, `harmful to`, `responsible for`).

---

### Option 3: Nâng cấp câu theo nấc CEFR bằng từ Oxford 3000 *(CEFR Level-Up Paraphraser)*

- **Pain point thực tế:** Người học lặp đi lặp lại các từ "an toàn" ở mức A1–A2 (*very important*, *very good*, *a lot of*, *fix*, *think*) dù đã học nhiều từ B1–B2 trên web.
- **Cách AI hoạt động:**
  - Người học nhập một câu đơn giản: *"This problem is very important and we need to fix it fast."*
  - AI gọi `lookup_vocabulary` (kèm semantic search lọc theo `B1`–`B2`) để **neo từ thay thế vào đúng kho Oxford 3000**, trả ra 2 phiên bản nâng cấp theo sắc thái:
    - **Tự nhiên / Giao tiếp:** *"This issue is really **crucial** and we need to **solve** it quickly."*
    - **Trang trọng / Học thuật (B2):** *"This problem is **significant** and requires us to **address** it **rapidly**."*
  - **Cá nhân hóa:** Kết hợp `get_user_study_status` — nếu từ gợi ý là từ học viên đã từng học trên web, AI nhắc thêm: *"💡 Bạn đã học `significant` rồi — thử dùng lại để nhớ lâu hơn nhé!"*
- **Tích hợp kỹ thuật:** Kết hợp `lookup_vocabulary` + `get_user_study_status`; phân loại `feedback_type = 'example_generation'`.
- **Gợi ý phát triển thêm (tham khảo):**
  - Hiển thị thêm kỹ thuật **đổi từ loại (Word-form Shift)** tận dụng kho đa từ loại Oxford 3000 (VD: `decide` v. → `make a decision` n.).
  - Gắn nhãn cấp độ `[B1]`, `[B2]` cạnh mỗi từ được nâng cấp.

---

### Option 4: Học từ theo "Chuyện siêu ngắn 4 câu" *(Micro-Story Weaving)*

- **Pain point thực tế:** Học rời rạc danh sách 15–18 từ trong một bài rất dễ quên sau vài ngày, trong khi não bộ ghi nhớ cốt truyện và tình huống tốt hơn nhiều lần.
- **Cách AI hoạt động:**
  - Người học chọn 5–7 từ vừa học trong bài (hoặc nhờ AI lấy các từ đang nằm ở **Hộp 1 Leitner** qua `get_user_study_status`).
  - AI gọi `lookup_vocabulary` để lấy đúng nghĩa/từ loại chuẩn, rồi dệt thành một **đoạn truyện siêu ngắn 4–5 câu** có độ khó khớp đúng `target_level` (A1–B2) của học viên, **in đậm** các từ mục tiêu kèm bản dịch ẩn (bấm để xem).
  - Cuối truyện, AI hỏi nhanh 1–2 câu kiểm tra hiểu ngữ cảnh của chính đoạn truyện đó.
- **Tích hợp kỹ thuật:** Dùng `get_user_study_status` (lấy `target_level` và danh sách từ yếu nếu cần) + `lookup_vocabulary` + Prompt định dạng truyện ngắn.
- **Gợi ý phát triển thêm (tham khảo):**
  - Cho phép người học chọn phong cách truyện (đời sống sinh viên, công sở IT, du lịch, trinh thám hài).
  - Thêm nút **Nghe đọc đoạn truyện** (Web Speech API sẵn có ở Frontend).

---

### Option 5: Quick Quiz kiểu "Đoán từ qua ngữ cảnh" *(Cloze / Context-Fill Quiz)*

- **Pain point thực tế:** Trắc nghiệm *"Nghĩa tiếng Việt của từ X là gì?"* dễ bị đoán mò theo phản xạ mặt chữ, chưa kiểm tra được khả năng hiểu và chọn từ đúng trong câu thật.
- **Cách AI hoạt động:**
  - Mở rộng kiểu câu hỏi trong `generate_quick_quiz` (vẫn trả đủ 4 phương án A/B/C/D lấy từ kho Oxford 3000 cùng từ loại và chủ đề, xáo trộn bằng Fisher-Yates).
  - Thay vì chỉ hỏi nghĩa, hệ thống sinh câu **điền từ vào chỗ trống (Cloze)** trong câu tiếng Anh tự nhiên để người học phải đọc ngữ cảnh và nhìn vị trí từ loại mới chọn được đáp án đúng.
- **Tích hợp kỹ thuật:** Thêm tham số `quiz_mode: 'meaning' | 'cloze'` vào tool `generate_quick_quiz`.
- **Gợi ý phát triển thêm (tham khảo):**
  - Sau khi học viên trả lời, AI giải thích nhanh *tại sao đáp án đúng hợp ngữ cảnh* và *vì sao 1–2 đáp án nhiễu không hợp*.
  - Cho phép sinh Cloze Quiz từ chính các từ học viên vừa hỏi trong cuộc trò chuyện.

---

### Option 6: Mini-Quiz ghép cặp động từ & giới từ dễ nhầm *(Collocation Slot-Fill Quiz)*

- **Pain point thực tế:** Người học mức A2–B2 mất điểm nhiều nhất ở nhóm động từ nhẹ (*delexical verbs*: `make / do / take / have / pay / give`) và giới từ đi kèm (`depend on`, `interested in`, `responsible for`).
- **Cách AI hoạt động:**
  - Bổ sung chế độ `quiz_mode: 'collocation'` trong `generate_quick_quiz`:
    > *"She finally _____ a decision to study abroad."*
    > `A. did` | `B. made` | `C. gave` | `D. put`
  - Khi học viên chọn sai (VD chọn `A. did`), AI không chỉ báo *"Sai"* mà giải thích ngay quy tắc cụm `make a decision` và gợi ý thêm 1–2 cụm tương tự (`make an effort`, `make a mistake`).
- **Tích hợp kỹ thuật:** Mở rộng `generate_quick_quiz` chọn danh từ/tính từ đích từ Oxford 3000, sinh câu điền cặp collocation chuẩn và chấm phản hồi ở lượt tiếp theo.
- **Gợi ý phát triển thêm (tham khảo):**
  - Phân nhóm câu hỏi theo chủ đề hay gặp lỗi: *Make vs. Do*, *Take vs. Have*, *Verb + Preposition*.

---

### Option 7: Thử thách "Nâng cấp đoạn văn 2 câu theo Chủ đề" *(Topic Upgrade Challenge)*

- **Pain point thực tế:** Học xong một bài 15–18 từ (VD chủ đề *Environment* hay *Education*), người học vẫn lúng túng không biết ghép các từ đó vào một đoạn văn thực tế, đồng thời mở khung chat trống thì lại bí ý tưởng không biết viết gì.
- **Cách AI hoạt động:**
  1. Học viên bấm chip **"Luyện nâng cấp đoạn văn chủ đề [Environment]"**.
  2. AI gọi `generate_quick_quiz` lấy 3 từ mục tiêu của chủ đề đó (VD: `pollution`, `harmful`, `reduce`) rồi đưa ra 1 đoạn siêu ngắn viết bằng tiếng Anh A1 cực đơn giản:
     > *"Factories make a lot of dirty air. This is very bad for our health, so we should make less trash."*
  3. AI giao nhiệm vụ: *"Hãy paraphrase đoạn trên dùng 3 từ: `pollution`, `harmful`, `reduce` (gợi ý collocation: `cause pollution`, `harmful to`, `reduce waste`)."*
  4. Học viên viết lại → AI chấm theo **3 tiêu chí minh bạch**: *(1) Giữ đúng nghĩa gốc*, *(2) Dùng đúng collocation/giới từ*, *(3) Độ tự nhiên & gợi ý bản tối ưu*.
- **Tích hợp kỹ thuật:** Dùng `generate_quick_quiz` để lấy bộ từ mục tiêu theo chủ đề/CEFR + Prompt chấm bài 3 tiêu chí; phân loại `feedback_type = 'grammar_check'`.
- **Gợi ý phát triển thêm (tham khảo):**
  - Cho phép chọn độ khó nâng cấp: *A1 → B1* hoặc *A2 → B2*.
  - Sau khi hoàn thành, gợi ý người học thử thêm 1 chủ đề khác hoặc lưu các từ chưa vững vào Sổ từ.

---

## 3. Gợi ý các gói kết hợp (Combo) để nhóm dễ chốt

- **Combo A — Gọn nhẹ, làm nhanh (4 options):** `Option 1` + `Option 2` + `Option 4` + `Option 5`
  - *Phù hợp nếu ưu tiên tiến độ nhanh:* Tập trung vào tra từ ngữ nghĩa `pgvector`, collocation khi tra từ, nhớ từ qua truyện ngắn và nâng cấp Quick Quiz dạng Cloze.
- **Combo B — Chuyên sâu Paraphrase & Collocation (5 options):** `Option 1` + `Option 2` + `Option 3` + `Option 6` + `Option 7`
  - *Phù hợp nếu muốn tạo điểm nhấn sư phạm rõ rệt:* Đánh thẳng vào nỗi đau viết/nói tự nhiên của người Việt, rất dễ trình diễn ấn tượng khi bảo vệ đồ án.
- **Combo C — Đầy đủ cả 7 options (chia 2 đợt):**
  - **Đợt 1 (P1 – Core):** `Option 1`, `Option 2`, `Option 3`, `Option 5`.
  - **Đợt 2 (P2 – Nâng cao):** `Option 4`, `Option 6`, `Option 7`.

---

## 4. Phiếu chọn & Đề xuất thêm của thành viên

| Thành viên | Các Option chọn (ghi mã 1–7) | Combo ưu tiên (A/B/C) | Ý tưởng mở rộng / Ghi chú thêm |
| :--- | :--- | :---: | :--- |
| Thành viên 1 | | | |
| Thành viên 2 | | | |
| Thành viên 3 | | | |
