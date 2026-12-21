# Feature Specification: Nhập Bài Đọc, Trích Xuất Từ Vựng & Thư Viện Cá Nhân (`008-reading-import-library`)

**Feature Branch**: `008-reading-import-library`

**Created**: 2026-12-21

**Status**: Ready for Review

**Input**: User description: "Khi làm bài đọc tiếng Anh trên giấy (chụp ảnh) hoặc trên file tài liệu, người học thường gạch chân/highlight từ mới và viết nghĩa hoặc ghi chú bên cạnh nhưng hay quên hoặc lười chép lại để ôn. Cần tính năng cho phép người dùng nhập (import) file tài liệu hoặc ảnh chụp bài đọc để hệ thống AI nhận dạng các từ đã gạch chân kèm ghi chú viết tay, hoặc gợi ý các từ quan trọng cần học trong bài đọc; sau đó đưa các từ đã duyệt vào hệ thống ôn tập theo các dạng bài tập có sẵn và lưu vào một thư viện bảng từ vựng cá nhân có thể xuất (export) bất cứ lúc nào."

## Clarifications

### Session 2026-12-21

- Q: Nếu bộ từ sau khi lưu có ít hơn 15 từ, bạn muốn hệ thống xử lý thế nào? → A: Cho học bộ từ ít hơn 15 như một ngoại lệ.
- Q: Mỗi người học được phép nhập tối đa bao nhiêu bài đọc trong một khoảng thời gian? → A: Hiện tại không giới hạn; giới hạn theo tài khoản VIP và thường sẽ được bổ sung sau.
- Q: Khi người học xóa một từ khỏi thư viện cá nhân, hệ thống nên xóa từ đó khỏi mọi bài đọc nguồn và xóa luôn tiến độ ôn tập của từ đó không? → A: Xóa mục từ, mọi liên kết nguồn và tiến độ ôn tập của từ đó.
- Q: Người học khác có được xem hoặc chỉnh sửa thư viện từ vựng và bài đọc đã nhập của người dùng không? → A: Không; chỉ chủ sở hữu được xem, sửa, xuất và xóa.
- Q: Nếu phân tích tệp bị lỗi, hệ thống nên xử lý tệp tải lên tạm thời thế nào? → A: Xóa ngay sau khi phân tích kết thúc, kể cả khi thất bại; muốn thử lại thì tải lại.
- Q: Quy tắc cho phép học bộ dưới 15 từ nên áp dụng thế nào so với Hiến pháp dự án? → A: Ngoại lệ chỉ cho feature này; cần cập nhật Hiến pháp dự án để ghi nhận ngoại lệ.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nhập bài đọc từ ảnh chụp hoặc tài liệu và trích xuất từ vựng (Priority: P1)

Người học tải lên một ảnh chụp bài đọc giấy (có gạch chân, khoanh tròn, bôi màu từ mới và có thể kèm ghi chú viết tay bên cạnh) hoặc một file tài liệu tiếng Anh (PDF, DOCX, TXT). Hệ thống tự động phân tích nội dung, nhận dạng các từ người học đã đánh dấu kèm ghi chú của họ (nếu có), đồng thời gợi ý thêm các từ vựng đáng học theo ngữ cảnh bài đọc, rồi trả về một bảng xem trước để người học kiểm tra.

**Why this priority**: Đây là điểm khởi đầu cốt lõi của tính năng, giải quyết trực tiếp rào cản nhập liệu thủ công giữa việc đọc tài liệu thực tế và việc lưu từ vào hệ thống học.

**Independent Test**: Có thể kiểm thử độc lập bằng cách tải lên một ảnh chụp đoạn văn có 3 từ gạch chân (kèm nghĩa viết tay) hoặc một file DOCX có 3 từ gạch chân, rồi kiểm tra bảng xem trước hiển thị đúng hai nhóm "Từ bạn đánh dấu" và "Từ hệ thống gợi ý" kèm ngữ cảnh câu gốc.

**Acceptance Scenarios**:

1. **Given** người học đã đăng nhập và mở màn hình Nhập bài đọc, **When** họ tải lên ảnh chụp bài đọc có gạch chân 5 từ tiếng Anh kèm ghi chú nghĩa viết tay bên cạnh, **Then** hệ thống nhận dạng và hiển thị danh sách xem trước tách rõ nhóm "Từ bạn đánh dấu" (chứa các từ gạch chân kèm ghi chú đã đọc được và câu ngữ cảnh) và nhóm "Từ gợi ý thêm".
2. **Given** người học tải lên file văn bản định dạng tài liệu (DOCX) có sẵn các từ được gạch chân hoặc tô màu, **When** hệ thống xử lý xong, **Then** các từ được đánh dấu trong tài liệu xuất hiện đầy đủ ở nhóm "Từ bạn đánh dấu" với từ gốc đã chuẩn hóa (không dính ký tự thừa, không dính số homonym hay ngoặc đơn ngữ cảnh).
3. **Given** người học tải lên bài đọc dạng văn bản thuần (TXT hoặc PDF không có gạch chân), **When** hệ thống phân tích xong, **Then** nhóm "Từ bạn đánh dấu" trống và hệ thống hiển thị danh sách "Từ gợi ý thêm" gồm các từ vựng quan trọng kèm nghĩa tiếng Việt phù hợp ngữ cảnh câu trong bài.
4. **Given** một từ trích xuất ra đã có trong kho từ vựng chuẩn của hệ thống (Oxford 3000), **When** hệ thống lập bảng xem trước, **Then** từ đó được tự động liên kết để hiển thị sẵn phiên âm, loại từ, âm thanh phát âm chuẩn và vẫn giữ nguyên ghi chú riêng cùng câu ngữ cảnh từ bài đọc của người học.
5. **Given** ảnh chụp có chữ viết tay mờ hoặc độ tin cậy nhận dạng thấp, **When** bảng xem trước hiển thị, **Then** hệ thống đánh dấu cảnh báo trực quan ở dòng từ đó để người học chú ý kiểm tra lại.

