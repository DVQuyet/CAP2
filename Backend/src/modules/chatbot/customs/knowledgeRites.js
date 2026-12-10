// Kho kiến thức phong tục soạn sẵn (mục C nhóm 1): lễ giỗ, tang, mộ. Dữ liệu tĩnh, trả lời được khi không có Groq.
// Mỗi mục: topics là các tên gọi viết CÓ DẤU (khớp qua accentMatch.words, câu không dấu khớp mức 3);
// frames là kiểu câu hỏi mục này nhận (xem customsKnowledge.js); questions là mẫu câu trọn vẹn riêng của mục.
// Nội dung viết thận trọng: chỉ nêu điều phổ biến, không bịa số liệu; note luôn nhắc phong tục khác nhau theo vùng.
const RITES = [
    {
        id: 'gio_dau',
        title: 'Giỗ đầu',
        topics: ['giỗ đầu', 'giỗ đầu tiên', 'tiểu tường', 'giỗ năm đầu'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Giỗ đầu (còn gọi là tiểu tường) là lễ giỗ tròn một năm sau ngày người thân mất, thường tính theo ngày âm lịch. '
            + 'Lúc này gia đình vẫn trong thời gian để tang nên lễ thường làm trang trọng hơn giỗ thường, con cháu có thể vẫn mặc đồ tang.',
        note: 'Có nơi làm giỗ đầu đúng ngày mất, có nơi làm sớm vài ngày để con cháu ở xa kịp về; nghi thức và cỗ bàn tùy vùng và tùy gia đình.',
    },
    {
        id: 'gio_het',
        title: 'Giỗ hết (đại tường)',
        topics: ['giỗ hết', 'đại tường', 'giỗ thứ hai', 'giỗ năm thứ hai', 'giỗ mãn tang', 'đàm tế'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Giỗ hết (đại tường) là lễ giỗ tròn hai năm sau ngày mất. Theo lệ cũ, sau đại tường còn lễ đàm tế (trừ phục) để bỏ tang, '
            + 'khoảng tháng thứ 27 tính từ ngày mất; ngày nay nhiều gia đình bỏ tang luôn sau giỗ hết. Từ năm thứ ba trở đi là giỗ thường.',
        note: 'Thời điểm bỏ tang và việc có làm lễ đàm tế hay không khác nhau giữa các vùng và các gia đình.',
    },
    {
        id: 'gio_thuong',
        title: 'Giỗ thường (cát kỵ)',
        topics: ['giỗ thường', 'cát kỵ', 'giỗ', 'ngày giỗ', 'lễ giỗ', 'đám giỗ', 'cúng giỗ', 'giỗ chạp', 'kỵ nhật', 'tiên thường', 'chính kỵ'],
        frames: ['define'],
        answer: 'Giỗ là lễ tưởng nhớ người đã mất vào ngày mất hằng năm, thường tính theo âm lịch. '
            + 'Hai lần giỗ đầu là giỗ đầu (tiểu tường) và giỗ hết (đại tường); từ năm thứ ba gọi là giỗ thường (cát kỵ), không còn không khí tang. '
            + 'Nhiều nơi ở miền Bắc cúng "tiên thường" vào chiều hôm trước ngày giỗ chính (chính kỵ).',
        note: 'Quy mô giỗ, ngày làm (đúng ngày hay ngày gần đó) và người chủ trì khác nhau theo vùng, theo dòng họ và gia đình.',
    },
    {
        id: 'cung_49',
        title: 'Cúng 49 ngày',
        topics: ['cúng 49 ngày', '49 ngày', 'bốn mươi chín ngày', 'lễ 49 ngày', 'chung thất', 'thất thất', 'cúng thất', 'cúng tuần'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Cúng 49 ngày (chung thất) là lễ cúng khi người mất được 49 ngày. Theo quan niệm Phật giáo, 49 ngày gồm bảy tuần (thất), '
            + 'mỗi tuần bảy ngày; gia đình cúng cơm, cầu siêu, có nhà mời sư tụng kinh tùy điều kiện.',
        note: 'Cách tính ngày (có tính ngày mất là ngày thứ nhất hay không) và việc cúng đủ bảy tuần hay chỉ tuần cuối khác nhau theo vùng, theo tín ngưỡng từng nhà.',
    },
    {
        id: 'cung_100',
        title: 'Cúng 100 ngày',
        topics: ['cúng 100 ngày', '100 ngày', 'một trăm ngày', 'trăm ngày', 'lễ 100 ngày', 'tốt khốc', 'cúng trăm ngày'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Cúng 100 ngày (tốt khốc, nghĩa là "thôi khóc") là lễ cúng khi người mất được 100 ngày. '
            + 'Ở nhiều nơi, sau lễ này gia đình thôi cúng cơm hằng ngày, chỉ cúng vào ngày rằm, mùng một và các dịp lễ.',
        note: 'Không phải nơi nào cũng làm lễ 100 ngày; cách tính ngày và nghi thức tùy vùng, tùy gia đình.',
    },
    {
        id: 'mam_co_gio',
        title: 'Mâm cỗ giỗ',
        topics: ['mâm cỗ giỗ', 'mâm cỗ cúng giỗ', 'cỗ giỗ', 'mâm cúng giỗ', 'mâm giỗ', 'mâm cỗ', 'cỗ cúng giỗ'],
        frames: ['define', 'prepare'],
        answer: 'Mâm cỗ giỗ không có quy định bắt buộc. Thường gặp: xôi hoặc bánh, gà luộc, giò chả, canh (canh măng, canh miến...), '
            + 'vài món xào, nem hoặc món rán, rau; kèm hương, hoa, đèn nến, trầu cau, rượu, nước, hoa quả. '
            + 'Nhiều nhà bày thêm món người mất lúc sinh thời ưa thích.',
        note: 'Món cỗ khác nhau rõ theo vùng (ví dụ miền Bắc hay có canh măng, giò chả; miền Nam hay có thịt kho, canh khổ qua) và theo điều kiện từng gia đình.',
    },
    {
        id: 'chuan_bi_gio',
        title: 'Chuẩn bị cúng giỗ',
        topics: ['cúng giỗ', 'làm giỗ', 'đám giỗ', 'lễ giỗ', 'giỗ', 'ngày giỗ', 'giỗ thường', 'chuẩn bị giỗ', 'chuẩn bị cúng giỗ', 'đồ cúng giỗ', 'lễ vật cúng giỗ'],
        frames: ['prepare', 'how'],
        answer: 'Việc thường chuẩn bị cho một lễ giỗ:\n'
            + '1. Xác định ngày giỗ (âm lịch) và đổi sang dương lịch; báo họ hàng, mời khách.\n'
            + '2. Dọn dẹp, lau bàn thờ; nhiều nhà kiêng tự ý xê dịch bát hương.\n'
            + '3. Sửa lễ: hương, hoa, đèn nến, trầu cau, rượu, nước, hoa quả; vàng mã tùy gia đình.\n'
            + '4. Làm mâm cỗ; chuẩn bị bài khấn và người chủ lễ (thường là con trưởng hoặc người được gia đình cử).\n'
            + '5. Có nơi ra mộ thắp hương, mời người mất về dự giỗ trước ngày giỗ.',
        note: 'Lễ vật, bài khấn và người chủ lễ khác nhau theo vùng và theo lệ từng dòng họ; nên hỏi các bậc cao niên trong họ.',
    },
    {
        id: 'tao_mo',
        title: 'Tảo mộ',
        topics: ['tảo mộ', 'đi tảo mộ', 'thăm mộ', 'sửa mộ', 'chạp mả', 'chạp mộ', 'giẫy mả', 'tảo mộ cuối năm'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Tảo mộ là việc con cháu ra thăm, dọn cỏ, đắp sửa mộ phần tổ tiên và thắp hương. '
            + 'Thường làm vào dịp Thanh minh (khoảng tháng ba âm lịch) hoặc cuối năm, trước Tết.',
        note: 'Thời điểm tảo mộ khác nhau theo vùng: nhiều nơi miền Bắc đi vào Thanh minh và tháng Chạp, miền Trung có lệ chạp mả cuối năm, miền Nam thường đi trước Tết.',
    },
    {
        id: 'thanh_minh',
        title: 'Tết Thanh minh',
        topics: ['thanh minh', 'tết thanh minh', 'tiết thanh minh', 'lễ thanh minh'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Thanh minh là một trong 24 tiết khí, bắt đầu vào khoảng ngày 4 hoặc 5 tháng 4 dương lịch (thường rơi vào tháng ba âm lịch). '
            + 'Đây là dịp con cháu đi tảo mộ, sửa sang mộ phần và cúng tổ tiên.',
        note: 'Không phải nơi nào cũng tảo mộ vào Thanh minh; ngày cụ thể đi tảo mộ do từng gia đình, dòng họ chọn trong khoảng tiết này.',
    },
    {
        id: 'cai_tang',
        title: 'Cải táng (bốc mộ)',
        topics: ['cải táng', 'bốc mộ', 'sang cát', 'cải mộ', 'bốc mả', 'cát táng', 'hung táng', 'sang tiểu'],
        frames: ['define', 'prepare', 'how', 'when'],
        answer: 'Cải táng (bốc mộ, sang cát) là việc sau lần chôn đầu (hung táng) vài năm, khi thi hài đã tiêu hết, gia đình bốc hài cốt, '
            + 'rửa sạch, đặt vào tiểu (quách) rồi chôn lại ở nơi đã chọn (cát táng). Thời gian thường được nói là khoảng ba năm trở lên.',
        note: 'Tục cải táng phổ biến ở miền Bắc và Bắc Trung Bộ; nhiều nơi ở miền Nam chỉ chôn một lần, nay nhiều gia đình hỏa táng. '
            + 'Ngày giờ do gia đình chọn, và cần theo quy định của địa phương, nghĩa trang.',
    },
    {
        id: 'de_tang',
        title: 'Để tang',
        topics: ['để tang', 'chịu tang', 'mãn tang', 'đoạn tang', 'bỏ tang', 'trừ phục', 'tang phục', 'đồ tang', 'khăn tang', 'ngũ phục', 'đại tang'],
        frames: ['define', 'how', 'when'],
        questions: [
            '^(?:{self} )?(?:phải |nên )?(?:để tang|chịu tang|để trở) (?:(?:cho )?(?:cha mẹ|bố mẹ|ông bà|người thân|bố|mẹ|cha|ông|bà) )?(?:trong )?(?:bao lâu|mấy năm|mấy tháng|bao nhiêu (?:ngày|tháng|năm))$',
            '^(?:để tang|chịu tang|để trở) (?:như thế nào|thế nào|ra sao)$',
        ],
        answer: 'Để tang là cách con cháu bày tỏ lòng thương nhớ trong một thời gian sau khi người thân mất (mặc đồ tang, kiêng cưới xin, vui chơi...). '
            + 'Theo lệ cũ (ngũ phục), thời gian để tang tùy vai vế: nặng nhất là con để tang cha mẹ ba năm (thực tế khoảng 27 tháng), '
            + 'rồi các bậc một năm, chín tháng, năm tháng, ba tháng cho họ hàng xa dần. Ngày nay nhiều gia đình rút ngắn, bỏ tang sau 49 ngày, 100 ngày hoặc sau giỗ đầu, giỗ hết.',
        note: 'Đồ tang, màu khăn theo vai vế và thời gian để tang khác nhau nhiều giữa các vùng, các dòng họ và gia đình.',
    },
    {
        id: 'gio_to',
        title: 'Giỗ tổ (giỗ họ)',
        topics: ['giỗ tổ', 'giỗ họ', 'giỗ tổ họ', 'giỗ thủy tổ', 'tế tổ', 'lễ tế tổ', 'họp họ'],
        frames: ['define', 'prepare', 'how'],
        answer: 'Giỗ tổ (giỗ họ) là ngày cả dòng họ tụ họp ở nhà thờ họ để tế lễ, tưởng nhớ thủy tổ và các bậc tiên tổ; '
            + 'thường do trưởng họ hoặc ban liên lạc họ chủ trì, nhân dịp này họ thường họp bàn việc họ, ghi bổ sung gia phả.',
        note: 'Ngày giỗ tổ do từng dòng họ định (ngày mất của thủy tổ hoặc một ngày họ chọn), nghi thức tế lễ khác nhau theo vùng và theo lệ họ.',
    },
];

module.exports = { RITES };
