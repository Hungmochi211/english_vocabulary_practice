export interface TopicReflexOption {
  id: 'A' | 'B';
  text: string;
  vi: string;
}

export interface TopicReflexQuestion {
  id: string;
  topicId: number;
  topicLabel: string;
  questionText: string;
  questionVi: string;
  options: [TopicReflexOption, TopicReflexOption];
  correctOptionId: 'A' | 'B';
  structureHintVi: string;
}

export const TOPIC_REFLEX_BANK: TopicReflexQuestion[] = [
  // 1. Daily Life & Routines
  {
    id: 'tr-1-a',
    topicId: 1,
    topicLabel: 'Daily Life & Routines',
    questionText: 'What time do you usually wake up on weekdays?',
    questionVi: 'Bạn thường thức dậy lúc mấy giờ vào các ngày trong tuần?',
    options: [
      { id: 'A', text: 'I usually wake up at 6:30 AM.', vi: 'Mình thường dậy lúc 6 giờ 30 sáng.' },
      { id: 'B', text: 'Yes, my kitchen is very big.', vi: 'Vâng, căn bếp của mình rất rộng.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Câu hỏi về thói quen giờ giấc ("What time do you usually...?") → trả lời bằng "I usually + V + at [giờ]".',
  },
  {
    id: 'tr-1-b',
    topicId: 1,
    topicLabel: 'Daily Life & Routines',
    questionText: 'How do you relax after a long day?',
    questionVi: 'Bạn thư giãn như thế nào sau một ngày dài?',
    options: [
      { id: 'A', text: 'It is raining outside right now.', vi: 'Ngoài trời bây giờ đang mưa.' },
      { id: 'B', text: 'I like listening to music and taking a shower.', vi: 'Mình thích nghe nhạc và tắm thư giãn.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Câu hỏi cách thức ("How do you...?") → mở đầu bằng "I like + V-ing..." hoặc "I usually + V...".',
  },

  // 2. Travel & Transportation
  {
    id: 'tr-2-a',
    topicId: 2,
    topicLabel: 'Travel & Transportation',
    questionText: 'How do you usually get to the airport?',
    questionVi: 'Bạn thường đi ra sân bay bằng cách nào?',
    options: [
      { id: 'A', text: 'I usually take a taxi or a shuttle bus.', vi: 'Mình thường bắt taxi hoặc xe buýt trung chuyển.' },
      { id: 'B', text: 'The passport is green and blue.', vi: 'Cuốn hộ chiếu màu xanh lá và xanh dương.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Hỏi phương tiện ("How do you get to...?") → dùng cấu trúc "I usually take a [phương tiện]" hoặc "by [phương tiện]".',
  },
  {
    id: 'tr-2-b',
    topicId: 2,
    topicLabel: 'Travel & Transportation',
    questionText: 'Excuse me, where is the nearest train station?',
    questionVi: 'Xin lỗi, nhà ga tàu gần nhất ở đâu ạ?',
    options: [
      { id: 'A', text: 'I ate noodles for breakfast.', vi: 'Mình đã ăn phở vào bữa sáng.' },
      { id: 'B', text: 'Go straight and turn left at the corner.', vi: 'Đi thẳng rồi rẽ trái ở góc đường.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Câu hỏi chỉ đường ("Where is...?") → dùng mệnh lệnh ngắn "Go straight / Turn left / It is near...".',
  },

  // 3. People & Relationships
  {
    id: 'tr-3-a',
    topicId: 3,
    topicLabel: 'People & Relationships',
    questionText: 'What is your best friend like?',
    questionVi: 'Bạn thân nhất của bạn là người như thế nào?',
    options: [
      { id: 'A', text: 'She is very friendly and always listens to me.', vi: 'Cô ấy rất thân thiện và luôn lắng nghe mình.' },
      { id: 'B', text: 'She lives on the third floor.', vi: 'Cô ấy sống ở tầng ba.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Cấu trúc "What is [ai đó] like?" hỏi TÍNH CÁCH → trả lời "He/She is + [tính từ]".',
  },
  {
    id: 'tr-3-b',
    topicId: 3,
    topicLabel: 'People & Relationships',
    questionText: 'Do you get along well with your neighbors?',
    questionVi: 'Bạn có hòa thuận với hàng xóm không?',
    options: [
      { id: 'A', text: 'The table is made of wood.', vi: 'Cái bàn được làm bằng gỗ.' },
      { id: 'B', text: 'Yes, we often chat and help each other.', vi: 'Có, chúng mình hay trò chuyện và giúp đỡ nhau.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Câu hỏi Yes/No về mối quan hệ ("Do you get along...?") → mở đầu "Yes/No" kèm lý do ngắn.',
  },

  // 4. Education & Work
  {
    id: 'tr-4-a',
    topicId: 4,
    topicLabel: 'Education & Work',
    questionText: 'What do you enjoy most about your job or studies?',
    questionVi: 'Bạn thích điều gì nhất ở công việc hoặc việc học của mình?',
    options: [
      { id: 'A', text: 'I enjoy learning new skills with my team.', vi: 'Mình thích học kỹ năng mới cùng cả nhóm.' },
      { id: 'B', text: 'My pencil costs two dollars.', vi: 'Cây bút chì của mình giá hai đô la.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Hỏi sở thích ("What do you enjoy most...?") → dùng "I enjoy + V-ing..." hoặc "I love + N/V-ing".',
  },
  {
    id: 'tr-4-b',
    topicId: 4,
    topicLabel: 'Education & Work',
    questionText: 'When is your next English exam?',
    questionVi: 'Kỳ thi tiếng Anh tiếp theo của bạn khi nào?',
    options: [
      { id: 'A', text: 'It is a very tall building.', vi: 'Đó là một tòa nhà rất cao.' },
      { id: 'B', text: 'It is next Friday morning.', vi: 'Nó diễn ra vào sáng thứ Sáu tuần sau.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Hỏi thời điểm ("When is...?") → trả lời bằng "It is + on/next [thời gian]".',
  },

  // 5. Food & Health
  {
    id: 'tr-5-a',
    topicId: 5,
    topicLabel: 'Food & Health',
    questionText: 'Would you like some coffee or tea?',
    questionVi: 'Bạn có muốn uống chút cà phê hay trà không?',
    options: [
      { id: 'A', text: 'Yes, I would love a cup of tea, please.', vi: 'Vâng, cho mình một tách trà nhé.' },
      { id: 'B', text: 'The chair is next to the window.', vi: 'Cái ghế ở cạnh cửa sổ.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Lời mời lịch sự ("Would you like...?") → đáp bằng "Yes, please / I would love..." hoặc "No, thank you".',
  },
  {
    id: 'tr-5-b',
    topicId: 5,
    topicLabel: 'Food & Health',
    questionText: 'How often do you exercise each week?',
    questionVi: 'Bạn tập thể dục bao nhiêu lần mỗi tuần?',
    options: [
      { id: 'A', text: 'My shoes are under the bed.', vi: 'Giày của mình ở dưới gầm giường.' },
      { id: 'B', text: 'I work out three times a week.', vi: 'Mình tập ba lần một tuần.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Hỏi tần suất ("How often...?") → dùng "I + V + [số lần] times a week".',
  },

  // 6. Home & Environment
  {
    id: 'tr-6-a',
    topicId: 6,
    topicLabel: 'Home & Environment',
    questionText: 'What can we do to save electricity at home?',
    questionVi: 'Chúng ta có thể làm gì để tiết kiệm điện ở nhà?',
    options: [
      { id: 'A', text: 'We should turn off lights when leaving a room.', vi: 'Chúng ta nên tắt đèn khi rời khỏi phòng.' },
      { id: 'B', text: 'I watched a soccer match yesterday.', vi: 'Hôm qua mình đã xem một trận bóng đá.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Câu hỏi gợi ý hành động ("What can we do...?") → dùng "We should + V...".',
  },
  {
    id: 'tr-6-b',
    topicId: 6,
    topicLabel: 'Home & Environment',
    questionText: 'Do you prefer living in a house or an apartment?',
    questionVi: 'Bạn thích sống ở nhà riêng hay chung cư hơn?',
    options: [
      { id: 'A', text: 'The train arrives at noon.', vi: 'Tàu đến lúc giữa trưa.' },
      { id: 'B', text: 'I prefer an apartment because it is convenient.', vi: 'Mình thích chung cư hơn vì nó tiện lợi.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Câu hỏi lựa chọn ("Do you prefer A or B?") → trả lời "I prefer [A/B] because...".',
  },

  // 7. Entertainment & Media
  {
    id: 'tr-7-a',
    topicId: 7,
    topicLabel: 'Entertainment & Media',
    questionText: 'What kind of movies do you like watching?',
    questionVi: 'Bạn thích xem thể loại phim nào?',
    options: [
      { id: 'A', text: 'I really like comedies and action movies.', vi: 'Mình rất thích phim hài và phim hành động.' },
      { id: 'B', text: 'My dictionary has five hundred pages.', vi: 'Từ điển của mình có năm trăm trang.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Hỏi thể loại yêu thích ("What kind of...?") → dùng "I really like + [tên thể loại]".',
  },
  {
    id: 'tr-7-b',
    topicId: 7,
    topicLabel: 'Entertainment & Media',
    questionText: 'Did you enjoy the concert last weekend?',
    questionVi: 'Bạn có thích buổi hòa nhạc cuối tuần trước không?',
    options: [
      { id: 'A', text: 'I usually buy apples at the market.', vi: 'Mình thường mua táo ở chợ.' },
      { id: 'B', text: 'Yes, the music and energy were amazing!', vi: 'Có, âm nhạc và không khí thật tuyệt vời!' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Câu hỏi quá khứ ("Did you enjoy...?") → trả lời Yes/No + nhận xét dùng thì quá khứ ("was/were").',
  },

  // 8. Communication & Feelings
  {
    id: 'tr-8-a',
    topicId: 8,
    topicLabel: 'Communication & Feelings',
    questionText: 'How are you feeling about your presentation?',
    questionVi: 'Bạn cảm thấy thế nào về bài thuyết trình của mình?',
    options: [
      { id: 'A', text: 'I feel a bit nervous, but ready to try.', vi: 'Mình hơi hồi hộp, nhưng đã sẵn sàng thử sức.' },
      { id: 'B', text: 'The store closes at nine o’clock.', vi: 'Cửa hàng đóng cửa lúc chín giờ.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Hỏi cảm xúc ("How are you feeling...?") → mở đầu "I feel + [tính từ cảm xúc]".',
  },
  {
    id: 'tr-8-b',
    topicId: 8,
    topicLabel: 'Communication & Feelings',
    questionText: 'Could you speak a little more slowly, please?',
    questionVi: 'Bạn có thể nói chậm hơn một chút được không?',
    options: [
      { id: 'A', text: 'Yes, it is a red bicycle.', vi: 'Vâng, đó là một chiếc xe đạp màu đỏ.' },
      { id: 'B', text: 'Of course, let me repeat that clearly.', vi: 'Tất nhiên rồi, để mình nhắc lại rõ hơn.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Lời nhờ lịch sự ("Could you...?") → đồng ý bằng "Of course / Sure, let me...".',
  },

  // 9. Academic & Education
  {
    id: 'tr-9-a',
    topicId: 9,
    topicLabel: 'Academic & Education',
    questionText: 'How do you prepare for an important research paper?',
    questionVi: 'Bạn chuẩn bị thế nào cho một bài nghiên cứu quan trọng?',
    options: [
      { id: 'A', text: 'I first make an outline and gather reliable sources.', vi: 'Trước tiên mình lập dàn ý và tìm nguồn tin cậy.' },
      { id: 'B', text: 'My favorite color is bright yellow.', vi: 'Màu yêu thích của mình là vàng tươi.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Nêu quy trình chuẩn bị → dùng "First, I + V... and + V...".',
  },
  {
    id: 'tr-9-b',
    topicId: 9,
    topicLabel: 'Academic & Education',
    questionText: 'Why do you think lifelong learning matters?',
    questionVi: 'Theo bạn vì sao việc học tập suốt đời lại quan trọng?',
    options: [
      { id: 'A', text: 'The soup needs a little more salt.', vi: 'Món súp cần thêm một chút muối.' },
      { id: 'B', text: 'Because it helps us adapt to a changing world.', vi: 'Vì nó giúp chúng ta thích nghi với thế giới luôn đổi thay.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Hỏi lý do/quan điểm ("Why do you think...?") → bắt đầu bằng "Because it helps / allows...".',
  },

  // 10. Business & Workplace
  {
    id: 'tr-10-a',
    topicId: 10,
    topicLabel: 'Business & Workplace',
    questionText: 'Can we reschedule our meeting to tomorrow morning?',
    questionVi: 'Chúng ta có thể dời cuộc họp sang sáng mai được không?',
    options: [
      { id: 'A', text: 'Sure, ten o’clock tomorrow works well for me.', vi: 'Được chứ, 10 giờ sáng mai rất phù hợp với mình.' },
      { id: 'B', text: 'No, I am wearing a blue shirt.', vi: 'Không, mình đang mặc áo sơ mi xanh.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Đề nghị dời lịch → đáp "Sure, [giờ] works well for me" hoặc "Sorry, I am busy then".',
  },
  {
    id: 'tr-10-b',
    topicId: 10,
    topicLabel: 'Business & Workplace',
    questionText: 'What is our top priority for this project?',
    questionVi: 'Ưu tiên hàng đầu của chúng ta cho dự án này là gì?',
    options: [
      { id: 'A', text: 'I forgot my umbrella on the bus.', vi: 'Mình để quên ô trên xe buýt.' },
      { id: 'B', text: 'Finishing the client demo before Friday.', vi: 'Hoàn thiện bản demo cho khách hàng trước thứ Sáu.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Hỏi mục tiêu ưu tiên → nêu hành động ngắn "V-ing... before [mốc thời gian]".',
  },

  // 11. Health & Environment
  {
    id: 'tr-11-a',
    topicId: 11,
    topicLabel: 'Health & Environment',
    questionText: 'What should we do to reduce plastic waste?',
    questionVi: 'Chúng ta nên làm gì để giảm rác thải nhựa?',
    options: [
      { id: 'A', text: 'We can bring reusable bags when shopping.', vi: 'Chúng ta có thể mang túi tái sử dụng khi đi mua sắm.' },
      { id: 'B', text: 'He plays guitar every Sunday night.', vi: 'Anh ấy chơi đàn guitar tối Chủ nhật hàng tuần.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Câu hỏi giải pháp ("What should we do...?") → dùng "We can / should + V...".',
  },
  {
    id: 'tr-11-b',
    topicId: 11,
    topicLabel: 'Health & Environment',
    questionText: 'Why is clean air essential for public health?',
    questionVi: 'Tại sao không khí sạch lại thiết yếu với sức khỏe cộng đồng?',
    options: [
      { id: 'A', text: 'My desk lamp broke yesterday.', vi: 'Đèn bàn của mình bị hỏng hôm qua.' },
      { id: 'B', text: 'It lowers the risk of breathing diseases.', vi: 'Nó giúp giảm nguy cơ mắc các bệnh về hô hấp.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Giải thích tác động → dùng "It lowers / prevents / improves + [cụm danh từ]".',
  },

  // 12. Media & Culture
  {
    id: 'tr-12-a',
    topicId: 12,
    topicLabel: 'Media & Culture',
    questionText: 'Do you think social media shapes modern culture?',
    questionVi: 'Bạn có nghĩ mạng xã hội định hình văn hóa hiện đại không?',
    options: [
      { id: 'A', text: 'Yes, trends spread globally within hours.', vi: 'Có, xu hướng lan rộng toàn cầu chỉ trong vài giờ.' },
      { id: 'B', text: 'The milk is inside the refrigerator.', vi: 'Sữa đang để ở trong tủ lạnh.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Câu hỏi quan điểm ("Do you think...?") → đáp "Yes/No" kèm 1 ví dụ/lý do ngắn.',
  },
  {
    id: 'tr-12-b',
    topicId: 12,
    topicLabel: 'Media & Culture',
    questionText: 'Which cultural festival would you recommend visiting?',
    questionVi: 'Bạn sẽ gợi ý nên tham gia lễ hội văn hóa nào?',
    options: [
      { id: 'A', text: 'I need to charge my laptop battery.', vi: 'Mình cần sạc pin máy tính xách tay.' },
      { id: 'B', text: 'You should definitely experience Tet in Vietnam.', vi: 'Bạn nhất định nên trải nghiệm Tết ở Việt Nam.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Gợi ý trải nghiệm → dùng cấu trúc "You should definitely + V...".',
  },

  // 13. Personal & Social Psychology
  {
    id: 'tr-13-a',
    topicId: 13,
    topicLabel: 'Personal & Social Psychology',
    questionText: 'How do you manage stress before an important decision?',
    questionVi: 'Bạn quản lý căng thẳng thế nào trước một quyết định quan trọng?',
    options: [
      { id: 'A', text: 'I take deep breaths and write down my options.', vi: 'Mình hít thở sâu và viết ra các lựa chọn.' },
      { id: 'B', text: 'The supermarket sells fresh vegetables.', vi: 'Siêu thị bán rất nhiều rau tươi.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Nêu thói quen xử lý cảm xúc → dùng "I + V... and + V...".',
  },
  {
    id: 'tr-13-b',
    topicId: 13,
    topicLabel: 'Personal & Social Psychology',
    questionText: 'What motivates you to stay consistent?',
    questionVi: 'Điều gì tạo động lực giúp bạn duy trì sự kiên trì?',
    options: [
      { id: 'A', text: 'The window was opened this morning.', vi: 'Cửa sổ đã được mở sáng nay.' },
      { id: 'B', text: 'Seeing small progress every single day.', vi: 'Nhìn thấy sự tiến bộ nhỏ mỗi ngày.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Hỏi nguồn động lực → trả lời bằng cụm "V-ing..." hoặc "It motivates me because...".',
  },

  // 14. Science & Technology
  {
    id: 'tr-14-a',
    topicId: 14,
    topicLabel: 'Science & Technology',
    questionText: 'How has AI changed the way you learn English?',
    questionVi: 'AI đã thay đổi cách bạn học tiếng Anh như thế nào?',
    options: [
      { id: 'A', text: 'It gives me instant feedback whenever I practice.', vi: 'Nó phản hồi ngay lập tức mỗi khi mình luyện tập.' },
      { id: 'B', text: 'The park closes on Monday evenings.', vi: 'Công viên đóng cửa vào tối thứ Hai.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Nêu tác động công nghệ → dùng "It gives / helps me + [lợi ích]".',
  },
  {
    id: 'tr-14-b',
    topicId: 14,
    topicLabel: 'Science & Technology',
    questionText: 'What is one technology you cannot live without?',
    questionVi: 'Một công nghệ nào bạn không thể sống thiếu?',
    options: [
      { id: 'A', text: 'I baked a chocolate cake yesterday.', vi: 'Hôm qua mình đã nướng bánh sô-cô-la.' },
      { id: 'B', text: 'Definitely my smartphone for study and communication.', vi: 'Chắc chắn là điện thoại để học tập và liên lạc.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Nêu lựa chọn kèm mục đích → "Definitely my [thiết bị] for [V-ing/N]".',
  },

  // 15. Society & Law
  {
    id: 'tr-15-a',
    topicId: 15,
    topicLabel: 'Society & Law',
    questionText: 'Why should citizens respect traffic laws?',
    questionVi: 'Tại sao người dân nên tuân thủ luật giao thông?',
    options: [
      { id: 'A', text: 'Because it keeps everyone safe on the road.', vi: 'Vì điều đó giúp mọi người an toàn trên đường.' },
      { id: 'B', text: 'My cat loves sleeping in the sun.', vi: 'Con mèo nhà mình thích ngủ ngoài nắng.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Câu hỏi "Why should...?" → trả lời bằng "Because it keeps / protects...".',
  },
  {
    id: 'tr-15-b',
    topicId: 15,
    topicLabel: 'Society & Law',
    questionText: 'What makes a community feel safe and supportive?',
    questionVi: 'Điều gì giúp một cộng đồng trở nên an toàn và gắn kết?',
    options: [
      { id: 'A', text: 'The notebook is blue and empty.', vi: 'Cuốn vở màu xanh và còn trống.' },
      { id: 'B', text: 'Mutual trust and respect among neighbors.', vi: 'Sự tin tưởng và tôn trọng lẫn nhau giữa hàng xóm.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Nêu yếu tố cốt lõi → dùng cụm danh từ ngắn gọn (ví dụ: "Mutual trust and...").',
  },

  // 16. Travel & Global Issues
  {
    id: 'tr-16-a',
    topicId: 16,
    topicLabel: 'Travel & Global Issues',
    questionText: 'How can tourists travel more responsibly?',
    questionVi: 'Du khách có thể đi du lịch có trách nhiệm hơn bằng cách nào?',
    options: [
      { id: 'A', text: 'By respecting local culture and reducing waste.', vi: 'Bằng cách tôn trọng văn hóa địa phương và giảm rác thải.' },
      { id: 'B', text: 'My phone screen is cracked again.', vi: 'Màn hình điện thoại mình lại bị nứt rồi.' },
    ],
    correctOptionId: 'A',
    structureHintVi: 'Trả lời câu hỏi cách thức ("How can...?") → dùng "By + V-ing... and + V-ing...".',
  },
  {
    id: 'tr-16-b',
    topicId: 16,
    topicLabel: 'Travel & Global Issues',
    questionText: 'What global issue concerns young people the most today?',
    questionVi: 'Vấn đề toàn cầu nào khiến giới trẻ quan tâm nhất hiện nay?',
    options: [
      { id: 'A', text: 'The coffee shop opens at seven.', vi: 'Quán cà phê mở cửa lúc bảy giờ.' },
      { id: 'B', text: 'Climate change and sustainable energy.', vi: 'Biến đổi khí hậu và năng lượng bền vững.' },
    ],
    correctOptionId: 'B',
    structureHintVi: 'Nêu vấn đề toàn cầu → dùng cụm danh từ như "Climate change and...".',
  },
];

export function pickTopicReflexQuestions(
  topicId?: number | null,
  count = 2,
): TopicReflexQuestion[] {
  const matched =
    topicId && Number.isFinite(topicId)
      ? TOPIC_REFLEX_BANK.filter((q) => q.topicId === topicId)
      : [];
  const pool = matched.length >= count ? matched : [...matched, ...TOPIC_REFLEX_BANK];
  const unique: TopicReflexQuestion[] = [];
  const seen = new Set<string>();
  for (const q of pool) {
    if (!seen.has(q.id)) {
      seen.add(q.id);
      unique.push(q);
      if (unique.length === count) break;
    }
  }
  return unique;
}