---

### User Story 2 - Duyệt, chỉnh sửa trước khi lưu vào Thư viện Bảng Cá Nhân (Priority: P1)

Trước khi lưu chính thức, người học xem lại danh sách từ vừa trích xuất trên bảng tạm: tick chọn hoặc bỏ chọn từng từ, sửa lại chính tả/nghĩa/ghi chú cá nhân nếu nhận dạng chưa chuẩn, đặt tên nguồn bài đọc, sau đó bấm lưu để ghi vào thư viện cá nhân.

**Why this priority**: Đảm bảo dữ liệu đầu vào cho thuật toán ôn tập luôn chính xác, tránh tình trạng từ rác hoặc nhận dạng sai chữ viết tay đi thẳng vào lịch ôn tập lặp lại ngắt quãng.

**Independent Test**: Có thể kiểm thử độc lập bằng cách chỉnh sửa ghi chú của 1 từ, bỏ chọn 1 từ gợi ý, đặt tên bộ từ "IELTS Test 1 - Passage 2", bấm lưu và xác nhận chỉ các từ được chọn xuất hiện trong thư viện bảng cá nhân với nội dung đã sửa.

**Acceptance Scenarios**:

1. **Given** bảng xem trước đang hiển thị 5 từ đánh dấu (mặc định được chọn sẵn) và 6 từ gợi ý (mặc định chưa chọn), **When** người học sửa ghi chú của 1 từ, bỏ chọn 1 từ đánh dấu, chọn thêm 2 từ gợi ý và bấm "Lưu vào thư viện", **Then** đúng 6 từ đã chọn được lưu vào thư viện cá nhân gắn với tên nguồn bài đọc tương ứng.
2. **Given** người học tải lên bài đọc có chứa từ không có trong kho chuẩn Oxford 3000, **When** họ xác nhận lưu, **Then** từ đó được lưu vào thư viện cá nhân kèm đầy đủ nghĩa theo ngữ cảnh, loại từ, phiên âm và không làm thay đổi cấu trúc hay dữ liệu của kho chuẩn Oxford 3000.
3. **Given** người học bấm hủy hoặc thoát khỏi màn hình xem trước mà chưa bấm lưu, **When** quay lại thư viện cá nhân, **Then** không có từ nào từ phiên nhập đó bị lưu vào hệ thống.
4. **Given** từ `"mitigate"` (động từ) đã tồn tại trong thư viện cá nhân từ "Bài đọc 1" với ghi chú cũ, **When** người học nhập "Bài đọc 2" cũng có từ `"mitigate"` (động từ) kèm ghi chú mới và bấm lưu, **Then** hệ thống gộp vào đúng 1 bản ghi duy nhất (không tạo trùng trong lịch ôn SM-2), bổ sung ghi chú mới và gắn thêm liên kết tới "Bài đọc 2" kèm câu ngữ cảnh mới.

---

### User Story 3 - Đưa bộ từ đã nhập vào chu trình học và bài tập ôn tập (Priority: P2)

Từ bộ từ vựng vừa nhập (hoặc chọn từ thư viện cá nhân), người học có thể bắt đầu học ngay theo đúng chuẩn sư phạm của hệ thống: học nạp kiến thức qua Thẻ Flashcard trước, sau đó làm bài tập áp dụng (Gõ từ, Trắc nghiệm, Nghe chép chính tả) và tự động tích hợp vào lịch ôn tập lặp lại ngắt quãng (SM-2).

**Why this priority**: Biến việc trích xuất từ thành kết quả ghi nhớ thực tế thay vì chỉ là một danh sách lưu trữ tĩnh.

**Independent Test**: Có thể kiểm thử độc lập bằng cách mở một bộ từ đã nhập gồm 20 từ, xác nhận hệ thống tự chia nhóm hợp lý (15–18 từ/bài hoặc vét đuôi tối đa 20 từ), cho phép hoàn thành bước Flashcard rồi chuyển sang bài tập phản xạ và cập nhật tiến độ ôn tập SM-2. Bộ từ có ít hơn 15 từ vẫn được học như một bài riêng.

**Acceptance Scenarios**:

