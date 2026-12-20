# Feature Specification: Sinh và Quản trị Câu Ôn tập Biến thể 4 Từ loại bằng AI

**Feature Branch**: `007-ai-pos-question-variants`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Tự động tạo câu ôn tập điền từ loại (4-POS Cloze) mới bằng AI dựa trên kho họ từ sẵn có, kiểm định 2 tầng chống câu mơ hồ và trùng lặp, lưu vào kho câu hỏi dùng chung để tái sử dụng, gắn nhãn minh bạch kèm cơ chế báo lỗi và tự động loại bỏ câu chất lượng kém."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sinh câu biến thể mới theo 4 từ loại của họ từ sẵn có (Priority: P1)

Khi người học luyện tập phân biệt 4 từ loại (Danh từ, Động từ, Tính từ, Trạng từ) từ kho câu hỏi gốc, hệ thống tự động mở rộng thêm các câu ngữ cảnh hoàn toàn mới cho cùng họ từ đó — đặc biệt nhắm vào 3 từ loại còn lại chưa từng được hỏi làm đáp án đúng hoặc từ loại người học hay nhầm. Toàn bộ phương án vẫn lấy chính xác từ 4 dạng từ chuẩn của họ từ đó, tuyệt đối không bịa thêm từ vựng hay thay đổi nghĩa chuẩn.

**Why this priority**: Đây là giá trị cốt lõi chống học vẹt theo mặt câu cố định và khai thác trọn vẹn cả 4 dạng từ của mỗi họ từ trong kho ôn tập.

**Independent Test**: Có thể kiểm chứng độc lập bằng cách kích hoạt tạo biến thể cho 1 họ từ đã có câu gốc (ví dụ họ từ `perform` đã có câu hỏi cho danh từ `performance`), xác nhận hệ thống tạo ra câu mới cho một từ loại khác (ví dụ động từ `perform`), lưu vào kho câu hỏi và sử dụng được ngay trong phiên luyện tập kế tiếp.

**Acceptance Scenarios**:

1. **Given** một họ từ chuẩn có đủ 4 dạng từ (Danh từ, Động từ, Tính từ, Trạng từ) và đã có ít nhất 1 câu gốc cho một từ loại, **When** hoạt động sinh câu biến thể AI được kích hoạt theo cơ chế [NEEDS CLARIFICATION: cơ chế kích hoạt — tự động sau khi nộp bài, chủ động bấm nút, hay kết hợp cả hai?], **Then** hệ thống chọn ưu tiên một từ loại chưa có câu (hoặc từ loại người học hay nhầm) của họ từ đó, sinh một câu ngữ cảnh mới đúng cấp độ CEFR và chủ đề, kèm bản dịch tiếng Việt và lời giải thích ngữ pháp tiếng Việt.
2. **Given** câu biến thể mới đã được tạo ra, **When** học viên mở phiên luyện tập ở chủ đề và cấp độ tương ứng ở lần sau, **Then** câu biến thể mới có thể xuất hiện trong phiên làm bài với đầy đủ 4 lựa chọn sạch (không lộ nhãn từ loại trước khi kiểm tra), hỗ trợ chấm điểm, lưu phiên làm dở, thống kê Ma trận Nhầm lẫn 4×4 và Trợ giảng AI giống hệt câu gốc.
3. **Given** câu biến thể đã được lưu vào kho câu hỏi, **When** chính học viên đó hoặc học viên khác luyện tập chủ đề tương ứng, **Then** hệ thống tái sử dụng câu đã lưu tức thì mà không phải chờ AI sinh lại từ đầu.

---

### User Story 2 - Kiểm định tự động 2 tầng chống câu mơ hồ, sai cấu trúc hoặc trùng lặp (Priority: P1)

Trước khi bất kỳ câu biến thể AI nào được phép lưu vào kho câu hỏi chính thức, hệ thống bắt buộc phải chạy qua quy trình kiểm định chất lượng 2 tầng: (1) kiểm tra quy tắc cấu trúc và chống trùng lặp nội dung, và (2) kiểm chéo độc lập bằng AI khi đã giấu đáp án để đảm bảo câu chỉ có duy nhất một phương án đúng về mặt ngữ pháp trong 4 dạng của họ từ.

