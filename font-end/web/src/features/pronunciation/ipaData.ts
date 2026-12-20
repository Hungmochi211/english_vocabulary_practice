export type IpaCategory = 'vowel' | 'consonant';

export interface IpaExampleWord {
  word: string;
  ipa: string;
  meaning: string;
}

export interface IpaSoundItem {
  id: string;
  symbol: string;
  category: IpaCategory;
  exampleWord: string;
  exampleIpa: string;
  tipVi: string;
  commonMistakeVi: string;
  words: IpaExampleWord[];
}

export interface MinimalPairDrill {
  id: string;
  title: string;
  soundIds: [string, string];
  wordA: string;
  ipaA: string;
  meaningA: string;
  wordB: string;
  ipaB: string;
  meaningB: string;
  hintVi: string;
}

export const IPA_SOUNDS: IpaSoundItem[] = [
  // --- Vowels ---
  {
    id: 'v-a',
    symbol: 'ɑ',
    category: 'vowel',
    exampleWord: 'hot',
    exampleIpa: '/hɑːt/',
    tipVi: 'Mở miệng rộng và hạ thấp hàm dưới, lưỡi đặt thấp ở phía sau.',
    commonMistakeVi: 'Hay đọc ngắn và hẹp giống chữ "o" tiếng Việt.',
    words: [
      { word: 'hot', ipa: '/hɑːt/', meaning: 'nóng' },
      { word: 'job', ipa: '/dʒɑːb/', meaning: 'công việc' },
      { word: 'stop', ipa: '/stɑːp/', meaning: 'dừng lại' },
      { word: 'father', ipa: '/ˈfɑːðər/', meaning: 'bố' },
    ],
  },
  {
    id: 'v-ae',
    symbol: 'æ',
    category: 'vowel',
    exampleWord: 'cat',
    exampleIpa: '/kæt/',
    tipVi: 'Mở miệng rộng hơn âm "e" và kéo nhẹ khóe miệng sang hai bên (âm "a bẹt").',
    commonMistakeVi: 'Dễ bị nhầm giữa "cat" (/æ/) và "bet" (/ɛ/).',
    words: [
      { word: 'cat', ipa: '/kæt/', meaning: 'con mèo' },
      { word: 'bag', ipa: '/bæɡ/', meaning: 'cái túi' },
      { word: 'happy', ipa: '/ˈhæpi/', meaning: 'vui vẻ' },
      { word: 'travel', ipa: '/ˈtrævəl/', meaning: 'du lịch' },
    ],
  },
  {
    id: 'v-wedge',
    symbol: 'ʌ',
    category: 'vowel',
    exampleWord: 'but',
    exampleIpa: '/bʌt/',
    tipVi: 'Thả lỏng miệng, phát âm ngắn, gọn giữa âm "ă" và "ơ".',
    commonMistakeVi: 'Đừng kéo dài âm như chữ "a" thường.',
    words: [
      { word: 'but', ipa: '/bʌt/', meaning: 'nhưng' },
      { word: 'cup', ipa: '/kʌp/', meaning: 'cái cốc' },
      { word: 'love', ipa: '/lʌv/', meaning: 'yêu' },
      { word: 'money', ipa: '/ˈmʌni/', meaning: 'tiền' },
    ],
  },
  {
    id: 'v-e',
    symbol: 'ɛ',
    category: 'vowel',
    exampleWord: 'bed',
    exampleIpa: '/bɛd/',
    tipVi: 'Mở miệng vừa phải, lưỡi hơi cao hơn so với âm /æ/, đọc ngắn gọn.',
    commonMistakeVi: 'Hay đọc giống chữ "ê" hoặc quá mở như "a bẹt".',
    words: [
      { word: 'bed', ipa: '/bɛd/', meaning: 'cái giường' },
      { word: 'pen', ipa: '/pɛn/', meaning: 'cây bút' },
      { word: 'friend', ipa: '/frɛnd/', meaning: 'bạn bè' },
      { word: 'check', ipa: '/tʃɛk/', meaning: 'kiểm tra' },
    ],
  },
  {
    id: 'v-ei',
    symbol: 'eɪ',
    category: 'vowel',
    exampleWord: 'say',
    exampleIpa: '/seɪ/',
    tipVi: 'Lướt nhanh từ âm /e/ sang /ɪ/, hơi kéo nhẹ khóe miệng lên.',
    commonMistakeVi: 'Người Việt hay đọc thành chữ "ê" đơn cứng.',
    words: [
      { word: 'say', ipa: '/seɪ/', meaning: 'nói' },
      { word: 'day', ipa: '/deɪ/', meaning: 'ngày' },
      { word: 'name', ipa: '/neɪm/', meaning: 'tên' },
      { word: 'train', ipa: '/treɪn/', meaning: 'tàu hỏa' },
    ],
  },
  {
    id: 'v-ih',
    symbol: 'ɪ',
    category: 'vowel',
    exampleWord: 'ship',
    exampleIpa: '/ʃɪp/',
    tipVi: 'Môi thả lỏng, âm phát ra ngắn và dứt khoát (hơi pha giữa i và ê).',
    commonMistakeVi: 'Rất dễ nhầm với /iː/ dài trong "sheep".',
    words: [
      { word: 'ship', ipa: '/ʃɪp/', meaning: 'con tàu' },
      { word: 'sit', ipa: '/sɪt/', meaning: 'ngồi' },
      { word: 'fish', ipa: '/fɪʃ/', meaning: 'con cá' },
      { word: 'visit', ipa: '/ˈvɪzɪt/', meaning: 'thăm' },
    ],
  },
  {
    id: 'v-i',
    symbol: 'iː',
    category: 'vowel',
    exampleWord: 'sheep',
    exampleIpa: '/ʃiːp/',
    tipVi: 'Căng khóe miệng như đang cười nhẹ và kéo dài âm "i".',
    commonMistakeVi: 'Đọc quá ngắn sẽ biến "sheep" thành "ship".',
    words: [
      { word: 'sheep', ipa: '/ʃiːp/', meaning: 'con cừu' },
      { word: 'see', ipa: '/siː/', meaning: 'nhìn thấy' },
      { word: 'green', ipa: '/ɡriːn/', meaning: 'màu xanh lá' },
      { word: 'speak', ipa: '/spiːk/', meaning: 'nói chuyện' },
    ],
  },
  {
    id: 'v-ou',
    symbol: 'oʊ',
    category: 'vowel',
    exampleWord: 'boat',
    exampleIpa: '/boʊt/',
    tipVi: 'Bắt đầu bằng "ô" rồi khép tròn môi dần về âm /ʊ/.',
    commonMistakeVi: 'Hay đọc phẳng thành chữ "ô" đơn tiếng Việt.',
    words: [
      { word: 'boat', ipa: '/boʊt/', meaning: 'con thuyền' },
      { word: 'home', ipa: '/hoʊm/', meaning: 'nhà' },
      { word: 'go', ipa: '/ɡoʊ/', meaning: 'đi' },
      { word: 'phone', ipa: '/foʊn/', meaning: 'điện thoại' },
    ],
  },
  {
    id: 'v-uh',
    symbol: 'ʊ',
    category: 'vowel',
    exampleWord: 'foot',
    exampleIpa: '/fʊt/',
    tipVi: 'Môi hơi tròn nhưng thả lỏng, phát âm nhanh và ngắn.',
    commonMistakeVi: 'Dễ nhầm với /uː/ dài trong "food" hoặc "fool".',
    words: [
      { word: 'foot', ipa: '/fʊt/', meaning: 'bàn chân' },
      { word: 'book', ipa: '/bʊk/', meaning: 'quyển sách' },
      { word: 'good', ipa: '/ɡʊd/', meaning: 'tốt' },
      { word: 'look', ipa: '/lʊk/', meaning: 'nhìn' },
    ],
  },
  {
    id: 'v-u',
    symbol: 'uː',
    category: 'vowel',
    exampleWord: 'food',
    exampleIpa: '/fuːd/',
    tipVi: 'Chu tròn môi về phía trước và kéo dài âm "u".',
    commonMistakeVi: 'Môi chưa đủ tròn và âm bị cắt quá ngắn.',
    words: [
      { word: 'food', ipa: '/fuːd/', meaning: 'thức ăn' },
      { word: 'blue', ipa: '/bluː/', meaning: 'màu xanh dương' },
      { word: 'school', ipa: '/skuːl/', meaning: 'trường học' },
      { word: 'room', ipa: '/ruːm/', meaning: 'căn phòng' },
    ],
  },
  {
    id: 'v-au',
    symbol: 'aʊ',
    category: 'vowel',
    exampleWord: 'cow',
    exampleIpa: '/kaʊ/',
    tipVi: 'Mở rộng miệng ở âm /a/ rồi khép tròn môi về /ʊ/.',
    commonMistakeVi: 'Hay thiếu bước khép tròn môi ở cuối âm.',
    words: [
      { word: 'cow', ipa: '/kaʊ/', meaning: 'con bò' },
      { word: 'now', ipa: '/naʊ/', meaning: 'bây giờ' },
      { word: 'house', ipa: '/haʊs/', meaning: 'ngôi nhà' },
      { word: 'sound', ipa: '/saʊnd/', meaning: 'âm thanh' },
    ],
  },
  {
    id: 'v-oi',
    symbol: 'ɔɪ',
    category: 'vowel',
    exampleWord: 'boy',
    exampleIpa: '/bɔɪ/',
    tipVi: 'Tròn môi ở âm /ɔ/ rồi lướt nhanh sang âm /ɪ/.',
    commonMistakeVi: 'Cần rõ cả 2 âm chuyển tiếp, không đọc cụt.',
    words: [
      { word: 'boy', ipa: '/bɔɪ/', meaning: 'cậu bé' },
      { word: 'toy', ipa: '/tɔɪ/', meaning: 'đồ chơi' },
      { word: 'voice', ipa: '/vɔɪs/', meaning: 'giọng nói' },
      { word: 'enjoy', ipa: '/ɪnˈdʒɔɪ/', meaning: 'thưởng thức' },
    ],
  },
  {
    id: 'v-schwa',
    symbol: 'ə',
    category: 'vowel',
    exampleWord: 'about',
    exampleIpa: '/əˈbaʊt/',
    tipVi: 'Âm nhẹ và ngắn nhất trong tiếng Anh, thả lỏng hoàn toàn môi và lưỡi.',
    commonMistakeVi: 'Hay nhấn quá mạnh âm không có trọng âm.',
    words: [
      { word: 'about', ipa: '/əˈbaʊt/', meaning: 'về' },
      { word: 'teacher', ipa: '/ˈtiːtʃər/', meaning: 'giáo viên' },
      { word: 'banana', ipa: '/bəˈnænə/', meaning: 'quả chuối' },
      { word: 'sofa', ipa: '/ˈsoʊfə/', meaning: 'ghế sofa' },
    ],
  },
  {
    id: 'v-er',
    symbol: 'ɜː',
    category: 'vowel',
    exampleWord: 'bird',
    exampleIpa: '/bɜːrd/',
    tipVi: 'Miệng hơi mở, uốn nhẹ đầu lưỡi lên (với giọng Mỹ) và kéo dài âm "ơ".',
    commonMistakeVi: 'Thiếu độ dài hoặc quên uốn lưỡi nhẹ.',
    words: [
      { word: 'bird', ipa: '/bɜːrd/', meaning: 'con chim' },
      { word: 'work', ipa: '/wɜːrk/', meaning: 'làm việc' },
      { word: 'learn', ipa: '/lɜːrn/', meaning: 'học' },
      { word: 'world', ipa: '/wɜːrld/', meaning: 'thế giới' },
    ],
  },
  {
    id: 'v-aw',
    symbol: 'ɔː',
    category: 'vowel',
    exampleWord: 'door',
    exampleIpa: '/dɔːr/',
    tipVi: 'Môi tròn vừa, mở miệng hơi sâu và kéo dài âm "o/ô".',
    commonMistakeVi: 'Hay đọc ngắn giống âm /ɑ/.',
    words: [
      { word: 'door', ipa: '/dɔːr/', meaning: 'cánh cửa' },
      { word: 'water', ipa: '/ˈwɔːtər/', meaning: 'nước' },
      { word: 'call', ipa: '/kɔːl/', meaning: 'gọi điện' },
      { word: 'talk', ipa: '/tɔːk/', meaning: 'nói chuyện' },
    ],
  },

  // --- Consonants ---
  {
    id: 'c-b',
    symbol: 'b',
    category: 'consonant',
    exampleWord: 'book',
    exampleIpa: '/bʊk/',
    tipVi: 'Mím hai môi lại, bật hơi ra kèm rung dây thanh quản.',
    commonMistakeVi: 'Cuối từ hay bị nuốt mất âm /b/.',
    words: [
      { word: 'book', ipa: '/bʊk/', meaning: 'quyển sách' },
      { word: 'baby', ipa: '/ˈbeɪbi/', meaning: 'em bé' },
      { word: 'job', ipa: '/dʒɑːb/', meaning: 'công việc' },
      { word: 'best', ipa: '/bɛst/', meaning: 'tốt nhất' },
    ],
  },
  {
    id: 'c-ch',
    symbol: 'tʃ',
    category: 'consonant',
    exampleWord: 'chair',
    exampleIpa: '/tʃɛr/',
    tipVi: 'Chu môi nhẹ, chặn hơi ở lợi trên rồi bật ra mạnh (không rung họng).',
    commonMistakeVi: 'Hay đọc mềm thành "ch" tiếng Việt thiếu hơi bật.',
    words: [
      { word: 'chair', ipa: '/tʃɛr/', meaning: 'cái ghế' },
      { word: 'watch', ipa: '/wɑːtʃ/', meaning: 'đồng hồ / xem' },
      { word: 'chicken', ipa: '/ˈtʃɪkɪn/', meaning: 'con gà' },
      { word: 'lunch', ipa: '/lʌntʃ/', meaning: 'bữa trưa' },
    ],
  },
  {
    id: 'c-d',
    symbol: 'd',
    category: 'consonant',
    exampleWord: 'day',
    exampleIpa: '/deɪ/',
    tipVi: 'Đặt đầu lưỡi chạm lợi trên rồi bật nhẹ, có rung dây thanh.',
    commonMistakeVi: 'Cuối từ tiếng Anh vẫn cần bật nhẹ âm /d/.',
    words: [
      { word: 'day', ipa: '/deɪ/', meaning: 'ngày' },
      { word: 'dog', ipa: '/dɔːɡ/', meaning: 'con chó' },
      { word: 'good', ipa: '/ɡʊd/', meaning: 'tốt' },
      { word: 'read', ipa: '/riːd/', meaning: 'đọc' },
    ],
  },
  {
    id: 'c-f',
    symbol: 'f',
    category: 'consonant',
    exampleWord: 'fish',
    exampleIpa: '/fɪʃ/',
    tipVi: 'Chạm nhẹ răng trên lên môi dưới và thổi hơi đều (không rung).',
    commonMistakeVi: 'Không được mím cả hai môi như âm "ph" mềm.',
    words: [
      { word: 'fish', ipa: '/fɪʃ/', meaning: 'con cá' },
      { word: 'coffee', ipa: '/ˈkɔːfi/', meaning: 'cà phê' },
      { word: 'life', ipa: '/laɪf/', meaning: 'cuộc sống' },
      { word: 'phone', ipa: '/foʊn/', meaning: 'điện thoại' },
    ],
  },
  {
    id: 'c-g',
    symbol: 'ɡ',
    category: 'consonant',
    exampleWord: 'go',
    exampleIpa: '/ɡoʊ/',
    tipVi: 'Cuống lưỡi chạm ngạc mềm rồi bật xuống, có rung thanh quản.',
    commonMistakeVi: 'Cẩn thận khi /ɡ/ đứng cuối từ như "big", "bag".',
    words: [
      { word: 'go', ipa: '/ɡoʊ/', meaning: 'đi' },
      { word: 'big', ipa: '/bɪɡ/', meaning: 'to lớn' },
      { word: 'green', ipa: '/ɡriːn/', meaning: 'xanh lá' },
      { word: 'game', ipa: '/ɡeɪm/', meaning: 'trò chơi' },
    ],
  },
  {
    id: 'c-h',
    symbol: 'h',
    category: 'consonant',
    exampleWord: 'home',
    exampleIpa: '/hoʊm/',
    tipVi: 'Há miệng tự nhiên và thở nhẹ luồng hơi từ cổ họng ra.',
    commonMistakeVi: 'Không phát âm quá khàn như âm "kh" tiếng Việt.',
    words: [
      { word: 'home', ipa: '/hoʊm/', meaning: 'nhà' },
      { word: 'happy', ipa: '/ˈhæpi/', meaning: 'hạnh phúc' },
      { word: 'hello', ipa: '/həˈloʊ/', meaning: 'xin chào' },
      { word: 'help', ipa: '/hɛlp/', meaning: 'giúp đỡ' },
    ],
  },
  {
    id: 'c-dj',
    symbol: 'dʒ',
    category: 'consonant',
    exampleWord: 'job',
    exampleIpa: '/dʒɑːb/',
    tipVi: 'Giống khẩu hình âm /tʃ/ (chu môi) nhưng rung dây thanh quản.',
    commonMistakeVi: 'Hay đọc giống chữ "d" hoặc "gi" tiếng Việt.',
    words: [
      { word: 'job', ipa: '/dʒɑːb/', meaning: 'công việc' },
      { word: 'jump', ipa: '/dʒʌmp/', meaning: 'nhảy' },
      { word: 'orange', ipa: '/ˈɔːrɪndʒ/', meaning: 'quả cam' },
      { word: 'page', ipa: '/peɪdʒ/', meaning: 'trang giấy' },
    ],
  },
  {
    id: 'c-k',
    symbol: 'k',
    category: 'consonant',
    exampleWord: 'key',
    exampleIpa: '/kiː/',
    tipVi: 'Nâng cuống lưỡi chặn hơi rồi bật mạnh ra (có hơi gió).',
    commonMistakeVi: 'Đầu từ nhớ bật hơi rõ để không giống /ɡ/.',
    words: [
      { word: 'key', ipa: '/kiː/', meaning: 'chìa khóa' },
      { word: 'cake', ipa: '/keɪk/', meaning: 'bánh ngọt' },
      { word: 'like', ipa: '/laɪk/', meaning: 'thích' },
      { word: 'school', ipa: '/skuːl/', meaning: 'trường học' },
    ],
  },
  {
    id: 'c-l',
    symbol: 'l',
    category: 'consonant',
    exampleWord: 'light',
    exampleIpa: '/laɪt/',
    tipVi: 'Đầu lưỡi chạm nhẹ ngay sau răng cửa trên, hơi thoát hai bên lưỡi.',
    commonMistakeVi: 'Cuối từ (Dark L như "call", "feel") cần nâng lưỡi lên chạm lợi.',
    words: [
      { word: 'light', ipa: '/laɪt/', meaning: 'ánh sáng' },
      { word: 'love', ipa: '/lʌv/', meaning: 'yêu' },
      { word: 'feel', ipa: '/fiːl/', meaning: 'cảm thấy' },
      { word: 'small', ipa: '/smɔːl/', meaning: 'nhỏ' },
    ],
  },
  {
    id: 'c-r',
    symbol: 'r',
    category: 'consonant',
    exampleWord: 'right',
    exampleIpa: '/raɪt/',
    tipVi: 'Chu nhẹ môi, cuộn đầu lưỡi vào trong nhưng KHÔNG chạm vòm miệng.',
    commonMistakeVi: 'Rất dễ nhầm với /l/ hoặc rung lưỡi quá mạnh.',
    words: [
      { word: 'right', ipa: '/raɪt/', meaning: 'bên phải / đúng' },
      { word: 'read', ipa: '/riːd/', meaning: 'đọc' },
      { word: 'rain', ipa: '/reɪn/', meaning: 'mưa' },
      { word: 'travel', ipa: '/ˈtrævəl/', meaning: 'du lịch' },
    ],
  },
  {
    id: 'c-s',
    symbol: 's',
    category: 'consonant',
    exampleWord: 'see',
    exampleIpa: '/siː/',
    tipVi: 'Hai hàm răng gần khép, cười nhẹ và xì luồng hơi mảnh (không chu môi).',
    commonMistakeVi: 'Dễ nhầm với /ʃ/ (trong "she") hoặc hay quên âm cuối số nhiều.',
    words: [
      { word: 'see', ipa: '/siː/', meaning: 'nhìn' },
      { word: 'sun', ipa: '/sʌn/', meaning: 'mặt trời' },
      { word: 'bus', ipa: '/bʌs/', meaning: 'xe buýt' },
      { word: 'nice', ipa: '/naɪs/', meaning: 'tốt đẹp' },
    ],
  },
  {
    id: 'c-sh',
    symbol: 'ʃ',
    category: 'consonant',
    exampleWord: 'she',
    exampleIpa: '/ʃiː/',
    tipVi: 'Chu tròn môi về phía trước và đẩy hơi ra êm như ra hiệu "suỵt!".',
    commonMistakeVi: 'Người Việt hay đọc thành "s" thường làm "she" nghe như "see".',
    words: [
      { word: 'she', ipa: '/ʃiː/', meaning: 'cô ấy' },
      { word: 'ship', ipa: '/ʃɪp/', meaning: 'con tàu' },
      { word: 'fish', ipa: '/fɪʃ/', meaning: 'con cá' },
      { word: 'short', ipa: '/ʃɔːrt/', meaning: 'ngắn' },
    ],
  },
  {
    id: 'c-th-unvoiced',
    symbol: 'θ',
    category: 'consonant',
    exampleWord: 'think',
    exampleIpa: '/θɪŋk/',
    tipVi: 'Đặt đầu lưỡi nhẹ giữa răng trên và dưới, thổi hơi ra (không rung họng).',
    commonMistakeVi: 'Hay đọc thành chữ "th" tiếng Việt hoặc "t" / "s".',
    words: [
      { word: 'think', ipa: '/θɪŋk/', meaning: 'suy nghĩ' },
      { word: 'thank', ipa: '/θæŋk/', meaning: 'cảm ơn' },
      { word: 'three', ipa: '/θriː/', meaning: 'số ba' },
      { word: 'mouth', ipa: '/maʊθ/', meaning: 'cái miệng' },
    ],
  },
  {
    id: 'c-th-voiced',
    symbol: 'ð',
    category: 'consonant',
    exampleWord: 'this',
    exampleIpa: '/ðɪs/',
    tipVi: 'Giữ lưỡi giữa hai răng như /θ/ nhưng thêm RUNG dây thanh quản.',
    commonMistakeVi: 'Hay đọc nhầm thành "đ" hoặc "d" tiếng Việt.',
    words: [
      { word: 'this', ipa: '/ðɪs/', meaning: 'cái này' },
      { word: 'that', ipa: '/ðæt/', meaning: 'cái kia' },
      { word: 'mother', ipa: '/ˈmʌðər/', meaning: 'mẹ' },
      { word: 'weather', ipa: '/ˈwɛðər/', meaning: 'thời tiết' },
    ],
  },
  {
    id: 'c-v',
    symbol: 'v',
    category: 'consonant',
    exampleWord: 'van',
    exampleIpa: '/væn/',
    tipVi: 'Răng trên chạm nhẹ môi dưới như /f/, nhưng RUNG dây thanh.',
    commonMistakeVi: 'Hay đọc nhầm thành "b" hoặc "w".',
    words: [
      { word: 'van', ipa: '/væn/', meaning: 'xe tải nhỏ' },
      { word: 'very', ipa: '/ˈvɛri/', meaning: 'rất' },
      { word: 'visit', ipa: '/ˈvɪzɪt/', meaning: 'thăm' },
      { word: 'five', ipa: '/faɪv/', meaning: 'số năm' },
    ],
  },
  {
    id: 'c-z',
    symbol: 'z',
    category: 'consonant',
    exampleWord: 'zoo',
    exampleIpa: '/zuː/',
    tipVi: 'Khẩu hình giống âm /s/ nhưng thêm RUNG tạo tiếng "z-z-z" như ong bay.',
    commonMistakeVi: 'Thường bị đọc thành /s/ thiếu rung (đặc biệt ở cuối từ).',
    words: [
      { word: 'zoo', ipa: '/zuː/', meaning: 'sở thú' },
      { word: 'music', ipa: '/ˈmjuːzɪk/', meaning: 'âm nhạc' },
      { word: 'easy', ipa: '/ˈiːzi/', meaning: 'dễ dàng' },
      { word: 'size', ipa: '/saɪz/', meaning: 'kích cỡ' },
    ],
  },
  {
    id: 'c-n',
    symbol: 'n',
    category: 'consonant',
    exampleWord: 'nose',
    exampleIpa: '/noʊz/',
    tipVi: 'Đầu lưỡi chạm lợi trên, hơi thoát qua mũi.',
    commonMistakeVi: 'Cần giữ lưỡi chạm lợi rõ ở cuối từ như "sun", "pen".',
    words: [
      { word: 'nose', ipa: '/noʊz/', meaning: 'cái mũi' },
      { word: 'name', ipa: '/neɪm/', meaning: 'tên' },
      { word: 'sun', ipa: '/sʌn/', meaning: 'mặt trời' },
      { word: 'nine', ipa: '/naɪn/', meaning: 'số chín' },
    ],
  },
  {
    id: 'c-ng',
    symbol: 'ŋ',
    category: 'consonant',
    exampleWord: 'sing',
    exampleIpa: '/sɪŋ/',
    tipVi: 'Cuống lưỡi nâng chạm ngạc mềm, đẩy âm ngân qua mũi (không bật chữ g).',
    commonMistakeVi: 'Hay bật thừa âm "g" hoặc nhầm sang âm "n".',
    words: [
      { word: 'sing', ipa: '/sɪŋ/', meaning: 'hát' },
      { word: 'long', ipa: '/lɔːŋ/', meaning: 'dài' },
      { word: 'morning', ipa: '/ˈmɔːrnɪŋ/', meaning: 'buổi sáng' },
      { word: 'english', ipa: '/ˈɪŋɡlɪʃ/', meaning: 'tiếng Anh' },
    ],
  },
];