1. **Given** người học đã lưu một bộ từ từ bài đọc gồm 16 từ (cỡ bài chuẩn), **When** họ chọn "Học ngay", **Then** hệ thống bắt buộc hoàn thành bước Thẻ Flashcard (xem/lật đủ 100% thẻ, hiển thị từ, nghĩa, ghi chú cá nhân và câu ngữ cảnh từ bài đọc) trước khi mở khóa bước bài tập áp dụng.
2. **Given** người học nhập một bài đọc dài có 35 từ hoặc 25 từ được duyệt lưu, **When** hệ thống tạo các bài học cho bộ từ đó, **Then** bộ 35 từ được chia thành 2 bài chuẩn (18 + 17 từ) và bộ 25 từ (thuộc khoảng không tách được hai bài ≥ 15) được chia cân bằng thành 2 bài đều nhau (13 + 12 từ, không bài nào vượt quá 18 từ).
3. **Given** người học đã lưu một bộ từ ngắn gồm 5 từ (thuộc khoảng ngoại lệ 1–14 từ), **When** họ chọn "Học ngay", **Then** hệ thống cho phép học trọn vẹn 5 từ đó như một bài riêng duy nhất mà không yêu cầu bổ sung thêm từ cho đủ 15.
4. **Given** người học làm bài tập gõ từ cho một từ đã nhập và gõ sai lệch 1 ký tự hoặc hoán vị 2 ký tự liền kề, **When** nộp đáp án, **Then** hệ thống phản hồi "Gần đúng" thay vì đánh sai hoàn toàn.
5. **Given** người học làm bài tập trắc nghiệm cho một từ đã nhập, **When** hệ thống sinh 4 phương án trả lời, **Then** 3 phương án nhiễu được chọn chặt chẽ cùng loại từ (`part_of_speech`) và cùng chủ đề (`topic_id`) với đáp án đúng rồi xáo trộn ngẫu nhiên bằng Fisher-Yates (nếu kho chuẩn không đủ 3 phương án nhiễu cùng loại từ và cùng chủ đề thì tự động chuyển câu đó sang bài tập Gõ từ thay vì lấy đáp án khác loại từ/chủ đề).
6. **Given** người học hoàn thành một lượt ôn tập cho từ đã nhập, **When** kết quả được ghi nhận, **Then** chu kỳ ôn tập tiếp theo được tính toán chính xác theo thuật toán lặp lại ngắt quãng SM-2 và đồng bộ với trạng thái hộp ghi nhớ.
7. **Given** người học hoàn thành toàn bộ câu hỏi của bước Bài tập áp dụng trong một bài học cá nhân, **When** hệ thống tổng kết điểm số (`(số câu đúng + số câu gần đúng) / tổng số câu hợp lệ * 100%`, đã loại các câu bị bỏ qua do từ bị xóa giữa phiên), **Then** bài học chỉ được đánh dấu **Đạt (Passed)** khi điểm số đạt ngưỡng $\ge 80\%$ (dưới $80\%$ hệ thống hiển thị trạng thái **Chưa đạt** và cho phép luyện lại bài tập áp dụng; nếu tổng số câu hợp lệ bằng 0 thì đóng phiên an toàn kèm thông báo).

---

### User Story 4 - Quản lý Thư viện Bảng Cá Nhân và Xuất dữ liệu (Export) bất cứ lúc nào (Priority: P2)

Người học xem toàn bộ từ vựng đã nhập trong một giao diện bảng có tổ chức: tìm kiếm, lọc theo tên bài đọc nguồn, lọc theo nguồn gốc (từ tự gạch / AI gợi ý), lọc theo trạng thái ôn tập, chỉnh sửa hoặc xóa từ, và xuất toàn bộ hoặc tập từ đang lọc ra tệp để lưu trữ hay sử dụng ngoại tuyến bất cứ lúc nào.

**Why this priority**: Đáp ứng trực tiếp nhu cầu lưu trữ lâu dài, tra cứu lại theo bài đọc và mang dữ liệu ra ngoài (in ấn, lưu bảng tính, ôn trên công cụ khác).

**Independent Test**: Có thể kiểm thử độc lập bằng cách mở Thư viện Cá nhân, lọc theo 1 bài đọc cụ thể, sửa ghi chú của 1 dòng, bấm Xuất file và kiểm tra file tải về mở đúng chữ tiếng Việt (không lỗi font) với đầy đủ các cột thông tin.

**Acceptance Scenarios**:

1. **Given** người học đã nhập từ từ 3 bài đọc khác nhau, **When** họ mở Thư viện Cá nhân và lọc theo tên bài đọc số 2, **Then** bảng chỉ hiển thị các từ thuộc bài đọc số 2 kèm đầy đủ cột: Từ vựng, Loại từ, Phiên âm, Nghĩa tiếng Việt, Ghi chú cá nhân, Câu ngữ cảnh, Nguồn bài đọc, Trạng thái ôn tập.
2. **Given** người học đang xem danh sách từ trong Thư viện Cá nhân (toàn bộ hoặc theo bộ lọc hiện tại), **When** họ chọn chức năng Xuất dữ liệu và chọn một trong 3 định dạng Word (`.docx`), Excel (`.xlsx`), hoặc PDF (`.pdf`), **Then** hệ thống tải xuống tệp chứa đúng danh sách từ đang chọn với bố cục bảng rõ ràng và hiển thị đầy đủ tiếng Việt có dấu (không lỗi font).
3. **Given** người học muốn cập nhật hoặc dọn dẹp thư viện, **When** họ chỉnh sửa ghi chú hoặc xóa một từ khỏi Thư viện Cá nhân, **Then** thay đổi được cập nhật ngay trên bảng và không ảnh hưởng tới kho từ vựng gốc của hệ thống.

---

### Edge Cases