**Why this priority**: Câu trắc nghiệm mơ hồ (có 2 đáp án cùng đúng) hoặc lộ đáp án sẽ phá hỏng trải nghiệm học tập và uy tín học thuật của hệ thống.

**Independent Test**: Có thể kiểm chứng độc lập bằng cách đưa vào bộ mẫu kiểm thử gồm câu hợp lệ, câu thiếu chỗ trống, câu bị trùng lặp, câu làm lộ từ gốc trong câu, và câu mơ hồ có 2 phương án đúng; xác nhận chỉ câu vượt qua cả 2 tầng mới được lưu và toàn bộ câu lỗi đều bị chặn.

**Acceptance Scenarios**:

1. **Given** một câu biến thể AI vừa được sinh ra nhưng thiếu chỗ trống, có từ 2 chỗ trống trở lên, làm lộ sẵn một dạng từ khác của cùng họ từ trong câu, không khớp với câu hoàn chỉnh sau khi điền, hoặc trùng với câu đã tồn tại, **When** chạy kiểm định Tầng 1, **Then** câu bị từ chối ngay lập tức và không được lưu vào kho câu hỏi.
2. **Given** một câu biến thể vượt qua Tầng 1, **When** chạy kiểm định Tầng 2 (giải độc lập khi giấu đáp án đúng), **Then** chỉ những câu được xác nhận có duy nhất 1 phương án hợp ngữ pháp trùng khớp với từ loại mục tiêu mới được chấp nhận; câu mơ hồ có từ 2 phương án hợp lệ trở lên bị loại bỏ (có thể thử sinh lại tối đa 1 lần trước khi bỏ qua).
3. **Given** câu biến thể vượt qua cả 2 tầng kiểm định, **When** ghi nhận vào kho câu hỏi, **Then** câu được gán trạng thái phát hành theo quy định [NEEDS CLARIFICATION: cổng phát hành — hiển thị ngay vào kho dùng chung sau khi vượt kiểm định 2 tầng, chờ quản trị viên duyệt thủ công, hay hiển thị riêng trước rồi duyệt chia sẻ?].

---

### User Story 3 - Gắn nhãn minh bạch, Báo cáo câu hỏi lỗi và Tự động hạ câu kém chất lượng (Priority: P2)

Khi làm bài gặp câu do AI tạo ra, học viên nhận biết rõ nguồn gốc câu qua nhãn "Biến thể AI" và có thể gửi báo cáo lỗi ngay trên câu hỏi nếu thấy câu gượng gạo, sai nghĩa hoặc có nhiều đáp án đúng. Hệ thống tự động theo dõi tỷ lệ làm sai bất thường và số lượt báo lỗi để tự tắt câu kém chất lượng khỏi vòng quay luyện tập.

**Why this priority**: Tạo vòng lặp tự làm sạch kho câu hỏi mở rộng và giữ sự minh bạch với người học mà không đòi hỏi quản trị viên phải đọc thủ công từng câu ngay từ đầu.

**Independent Test**: Có thể kiểm chứng độc lập bằng cách mở một câu có nhãn "Biến thể AI", gửi báo cáo lỗi từ các học viên khác nhau đạt ngưỡng kích hoạt, xác nhận câu bị tự động chuyển sang trạng thái ngừng hiển thị cho các phiên luyện tập tiếp theo.

**Acceptance Scenarios**:

1. **Given** học viên đang làm hoặc vừa kiểm tra một câu thuộc nguồn biến thể AI, **When** xem giao diện câu hỏi, **Then** màn hình hiển thị nhãn nhận diện "Biến thể AI" (không làm lộ từ loại trước khi kiểm tra) và cung cấp nút "Báo lỗi câu hỏi" kèm lựa chọn lý do ngắn gọn.
2. **Given** một câu biến thể AI nhận đủ ngưỡng báo lỗi ($\ge 2$ học viên khác nhau báo cáo) hoặc có tỷ lệ trả lời sai vượt quá 85% sau tối thiểu 20 lượt làm bài, **When** hệ thống cập nhật chỉ số chất lượng, **Then** câu đó tự động bị tạm ẩn khỏi danh sách câu phát cho học viên và chuyển sang trạng thái chờ quản trị viên xem xét.
3. **Given** học viên đã gửi báo cáo lỗi cho một câu cụ thể, **When** học viên bấm báo cáo lại cùng câu đó, **Then** hệ thống không cộng trùng số lượt báo cáo từ cùng một tài khoản và thông báo đã ghi nhận trước đó.