export const MINIMAL_PAIRS: MinimalPairDrill[] = [
  {
    id: 'mp-ship-sheep',
    title: '/ɪ/ vs /iː/',
    soundIds: ['v-ih', 'v-i'],
    wordA: 'ship',
    ipaA: '/ʃɪp/',
    meaningA: 'con tàu',
    wordB: 'sheep',
    ipaB: '/ʃiːp/',
    meaningB: 'con cừu',
    hintVi: 'Ship đọc ngắn và thả lỏng; Sheep kéo dài và cười nhẹ.',
  },
  {
    id: 'mp-cat-bed',
    title: '/æ/ vs /ɛ/',
    soundIds: ['v-ae', 'v-e'],
    wordA: 'bad',
    ipaA: '/bæd/',
    meaningA: 'tệ',
    wordB: 'bed',
    ipaB: '/bɛd/',
    meaningB: 'cái giường',
    hintVi: 'Bad mở rộng miệng ("a bẹt"); Bed mở vừa và gọn.',
  },
  {
    id: 'mp-she-see',
    title: '/ʃ/ vs /s/',
    soundIds: ['c-sh', 'c-s'],
    wordA: 'she',
    ipaA: '/ʃiː/',
    meaningA: 'cô ấy',
    wordB: 'see',
    ipaB: '/siː/',
    meaningB: 'nhìn thấy',
    hintVi: 'She chu tròn môi đẩy hơi êm; See kéo khóe miệng và xì hơi mảnh.',
  },
  {
    id: 'mp-think-sink',
    title: '/θ/ vs /s/',
    soundIds: ['c-th-unvoiced', 'c-s'],
    wordA: 'think',
    ipaA: '/θɪŋk/',
    meaningA: 'suy nghĩ',
    wordB: 'sink',
    ipaB: '/sɪŋk/',
    meaningB: 'chìm / bồn rửa',
    hintVi: 'Think đưa đầu lưỡi nhẹ giữa hai răng; Sink giữ lưỡi sau răng.',
  },
  {
    id: 'mp-full-fool',
    title: '/ʊ/ vs /uː/',
    soundIds: ['v-uh', 'v-u'],
    wordA: 'full',
    ipaA: '/fʊl/',
    meaningA: 'đầy',
    wordB: 'fool',
    ipaB: '/fuːl/',
    meaningB: 'kẻ ngốc',
    hintVi: 'Full đọc nhanh, môi lỏng; Fool chu tròn môi kéo dài.',
  },
  {
    id: 'mp-light-right',
    title: '/l/ vs /r/',
    soundIds: ['c-l', 'c-r'],
    wordA: 'light',
    ipaA: '/laɪt/',
    meaningA: 'ánh sáng',
    wordB: 'right',
    ipaB: '/raɪt/',
    meaningB: 'bên phải / đúng',
    hintVi: 'Light đầu lưỡi chạm lợi; Right cuộn lưỡi vào trong không chạm.',
  },
  {
    id: 'mp-van-ban',
    title: '/v/ vs /b/',
    soundIds: ['c-v', 'c-b'],
    wordA: 'van',
    ipaA: '/væn/',
    meaningA: 'xe tải nhỏ',
    wordB: 'ban',
    ipaB: '/bæn/',
    meaningB: 'cấm',
    hintVi: 'Van chạm răng trên lên môi dưới và rung; Ban mím hai môi.',
  },
];

const STORAGE_KEY = 'lexitag:v1:pronunciation-progress';

export type PronunciationProgressMap = Record<string, number>;

export const pronunciationProgressAdapter = {
  getAll(): PronunciationProgressMap {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as PronunciationProgressMap) : {};
    } catch {
      return {};
    }
  },

  addProgress(soundId: string, delta: number): PronunciationProgressMap {
    const map = this.getAll();
    const current = map[soundId] ?? 0;
    const next = Math.min(100, Math.max(0, current + delta));
    map[soundId] = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
    return map;
  },
};