- **Tệp không hợp lệ hoặc quá giới hạn**: Người học tải lên tệp không thuộc định dạng hỗ trợ, tệp bị hỏng, dung lượng vượt quá 5 MB, hoặc tài liệu vượt quá 5 trang → Hệ thống từ chối ngay kèm thông báo lỗi cụ thể về định dạng/giới hạn cho phép.
- **Ảnh không có chữ tiếng Anh hoặc quá mờ không đọc được**: Hệ thống không tạo dữ liệu rác mà thông báo rõ không nhận dạng được từ vựng nào và hướng dẫn người học chụp rõ hơn hoặc nhập bằng văn bản.
- **Bài đọc không có từ nào được gạch chân**: Hệ thống vẫn hoạt động bình thường, để trống nhóm "Từ bạn đánh dấu" và trả về nhóm "Từ gợi ý thêm" để người học chủ động chọn.
- **Trùng lặp từ trong cùng một lần nhập**: Nếu một từ xuất hiện nhiều lần trong cùng một bài đọc (cùng từ và cùng loại từ), hệ thống gom về 1 dòng duy nhất trong bảng xem trước để tránh trùng lặp.
- **Trùng từ với từ đã có sẵn trong thư viện cá nhân**: Khi người học nhập một bài đọc mới có chứa từ (cùng từ gốc và cùng loại từ) đã tồn tại trong thư viện cá nhân, hệ thống tự động gộp vào 1 bản ghi duy nhất, giữ nguyên nghĩa hiện tại của người học (tránh ghi đè ngoài ý muốn), bổ sung ghi chú cá nhân mới (nếu khác ghi chú cũ) và liên kết thêm nguồn bài đọc mới kèm câu ngữ cảnh mới. Trường hợp cùng từ gốc nhưng **khác loại từ** (ví dụ `record` danh từ và `record` động từ) được lưu thành 2 bản ghi độc lập.
- **Bấm lưu đúp hoặc xóa từ khi đang ôn tập**: Nếu người học gửi trùng yêu cầu lưu cùng một danh sách xem trước trong thời gian ngắn, hệ thống xử lý an toàn (idempotent) không tạo bản sao bộ tài liệu trùng lặp. Nếu một từ bị xóa ở tab khác trong lúc phiên ôn tập đang mở, bước nộp đáp án bỏ qua an toàn từ đã xóa kèm thông báo rõ ràng thay vì gây lỗi toàn phiên.
- **Xuất dữ liệu khi danh sách rỗng hoặc rất lớn**: Nếu bộ lọc hiện tại trả về 0 từ, nút xuất dữ liệu bị vô hiệu hóa hoặc hệ thống từ chối kèm thông báo "Không có từ nào để xuất" (không tải tệp trống). Hỗ trợ xuất tối đa 2.000 từ mỗi lượt để đảm bảo ổn định.
- **Dịch vụ phân tích AI tạm thời gián đoạn hoặc quá thời gian chờ**: Quá thời gian chờ phân tích (30 giây) hoặc dịch vụ AI gặp lỗi, hệ thống thông báo lỗi thân thiện bằng tiếng Việt, giải phóng ngay tệp tải lên trong bộ nhớ tạm, không lưu dữ liệu dở dang vào thư viện và cho phép người học tải tệp lên lại để thử lại.
- **Từ được gạch chân là tên riêng, chữ số hoặc ký tự vô nghĩa**: Hệ thống lọc bỏ khỏi danh sách đề xuất lưu tự động hoặc đánh dấu bỏ qua để tránh làm bẩn thư viện ôn tập.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống MUST cho phép người học đã đăng nhập tải lên bài đọc tiếng Anh ở các định dạng hỗ trợ, kiểm tra hợp lệ định dạng và dung lượng tối đa 5 MB mỗi lượt nhập với quy tắc cụ thể theo từng định dạng: (a) **Ảnh (`JPG`, `PNG`, `WEBP`)**: 1 ảnh/lượt (= 1 trang), nhận dạng chữ in, dấu đánh dấu vật lý và chữ viết tay; (b) **PDF**: đếm chính xác tối đa 5 trang vật lý, hỗ trợ cả PDF văn bản lẫn PDF scan có đánh dấu; (c) **DOCX**: trích xuất trực tiếp định dạng gạch chân/tô màu/in đậm trên văn bản (không nhận dạng ảnh nhúng bên trong DOCX ở phiên bản hiện tại), giới hạn văn bản tương đương tối đa 5 trang (≤ 15.000 ký tự); (d) **TXT**: văn bản thuần tối đa 15.000 ký tự, nhóm "Từ bạn đánh dấu" luôn trống và chỉ sinh nhóm "Từ gợi ý thêm".
- **FR-002**: Hệ thống MUST phân tích đầu vào để trích xuất tách biệt hai nhóm từ vựng: (1) nhóm từ người học tự đánh dấu (gạch chân, khoanh tròn, bôi màu) kèm ghi chú/nghĩa viết tay nếu có, và (2) nhóm từ quan trọng được hệ thống gợi ý theo ngữ cảnh bài đọc. Tiêu chí chọn "từ gợi ý": là từ vựng mang nội dung (danh từ, động từ, tính từ, trạng từ, cụm từ học thuật/thực dụng) phù hợp trình độ mục tiêu người học chọn (`A1`, `A2`, `B1`, `B2`, `C1`, `C2`, luyện thi `TOEIC 500+ / 700+ / 850+` và `IELTS 5.5+ / 6.5+ / 7.5+`), loại trừ từ chức năng phổ biến (stop-words), tên riêng và chữ số, giới hạn tối đa 20 từ gợi ý mỗi lượt nhập. Với tài liệu nhiều trang có trang bị mờ hoặc lỗi cục bộ, hệ thống MUST hỗ trợ trích xuất một phần: trả về các từ đọc được từ các trang rõ kèm cảnh báo trang gặp lỗi thay vì hủy toàn bộ kết quả.
- **FR-003**: Mọi từ vựng sau khi trích xuất MUST được chuẩn hóa về dạng từ sạch: chuyển chữ thường, đưa dạng chia động từ/số nhiều về dạng nguyên thể phù hợp ngữ cảnh, không dính số homonym, không dính ngoặc đơn giải thích, không chứa ký tự khoảng trắng ẩn (`\xa0`); với cụm từ nhiều từ (ví dụ `give up`, `well-known`) chuẩn hóa về tối đa 1 dấu cách hoặc dấu gạch nối giữa các từ đơn; khử trùng lặp trong cùng phiên nhập theo cặp `(word, part_of_speech)`. Nếu cùng một `(word, part_of_speech)` vừa được người học đánh dấu vừa nằm trong nhóm hệ thống gợi ý trong cùng một bài đọc, nguồn gốc **"Từ bạn đánh dấu" (`annotated`) luôn được ưu tiên** (giữ duy nhất 1 dòng ở nhóm đánh dấu và loại khỏi nhóm gợi ý).
- **FR-004**: Hệ thống MUST tự động đối chiếu từ trích xuất với kho từ vựng chuẩn Oxford 3000 để tái sử dụng thông tin chuẩn (phiên âm, loại từ, đường dẫn âm thanh phát âm, chủ đề `topic_id`) khi khớp, và tuyệt đối không chỉnh sửa cấu trúc hay dữ liệu của kho chuẩn Oxford 3000. Với các từ nằm ngoài Oxford 3000, hệ thống MUST gán chính xác 1 chủ đề chuẩn thuộc 16 mã chủ đề của hệ thống ngay ở bước trích xuất để đảm bảo đầy đủ dữ liệu phân loại cho bài tập trắc nghiệm. Khi có sự khác nhau giữa các nguồn nghĩa, thứ tự ưu tiên hiển thị cố định là: (1) cột `Ghi chú cá nhân` luôn lưu riêng ghi chú viết tay/ghi chú người học chỉnh sửa và không bao giờ bị ghi đè bởi nghĩa từ điển; (2) cột `Nghĩa tiếng Việt` ưu tiên **Chỉnh sửa của người học > Nghĩa AI theo ngữ cảnh bài đọc > Nghĩa mặc định Oxford 3000**.
- **FR-005**: Hệ thống MUST không lưu trữ tệp ảnh chụp, tệp tài liệu gốc hoặc dữ liệu âm thanh nhị phân vào cơ sở dữ liệu lâu dài hay tệp bền vững trên đĩa, và MUST không ghi nội dung tệp tải lên, chuỗi ảnh nhị phân/Base64 hay toàn văn bài đọc vào nhật ký hệ thống (application logs). Tệp tải lên chỉ tồn tại trong bộ nhớ tạm của phiên xử lý yêu cầu và MUST được giải phóng ngay khi phân tích kết thúc (kể cả khi thất bại, lỗi phân tích, hoặc quá thời gian chờ 30 giây). Muốn thử lại sau khi thất bại, người học phải tải tệp lên lại.
- **FR-006**: Hệ thống MUST cung cấp màn hình xem trước và duyệt (Review & Confirm) trước khi lưu chính thức, cho phép người học chọn/bỏ chọn từng từ, chỉnh sửa từ/loại từ/phiên âm/nghĩa/ghi chú cá nhân/câu ngữ cảnh, **tự động đồng bộ lại phiên âm, loại từ, nghĩa gợi ý và liên kết Oxford 3000/audio khi người học đổi từ**, **nhập thêm từ thủ công** vào danh sách nháp trước khi lưu, và đặt tên nguồn bài đọc. Trạng thái chọn mặc định: "Từ bạn đánh dấu" được chọn sẵn, "Từ gợi ý thêm" chưa chọn sẵn. Nếu số từ được chọn bằng 0, hệ thống MUST vô hiệu hóa nút lưu hoặc từ chối kèm thông báo yêu cầu chọn ít nhất 1 từ; mỗi lượt lưu tối đa 100 từ. Bản xem trước nháp chỉ tồn tại trong phiên trình duyệt hiện tại (không lưu nháp trên máy chủ); nếu hủy, tải lại hoặc đóng trang thì bản nháp bị hủy và cần tải tệp lên lại.
- **FR-007**: Hệ thống MUST đánh dấu cảnh báo trực quan tại màn hình xem trước đối với mọi từ có điểm độ tin cậy nhận dạng thấp (`confidence < 0.75`, ví dụ chữ viết tay mờ hoặc ảnh thiếu nét) để người học chủ động rà soát trước khi lưu.
- **FR-008**: Khi người học xác nhận lưu từ vào thư viện cá nhân (duy nhất theo từng chủ sở hữu và cặp `(word, part_of_speech)`): (a) nếu trùng cả từ gốc lẫn loại từ đã có trước đó, hệ thống MUST gộp vào 1 bản ghi duy nhất, giữ nguyên nghĩa hiện có (không tự ý ghi đè nghĩa người học đã chỉnh), bổ sung ghi chú cá nhân mới (nếu có và chưa trùng) và gắn thêm liên kết tới Bộ tài liệu nhập mới kèm câu ngữ cảnh mới, giữ nguyên tiến độ ôn tập SM-2 hiện có; (b) nếu cùng từ gốc nhưng khác loại từ, hệ thống MUST lưu thành bản ghi độc lập; (c) cơ chế chống lưu đúp sử dụng mã phiên lưu (`clientRequestId`) kết hợp so sánh dấu vân tay chuẩn hóa (canonical payload hash tính từ `sourceTitle`, `sourceType` và danh sách `items` đã sắp xếp theo `(word, partOfSpeech)` gồm nghĩa/ghi chú/ngữ cảnh): nếu trùng mã và trùng dấu vân tay thì trả lại đúng kết quả bộ tài liệu đã tạo trước đó; nếu trùng mã nhưng khác dấu vân tay thì từ chối với lỗi xung đột (`409 Conflict`); (d) khi xảy ra chỉnh sửa đồng thời trên cùng một mục từ (ví dụ từ hai tab trình duyệt), bản lưu sau cùng có hiệu lực (Last-Write-Wins).
- **FR-009**: Hệ thống MUST cho phép đưa bộ từ đã lưu vào luồng học chuẩn 2 bước của ứng dụng: Học nạp kiến thức (Thẻ Flashcard có hiển thị ghi chú cá nhân và câu ngữ cảnh gốc) trước — chỉ mở khóa bước bài tập áp dụng sau khi người học đã xem/lật qua 100% thẻ trong bài hiện tại — rồi mới đến Học áp dụng: (a) Gõ từ với dung sai gần đúng ≤ 1 ký tự hoặc hoán vị 2 ký tự liền kề; (b) Trắc nghiệm 4 phương án tuân thủ nghiêm ngặt Hiến pháp Nguyên tắc II: chọn đúng 3 phương án nhiễu **cùng loại từ (`part_of_speech`) và cùng chủ đề (`topic_id`)** từ kho chuẩn Oxford 3000 (trừ chính từ đáp án) rồi xáo trộn ngẫu nhiên bằng Fisher-Yates; tuyệt đối KHÔNG lấy đáp án khác loại từ hoặc khác chủ đề — nếu nhóm `(part_of_speech, topic_id)` không đủ 3 phương án nhiễu hợp lệ thì tự động chuyển câu hỏi của từ đó sang dạng Gõ từ; (c) Nghe chép chính tả chỉ áp dụng cho các từ có sẵn đường dẫn âm thanh chuẩn (`audioUrl`); từ chưa có `audioUrl` MUST tự động chuyển sang câu hỏi Gõ từ hoặc Trắc nghiệm hợp lệ (không dùng giọng đọc tổng hợp trình duyệt cho bài kiểm tra Nghe chép chính tả); (d) Ngưỡng qua bài tuân thủ Hiến pháp Nguyên tắc I: điểm hoàn thành bài tập áp dụng được tính bằng `tỉ lệ phần trăm số câu trả lời Đúng hoặc Gần đúng trên tổng số câu hợp lệ` (các câu bị bỏ qua do từ đã bị xóa giữa phiên theo FR-012 MUST được loại khỏi mẫu số; nếu không còn câu hợp lệ nào thì kết thúc phiên an toàn kèm thông báo thay vì chia cho 0) và chỉ công nhận **Đạt bài (Passed)** khi đạt $\ge 80\%$ (dưới $80\%$ đánh dấu **Chưa đạt** và yêu cầu luyện lại bước áp dụng).
- **FR-010**: Bộ từ nhập được gom theo **Bộ tài liệu nhập** (theo ngoại lệ phạm vi đã ghi nhận tại Hiến pháp v3.1.0 Nguyên tắc II). Quy tắc chia nhóm bài học áp dụng đầy đủ và xác định cho mọi số lượng $N \ge 0$: (a) $N = 0$: không tạo bài học, hiển thị trạng thái trống; (b) $1 \le N \le 14$: học toàn bộ như 1 bài riêng; (c) $15 \le N \le 18$: học trong 1 bài chuẩn; (d) $19 \le N \le 20$: gộp thành 1 bài vét đuôi ($\le 20$); (e) $N > 20$: ưu tiên chia thành các bài 15–18 từ (tối đa 1 bài vét đuôi $\le 20$, ví dụ $30..38$, $45..56$, $\ge 60$); riêng các khoảng toán học không thể tách mọi bài đều đạt $\ge 15$ mà không vượt 20 ($N \in [21..29] \cup [39..44] \cup [57..59]$), chia đều thành $k = \lceil N / 18 \rceil$ bài cân bằng (chênh lệch kích thước tối đa 1 từ, mọi bài $\le 18$ từ, chấp nhận bài $< 15$ theo đúng ngoại lệ Hiến pháp v3.1.0).
- **FR-011**: Vòng đời tích hợp SM-2 thống nhất gồm 2 mốc rõ ràng: (1) ngay khi người học xác nhận lưu từ mới vào thư viện cá nhân, hệ thống khởi tạo bản ghi tiến độ ở trạng thái `Chưa học (new)` (`repetitions = 0`, `leitner_box = 1`); riêng các từ được **gộp trùng** từ bài đọc mới giữ nguyên 100% tiến độ SM-2 và ngày ôn hiện tại (không reset về `new`); (2) ngay khi người học hoàn thành lượt trả lời đầu tiên và các lượt ôn tiếp theo, hệ thống tính toán và đồng bộ `easiness_factor`, `interval_days`, `next_review_date` và `leitner_box` theo đúng công thức SM-2.
- **FR-012**: Hệ thống MUST cung cấp giao diện Thư viện Bảng Cá Nhân cho phép tìm kiếm theo từ/nghĩa, lọc theo tên bài đọc nguồn, lọc theo nguồn gốc từ (tự đánh dấu / gợi ý), lọc theo trạng thái ôn tập, **nhập thêm từ thủ công trực tiếp vào thư viện** (có nút tự động điền phiên âm/loại từ/nghĩa từ Oxford 3000 hoặc AI, tùy chọn gắn vào bộ bài đọc có sẵn hoặc lưu độc lập), chỉnh sửa đầy đủ nội dung (`word`, `partOfSpeech`, `phonetic`, `vietnameseMeaning`, `userNote`, `latestContextSentence`) và xóa từ, đồng thời cho phép đổi tên hoặc xóa Bộ tài liệu nhập. Khi người học sửa `word` hoặc `partOfSpeech` của một mục từ, hệ thống MUST tự động đối chiếu lại kho Oxford 3000 (và tra cứu AI nếu ngoài Oxford 3000) để cập nhật đồng bộ `phonetic`, `oxfordVocabularyId`, `audioUrl`, `topicId` (tránh giữ phiên âm/audio cũ của từ trước khi sửa) và trả về `409 Conflict` nếu cặp `(word, partOfSpeech)` mới trùng với mục từ khác của cùng người học. Dữ liệu thư viện cá nhân và bài đọc đã nhập mang tính riêng tư tuyệt đối: chỉ chủ sở hữu được xem, sửa, xuất hoặc xóa (kể cả tài khoản quản trị viên cũng không được truy cập hay chỉnh sửa). Khi xóa một **mục từ cá nhân**, hệ thống MUST xóa mục từ đó cùng mọi liên kết bài đọc nguồn và tiến độ ôn tập gắn với mục từ đó (nếu từ đang nằm trong phiên ôn tập dở dang, bước nộp đáp án bỏ qua an toàn kèm thông báo và loại câu đó khỏi mẫu số tính điểm qua bài; nếu toàn bộ từ trong phiên đều bị xóa thì đóng phiên an toàn với thông báo không còn từ hợp lệ). Khi xóa một **Bộ tài liệu nhập**, hệ thống MUST hiển thị hộp xác nhận cho người học chọn một trong hai chế độ: (1) **Xóa bộ kèm các từ chỉ thuộc riêng bộ đó** (`deleteExclusiveWords=true`, mặc định trên giao diện): xóa bộ tài liệu cùng toàn bộ mục từ vựng và tiến độ SM-2 chỉ liên kết duy nhất với bộ này, trong khi mọi từ đang dùng chung với bộ bài đọc khác vẫn được giữ nguyên; hoặc (2) **Chỉ gỡ tên bộ tài liệu** (`deleteExclusiveWords=false`): chỉ gỡ liên kết nguồn bài đọc và giữ nguyên toàn bộ mục từ cá nhân cùng tiến độ SM-2 đã lưu.
- **FR-013**: Hệ thống MUST cho phép người học xuất (Export) toàn bộ thư viện cá nhân hoặc tập từ đang lọc bất cứ lúc nào sang đủ 3 định dạng: Word (`.docx`), Excel (`.xlsx`), và PDF (`.pdf`), đảm bảo trình bày dạng bảng rõ ràng và hỗ trợ đầy đủ tiếng Việt có dấu. Cả 3 định dạng MUST xuất đồng nhất đúng 9 cột gồm cột `STT` cộng đúng 8 cột dữ liệu của bảng Thư viện Cá nhân theo thứ tự: `STT`, `Từ vựng`, `Loại từ`, `Phiên âm`, `Nghĩa tiếng Việt`, `Ghi chú cá nhân`, `Câu ngữ cảnh`, `Nguồn bài đọc`, `Trạng thái ôn tập`, giữ đúng thứ tự sắp xếp đang hiển thị trên bảng lọc hiện tại. Khi tập từ lọc rỗng (0 từ), hệ thống MUST chặn xuất và thông báo rõ thay vì tải tệp trống; mốc chuẩn hiệu năng áp dụng cho ≤ 500 từ (dưới 5 giây) và hệ thống hỗ trợ trần tối đa 2.000 từ mỗi lượt xuất (vượt 2.000 từ thì từ chối kèm hướng dẫn thu hẹp bộ lọc). Tệp xuất được tạo động tại thời điểm tải và không lưu trữ lại trên máy chủ.
- **FR-014**: Trong phiên bản hiện tại, hệ thống MUST NOT giới hạn số lượt nhập bài đọc theo tài khoản. Giới hạn lượt nhập phân biệt theo tài khoản VIP và thường là ngoài phạm vi phiên bản hiện tại và sẽ được xác định trong một feature/spec sau.