---

### User Story 4 - Ưu tiên phân phối câu mới và Kiểm soát giới hạn mở rộng kho câu hỏi (Priority: P3)

Khi bắt đầu một phiên luyện tập 4-POS Cloze, hệ thống phân phối thông minh giữa câu gốc chuẩn và các câu biến thể AI đã kiểm định, ưu tiên tránh lặp lại câu học viên vừa làm gần đây, đồng thời giới hạn số lượng biến thể mỗi họ từ và hạn mức gọi AI theo cấu hình rõ ràng để tránh phình kho dữ liệu hoặc lạm dụng lượt AI.

**Why this priority**: Đảm bảo trải nghiệm ôn tập luôn tươi mới, cân bằng giữa kho chuẩn và kho mở rộng, đồng thời kiểm soát được chi phí vận hành AI.

**Independent Test**: Có thể kiểm chứng độc lập bằng cách hoàn thành câu gốc của một chủ đề, sau đó mở phiên mới cùng chủ đề và xác nhận hệ thống ưu tiên phát các câu chưa làm gần đây (bao gồm biến thể AI đã kiểm định), đồng thời không sinh vượt giới hạn biến thể mỗi họ từ.

**Acceptance Scenarios**:

1. **Given** một chủ đề có cả câu gốc chuẩn và câu biến thể AI đang hoạt động, **When** học viên bắt đầu phiên luyện tập mới sau khi đã làm qua các câu gốc, **Then** hệ thống ưu tiên đưa các câu học viên chưa làm gần đây (kể cả biến thể AI) vào bộ đề mới.
2. **Given** một họ từ đã đạt trần số lượng câu biến thể theo quy định [NEEDS CLARIFICATION: giới hạn số câu biến thể tối đa mỗi họ từ và cách tính vào hạn mức lượt AI hằng ngày của học viên], **When** có yêu cầu sinh thêm biến thể cho họ từ đó, **Then** hệ thống dừng sinh mới và tái sử dụng các câu đã có mà không tiêu tốn thêm lượt AI.

---

### Edge Cases

- **Dịch vụ AI tạm gián đoạn hoặc quá tải trong lúc sinh câu nền:** Hoạt động nộp bài và trải nghiệm luyện tập của học viên KHÔNG bị gián đoạn hay báo lỗi; tác vụ sinh câu thất bại được bỏ qua an toàn và không ghi bản ghi lỗi vào kho câu hỏi.
- **Họ từ đồng mặt chữ (84 họ từ có từ loại viết giống nhau, ví dụ `regret` n./v.):** Tầng kiểm định đảm bảo lời giải thích và cấu trúc câu phân biệt rõ chức năng ngữ pháp của từ loại mục tiêu; các từ khác cùng mặt chữ vẫn được chấp nhận công bằng khi chấm điểm như quy tắc hiện hành.
- **Chỗ trống nằm ở đầu câu:** Câu biến thể có chỗ trống ở đầu câu được đánh dấu tự động viết hoa chữ cái đầu cho các phương án khi hiển thị, tương tự 5 câu đầu câu của bộ gốc.
- **Học viên đang làm dở phiên chứa một câu biến thể AI sau đó bị tạm ẩn do báo lỗi:** Phiên đang làm dở vẫn hoàn thành bình thường theo ảnh chụp đề đã lưu; câu bị ẩn chỉ ngừng xuất hiện ở các phiên khởi tạo mới sau đó.
- **Hai yêu cầu sinh biến thể cho cùng một họ từ chạy đồng thời:** Hệ thống chỉ lưu tối đa một câu duy nhất nếu trùng nội dung và không vượt trần số câu biến thể của họ từ.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Hệ thống MUST sinh câu biến thể điền từ loại (4-POS Cloze) chỉ dựa trên danh sách họ từ và đúng 4 dạng từ chuẩn đã có trong hệ thống; tuyệt đối không tự tạo từ vựng mới ngoài 4 dạng của họ từ gốc và không sửa đổi kho từ vựng Oxford 3000 chuẩn.
- **FR-002**: Hệ thống MUST ưu tiên chọn từ loại mục tiêu trong 4 từ loại (`n.`, `v.`, `adj.`, `adv.`) mà họ từ đó chưa có câu hỏi (hoặc từ loại học viên hay mắc lỗi) để mở rộng độ phủ đồng đều thay vì lặp lại mãi cùng một từ loại.
- **FR-003**: Mọi câu biến thể AI MUST bao gồm đầy đủ các thành phần như câu chuẩn: câu có đúng 1 chỗ trống, câu hoàn chỉnh, bản dịch tiếng Việt, giải thích ngữ pháp tiếng Việt và thẻ manh mối ngữ pháp phù hợp với cấp độ CEFR và chủ đề của họ từ.
- **FR-004**: Hệ thống MUST thực thi quy trình kiểm định chất lượng 2 tầng trước khi lưu bất kỳ câu biến thể AI nào:
  - Tầng 1 (Kiểm tra cấu trúc & trùng lặp): đúng 1 chỗ trống, lắp từ đáp án khớp chính xác câu hoàn chỉnh, không để lộ các dạng từ khác của cùng họ từ trong câu, độ dài phù hợp cấp độ CEFR và không trùng nội dung câu đã có.
  - Tầng 2 (Kiểm chéo chống mơ hồ): giải độc lập câu đã che đáp án từ 4 phương án của họ từ và chỉ chấp nhận khi có duy nhất 1 phương án hợp ngữ pháp trùng khớp với từ loại mục tiêu.
- **FR-005**: Hệ thống MUST lưu các câu biến thể AI đạt chuẩn vào chung kho câu hỏi ôn tập với nhãn nguồn phân biệt rõ so với bộ câu gốc, lưu kèm siêu dữ liệu kiểm định (trạng thái chất lượng, dấu vân tay chống trùng nội dung, tên phiên bản mô hình tạo câu, số lượt phục vụ, số lượt đúng, số lượt báo lỗi).
- **FR-006**: Hệ thống MUST tái sử dụng các câu biến thể AI đã lưu cho nhiều phiên học và nhiều học viên khác nhau mà không gọi lại dịch vụ AI mỗi khi phát đề.
- **FR-007**: Hoạt động kích hoạt sinh câu biến thể AI MUST tuân theo lựa chọn tại [NEEDS CLARIFICATION: cơ chế kích hoạt — tự động chạy nền sau nộp bài, nút chủ động, hay kết hợp cả hai?] và không bao giờ chặn hoặc làm chậm thao tác nộp bài của học viên.
- **FR-008**: Trạng thái hiển thị ban đầu của câu biến thể AI đạt kiểm định 2 tầng MUST tuân theo lựa chọn tại [NEEDS CLARIFICATION: cổng phát hành — tự động đưa vào kho dùng chung ngay, chờ quản trị viên duyệt, hay hiển thị riêng trước khi duyệt?].
- **FR-009**: Hệ thống MUST giới hạn số lượng biến thể tối đa cho mỗi họ từ và áp dụng quy tắc trừ hạn mức lượt AI theo lựa chọn tại [NEEDS CLARIFICATION: giới hạn biến thể mỗi họ từ và cách tính vào hạn mức AI ngày của học viên].
- **FR-010**: Giao diện luyện tập MUST hiển thị rõ nhãn nhận diện "Biến thể AI" trên các câu có nguồn AI tạo (giữ nguyên nguyên tắc ẩn nhãn từ loại ở 4 phương án trước khi bấm Kiểm tra) và cung cấp thao tác "Báo lỗi câu hỏi" (mỗi tài khoản tối đa 1 lần báo cáo cho mỗi câu).
- **FR-011**: Hệ thống MUST tự động tạm ẩn khỏi vòng phát đề mới bất kỳ câu biến thể AI nào đạt $\ge 2$ lượt báo lỗi từ các học viên khác nhau, hoặc có tỷ lệ trả lời sai > 85% sau tối thiểu 20 lượt trả lời, đồng thời chuyển câu đó về trạng thái chờ quản trị viên rà soát.
- **FR-012**: Khi tạo đề cho phiên luyện tập mới, hệ thống MUST ưu tiên phát các câu học viên chưa làm gần đây (kết hợp hài hòa câu gốc chuẩn và câu biến thể AI đang hoạt động) và không làm thay đổi hành vi chấm điểm, lưu phiên làm dở, Ma trận Nhầm lẫn 4×4 hay 3 công cụ Chatbot AI chuẩn Hiến pháp.