### Key Entities *(include if feature involves data)*

- **Bộ tài liệu nhập (Reading Import Set)**: Đại diện cho một lần nhập bài đọc của người học. Thuộc tính chính: mã định danh, người sở hữu, tên nguồn bài đọc, loại tệp đầu vào (ảnh/PDF/DOCX/TXT), tổng số từ đã lưu, thời điểm tạo.
- **Mục từ vựng cá nhân (Personal Vocabulary Item)**: Đại diện cho một từ vựng duy nhất (theo cặp từ gốc + loại từ) lưu trong thư viện bảng của người học. Thuộc tính chính: từ vựng đã chuẩn hóa, loại từ, chủ đề chuẩn (thuộc 16 chủ đề hệ thống), phiên âm, nghĩa tiếng Việt, ghi chú tổng hợp của người học, liên kết tham chiếu tới từ chuẩn trong kho Oxford 3000 (nếu khớp), đường dẫn âm thanh (nếu có).
- **Liên kết nguồn bài đọc (Vocabulary Source Appearance)**: Đại diện cho mỗi lần một Mục từ vựng cá nhân xuất hiện trong một Bộ tài liệu nhập cụ thể. Thuộc tính chính: liên kết tới Mục từ vựng cá nhân, liên kết tới Bộ tài liệu nhập, nguồn gốc phân loại tại bài đọc đó (tự đánh dấu hay gợi ý), câu ngữ cảnh trích từ bài đọc đó, ghi chú gốc tại bài đọc đó.
- **Trạng thái ôn tập cá nhân (Personal Review Progress)**: Đại diện cho tiến độ lặp lại ngắt quãng gắn với Mục từ vựng cá nhân của người học. Thuộc tính chính: hệ số độ dễ (EF), số lần lặp liên tiếp, khoảng cách ngày ôn tiếp theo, ngày đến hạn ôn, cấp độ hộp ghi nhớ.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Hiệu năng và thời gian hoàn thành luồng nhập được đo tách bạch ở 2 mức: (a) **Thời gian xử lý hệ thống (đo tự động)** trên bộ mẫu chuẩn 5 ảnh chụp rõ nét và 5 file DOCX (1–2 trang): bước trích xuất hoàn tất $\le 15$ giây và bước lưu `< 2` giây; (b) **Thời gian hoàn thành toàn luồng người học (đo kiểm thử người dùng UAT)**: người học hoàn thành trọn luồng tải tệp → rà soát/chỉnh sửa bảng xem trước → lưu vào thư viện trong vòng dưới 2 phút.
- **SC-002**: Trên bộ mẫu kiểm thử đại diện (tối thiểu 5 ảnh chụp rõ nét và 5 file DOCX có gạch chân/highlight rõ ràng, mỗi mẫu 5–10 từ đánh dấu), tối thiểu 85% số từ người học đã đánh dấu được nhận dạng chính xác ngay ở màn hình xem trước mà không cần nhập lại từ đầu.
- **SC-003**: 100% từ vựng lưu vào thư viện cá nhân tuân thủ chuẩn từ sạch (không số homonym, không ngoặc đơn, không ký tự trắng ẩn) và 0% bản ghi làm thay đổi dữ liệu kho chuẩn Oxford 3000.
- **SC-004**: 100% bộ từ sau khi lưu có thể mở học ngay theo đúng trình tự Flashcard → Bài tập áp dụng → Cập nhật tiến độ SM-2 mà không cần thao tác cấu hình thủ công thêm.
- **SC-005**: Người học có thể lọc và xuất (Export) danh sách lên đến 500 từ từ thư viện cá nhân ra tệp tải về trong vòng dưới 5 giây, mở kiểm tra không lỗi hiển thị tiếng Việt.

## Assumptions

- Người học đã có tài khoản và đăng nhập bằng hệ thống xác thực sẵn có của ứng dụng.
- Người học có kết nối Internet ổn định khi tải bài đọc lên để hệ thống phân tích và trích xuất từ.
- Giới hạn mặc định cho phiên bản đầu tiên: dung lượng tệp ≤ 5 MB, ảnh 1 trang/lượt, PDF ≤ 5 trang vật lý, DOCX/TXT ≤ 15.000 ký tự (tương đương ≤ 5 trang), ngôn ngữ bài đọc là tiếng Anh và ghi chú của người học bằng tiếng Việt hoặc tiếng Anh.
- Các từ ngoài kho Oxford 3000 có thể chưa có sẵn tệp âm thanh phát âm chuẩn (`audioUrl`): ở bước **Thẻ Flashcard** người học vẫn có thể nghe đọc tham khảo qua giọng đọc trình duyệt (nếu trình duyệt hỗ trợ), nhưng ở bước **Bài tập áp dụng** thì bài tập Nghe chép chính tả chỉ áp dụng cho từ có `audioUrl` chuẩn; các từ thiếu `audioUrl` tự động chuyển sang Gõ từ hoặc Trắc nghiệm hợp lệ.
- Quá trình phân tích trích xuất từ hoạt động theo cơ chế xử lý đơn lượt có cấu trúc (single-shot) với thời gian chờ tối đa 30 giây, độc lập hoàn toàn với Chatbot AI của hệ thống và không làm thay đổi ranh giới 3 công cụ của Chatbot.
- Quyền sở hữu & lưu giữ dữ liệu: Bộ tài liệu nhập, mục từ cá nhân và tiến độ ôn tập thuộc quyền sở hữu của người học và được lưu giữ cho tới khi người học tự xóa hoặc xóa tài khoản; tệp tải lên tạm bị hủy ngay sau phân tích; tệp xuất (`.docx`, `.xlsx`, `.pdf`) sinh động lúc tải và không lưu lại trên máy chủ.
- Ngôn ngữ, hiển thị & khả năng tiếp cận: Toàn bộ giao diện, nhãn điều hướng, trạng thái đang xử lý, cảnh báo độ tin cậy thấp và thông báo lỗi hiển thị thống nhất bằng tiếng Việt rõ ràng (từ vựng và câu ngữ cảnh giữ nguyên tiếng Anh gốc). Phiên bản hiện tại hỗ trợ giao diện responsive trên Desktop/Mobile và điều hướng bàn phím cơ bản (Tab, Enter để nộp đáp án, Space/Click để lật thẻ Flashcard); tiêu chuẩn trình đọc màn hình WCAG AAA nâng cao nằm ngoài phạm vi phiên bản đầu tiên.