### Key Entities *(include if feature involves data)*

- **Câu hỏi Biến thể Từ loại (AI-Generated POS Cloze Question)**: Mở rộng trực tiếp từ thực thể Câu hỏi Điền Từ loại hiện có, liên kết chặt với một Họ từ và một Dạng từ mục tiêu cụ thể trong 4 từ loại; bổ sung nguồn gốc sinh câu, trạng thái chất lượng, dấu vân tay chống trùng lặp, tên mô hình sinh, tài khoản kích hoạt và bộ đếm hiệu quả thực tế (lượt hiển thị, lượt đúng, lượt báo lỗi).
- **Báo cáo Lỗi Câu hỏi (Question Quality Report)**: Ghi nhận phản hồi của từng học viên đối với một câu hỏi (mã câu hỏi, người báo cáo, lý do lỗi như "Có nhiều đáp án đúng" / "Câu sai ngữ pháp" / "Bản dịch chưa tự nhiên", ghi chú tùy chọn, thời điểm báo cáo), đảm bảo mỗi học viên chỉ tính 1 phiếu báo lỗi trên cùng một câu.
- **Yêu cầu Sinh Biến thể (Variant Generation Request)**: Đại diện cho một tác vụ tạo mới biến thể cho một họ từ (và từ loại mục tiêu ưu tiên), ghi nhận trạng thái xử lý (đang chờ, thành công, bị loại ở kiểm định, bỏ qua do đạt giới hạn) để tránh sinh trùng lặp khi có nhiều yêu cầu đồng thời.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% câu biến thể AI được lưu vào kho câu hỏi vượt qua kiểm định 2 tầng (đúng 1 chỗ trống, không sai lệch 4 dạng từ chuẩn, không trùng câu cũ và chỉ có duy nhất 1 phương án hợp ngữ pháp).
- **SC-002**: Thời gian khởi tạo phiên luyện tập chứa câu biến thể AI đã lưu giữ nguyên tốc độ tương đương bộ câu gốc (dưới 500ms từ góc nhìn người học), và thao tác nộp bài của học viên không bị trễ thêm do tác vụ sinh câu mới.
- **SC-003**: Học viên quay lại luyện tập cùng chủ đề lần thứ 2 trở đi gặp tối thiểu 50% câu ngữ cảnh mới (khi kho biến thể cho chủ đề đó đã được sinh), giúp giảm hiện tượng nhớ vẹt mặt câu cố định.
- **SC-004**: 100% câu biến thể AI nhận đủ ngưỡng báo lỗi ($\ge 2$ học viên báo cáo) hoặc tỷ lệ sai > 85% sau $\ge 20$ lượt làm được tự động gỡ khỏi vòng phát đề mới ngay trong lần cập nhật kế tiếp mà không cần can thiệp thủ công.
- **SC-005**: Không có bất kỳ thay đổi nào tới 9 cột chuẩn của kho từ vựng Oxford 3000, không phát sinh audio nhị phân, và giữ nguyên 100% hành vi của 3 công cụ Chatbot AI chuẩn Hiến pháp.

## Assumptions

- Hệ thống đã có sẵn kho 254 họ từ (1.016 dạng từ chuẩn) cùng tính năng luyện tập 4-POS Cloze, Ma trận Nhầm lẫn 4×4 và cơ chế lưu/khôi phục phiên làm dở từ tính năng `005-contextual-topic-review`.
- Dịch vụ trí tuệ nhân tạo (AI) tạo sinh đã được cấu hình sẵn ở phía máy chủ cùng cơ chế kiểm soát tần suất và hạn mức sử dụng hằng ngày.
- Hệ thống đã có sẵn vai trò Quản trị viên (Admin) phục vụ rà soát nội dung sau này; mức độ chi tiết của màn hình duyệt câu sẽ điều chỉnh tương ứng theo lựa chọn ở Câu hỏi 2.
- Phản hồi báo cáo lỗi tập trung vào các câu biến thể do AI tạo (vẫn có thể ghi nhận góp ý cho câu gốc nếu cần, nhưng quy tắc tự động tạm ẩn chỉ áp dụng cho câu biến thể AI để bảo vệ bộ câu hỏi gốc).
