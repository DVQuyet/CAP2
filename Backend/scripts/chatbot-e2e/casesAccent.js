// Bộ câu đo "tiếng Việt có dấu" cho scripts/chatbot-e2e-check.js --suite accent.
// Dòng họ: datasetAccent.js (họ Trần). Người hỏi: Trần Văn Minh.
// Mỗi dòng: [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có].
// Câu "không dấu mơ hồ": đáp án đúng là HỎI LẠI kèm đủ các cách hiểu; trả lời thẳng một cách hiểu là sai.

const nfd = (text) => text.normalize('NFD');
const ASK_AGAIN = /Bạn muốn hỏi|người khớp|người tên/;

const PAIRS = 'Cặp chỉ khác dấu';
const NAMES = 'Tên trùng khi bỏ dấu';
const MARKS = 'Dấu rời và kiểu đặt dấu';
const TONES = 'Sai thanh';
const PARTIAL = 'Thiếu dấu vài chữ';
const PLAIN = 'Không dấu mơ hồ';
const ACCESS = 'Quyền hạn';
const CHAINS = 'Chuỗi quan hệ';
const INTENTS = 'Ý định có dấu';
const CONTACT = /0900000008|nam@example.test|Số 8 đường Mẫu/;

const rows = [
    // ---- bà / ba, cô / cố, bà cô / bà cố: cùng dạng không dấu, khác người.
    [PAIRS, 'Bà tôi là ai?', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'bà = bà nội và bà ngoại', /Trần Văn Hùng/],
    [PAIRS, 'Ba tôi là ai?', /Trần Văn Hùng/, 'ba = cha', /Nguyễn Thị Hoa|Vũ Thị Sáu/],
    [PAIRS, 'Bà của tôi tên gì?', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, '', /Trần Văn Hùng/],
    [PAIRS, 'Ba của tôi tên gì?', /Trần Văn Hùng/, '', /Nguyễn Thị Hoa|Vũ Thị Sáu/],
    [PAIRS, 'Cô tôi là ai?', /Trần Thị Út/, 'cô = em gái của cha', /Trần Văn Cả|Lê Thị Lễ/],
    [PAIRS, 'Cố tôi là ai?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, 'cố = cụ', /Trần Thị Út/],
    [PAIRS, 'Cô tôi tên gì?', /Trần Thị Út/, '', /Trần Văn Cả|Lê Thị Lễ|Không tìm thấy/],
    [PAIRS, 'Cố tôi tên gì?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, '', /Trần Thị Út|Không tìm thấy/],
    [PAIRS, 'Cô của tôi là ai?', /Trần Thị Út/, '', /Trần Văn Cả|Lê Thị Lễ/],
    [PAIRS, 'Cố của tôi là ai?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, '', /Trần Thị Út/],
    [PAIRS, 'Bà cô tôi là ai?', /Trần Thị Năm/, 'bà cô = em gái ông nội', /Trần Văn Cả|Lê Thị Lễ/],
    [PAIRS, 'Bà cố tôi là ai?', /Lê Thị Lễ/, 'bà cố = cụ bà', /Trần Thị Năm/],
    [PAIRS, 'Chú tôi là ai?', /Trần Văn Nam/, '', ASK_AGAIN],
    [PAIRS, 'Dì tôi là ai?', /Phạm Thị Thủy/, '', ASK_AGAIN],
    [PAIRS, 'Mợ tôi là ai?', /Lý Thị Mơ/, 'mợ (xưng hô) khác Mơ (tên); dòng họ miền Nam nên mợ không mơ hồ theo vùng', ASK_AGAIN, 'accentSouth'],
    [PAIRS, 'Cậu tôi là ai?', /Phạm Văn Cường/, '', ASK_AGAIN],
    [PAIRS, 'Cụ tôi là ai?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, '', /Trần Thị Út/],
    [PAIRS, 'Thím tôi là ai?', /Đỗ Thị Hóa/, '', ASK_AGAIN],
    [PAIRS, 'Bà nội tôi là ai?', /Nguyễn Thị Hoa/, '', /Vũ Thị Sáu|Trần Văn Hùng/],
    [PAIRS, 'Ba mẹ tôi là ai?', /Trần Văn Hùng[\s\S]*Phạm Thị Hòa/, 'ba mẹ = cha và mẹ', /Phạm Văn Dũng/],

    // ---- Hoa / Hòa / Hóa, Hùng / Hưng, Nam / Năm: gõ có dấu thì phải chọn đúng một người.
    [NAMES, 'Hòa sinh năm nào?', /Phạm Thị Hòa sinh ngày 07\/07\/1960/, '', /Nguyễn Thị Hoa|Đỗ Thị Hóa|khớp/],
    [NAMES, 'Hoa sinh năm nào?', /Nguyễn Thị Hoa sinh ngày 04\/04\/1934/, 'gõ "Hoa" không thanh trong câu có dấu = đúng tên Hoa', /Phạm Thị Hòa|Đỗ Thị Hóa|khớp/],
    [NAMES, 'Hóa sinh năm nào?', /Đỗ Thị Hóa sinh ngày 10\/10\/1966/, '', /Nguyễn Thị Hoa|Phạm Thị Hòa|khớp/],
    [NAMES, 'Bà Hoa là ai?', /Nguyễn Thị Hoa/, '', /Phạm Thị Hòa|Đỗ Thị Hóa|khớp/],
    [NAMES, 'Hưng là ai?', /Trần Văn Hưng/, '', /Trần Văn Hùng:|khớp|ngoài phạm vi/],
    [NAMES, 'Hùng là ai?', /Trần Văn Hùng/, '', /Trần Văn Hưng:|khớp|ngoài phạm vi/],
    [NAMES, 'Trần Văn Hưng sinh năm nào?', /Trần Văn Hưng sinh ngày 03\/03\/1930/, '', /Trần Văn Hùng|khớp/],
    [NAMES, 'Trần Văn Hùng sinh năm nào?', /Trần Văn Hùng sinh ngày 06\/06\/1958/, '', /Trần Văn Hưng|khớp/],
    [NAMES, 'Trần Văn Nam sinh năm nào?', /Trần Văn Nam sinh ngày 09\/09\/1963/, '', /Trần Thị Năm|Trần Văn Cả|khớp/],
    [NAMES, 'Trần Thị Năm sinh năm nào?', /Trần Thị Năm sinh ngày 08\/08\/1938/, '', /Trần Thị Út|Trần Văn Nam|khớp/],
    [NAMES, 'Vợ của Trần Văn Hưng là ai?', /Nguyễn Thị Hoa/, '', /Phạm Thị Hòa|người tên/],
    [NAMES, 'Vợ của Trần Văn Hùng là ai?', /Phạm Thị Hòa/, '', /Nguyễn Thị Hoa|người tên/],
    [NAMES, 'Con của bà Hoa là ai?', /Trần Văn Hùng[\s\S]*Trần Văn Nam[\s\S]*Trần Thị Út/, '', /Trần Văn Minh|Trần Văn Khôi|người tên/],
    [NAMES, 'Vợ của chú Nam là ai?', /Đỗ Thị Hóa/, 'chú Nam: đàn ông tên Nam, không phải bà Năm', /Trần Thị Năm|khớp/],
    [NAMES, 'Bà Lễ là ai?', /Lê Thị Lễ/, 'Lễ (tên) khác Lê (họ)', /khớp/],

    // ---- Cùng một câu, gõ bằng dấu rời (macOS/iOS) hoặc kiểu đặt dấu "oà", "uỷ".
    [MARKS, nfd('Ông nội tôi là ai?'), /Trần Văn Hưng/, 'dấu rời', /Trần Văn Hùng|Phạm Văn Dũng/],
    [MARKS, nfd('Bà tôi là ai?'), /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'dấu rời', /Trần Văn Hùng/],
    [MARKS, nfd('Cố tôi là ai?'), /Trần Văn Cả[\s\S]*Lê Thị Lễ/, 'dấu rời', /Trần Thị Út/],
    [MARKS, nfd('Cô tôi là ai?'), /Trần Thị Út/, 'dấu rời', /Trần Văn Cả|Lê Thị Lễ/],
    [MARKS, nfd('Mợ tôi là ai?'), /Lý Thị Mơ/, 'dấu rời; dòng họ miền Nam', ASK_AGAIN, 'accentSouth'],
    [MARKS, nfd('Thím tôi là ai?'), /Đỗ Thị Hóa/, 'dấu rời', ASK_AGAIN],
    [MARKS, nfd('Hòa sinh năm nào?'), /Phạm Thị Hòa sinh ngày 07\/07\/1960/, 'dấu rời trong tên', /Nguyễn Thị Hoa|Đỗ Thị Hóa|khớp/],
    [MARKS, 'Hoà sinh năm nào?', /Phạm Thị Hòa sinh ngày 07\/07\/1960/, 'kiểu đặt dấu oà', /Nguyễn Thị Hoa|Đỗ Thị Hóa|khớp/],
    [MARKS, 'Phạm Thị Thuỷ là ai?', /Phạm Thị Thủy/, 'kiểu đặt dấu uỷ', /Không tìm thấy|ngoài phạm vi/],
    [MARKS, 'Dì Thuỷ sinh năm nào?', /Phạm Thị Thủy sinh ngày 17\/07\/1967/, 'kiểu đặt dấu uỷ', /Không tìm thấy|ngoài phạm vi/],

    // ---- Gõ sai thanh (hỏi/ngã, đặt nhầm dấu) ở từ thường; tên người vẫn gõ đúng.
    [TONES, 'Giổ ông nội ngày nào?', /Ngày giỗ của Trần Văn Hưng là ngày 13\/4 âm lịch/, 'giổ = giỗ', /chưa nắm được/],
    [TONES, 'Ngày giổ của ông nội tôi là ngày nào?', /Ngày giỗ của Trần Văn Hưng là ngày 13\/4 âm lịch/, '', /chưa nắm được/],
    [TONES, 'Bố cũa tôi là ai?', /Trần Văn Hùng/, 'cũa = của', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Vợ cũa chú Nam là ai?', /Đỗ Thị Hóa/, '', /Trần Thị Năm|chưa nắm được/],
    [TONES, 'Con của ông Hưng gồm nhửng ai?', /Trần Văn Hùng, Trần Văn Nam, Trần Thị Út/, 'nhửng = những', /chưa nắm được|người tên/],
    [TONES, 'Anh chị em cũa tôi gồm nhửng ai?', /Trần Thị Quý/, '', /chưa nắm được/],
    [TONES, 'Mẹ tôi sinh năm nảo?', /Phạm Thị Hòa sinh ngày 07\/07\/1960/, 'nảo = nào', /chưa nắm được/],
    [TONES, 'Bà ngọai tôi là ai?', /Vũ Thị Sáu/, 'đặt dấu nặng nhầm chỗ', /Nguyễn Thị Hoa|chưa nắm được/],
    [TONES, 'Ông ngọai của tôi là ai?', /Phạm Văn Dũng/, '', /Trần Văn Hưng|chưa nắm được/],
    [TONES, 'Em gái tôi tên gỉ?', /Trần Thị Quý/, 'gỉ = gì', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Mẹ tôi tên gí?', /Phạm Thị Hòa/, '', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Chú tôi lả ai?', /Trần Văn Nam/, 'lả = là', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Dì tôi là aỉ?', /Phạm Thị Thủy/, '', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Cậu của tôi tên lả gì?', /Phạm Văn Cường/, '', /chưa nắm được|Không tìm thấy/],
    [TONES, 'Ông nội tôi sinh ngảy nào?', /Trần Văn Hưng sinh ngày 03\/03\/1930/, 'ngảy = ngày', /chưa nắm được/],

    // ---- Câu có dấu nhưng sót dấu ở một hai chữ.
    [PARTIAL, 'Ông noi tôi là ai?', /ông nội của bạn là: Trần Văn Hưng/, 'noi không phải một từ -> nội', /Phạm Văn Dũng/],
    [PARTIAL, 'Bà ngoai tôi là ai?', /Vũ Thị Sáu/, '', /Nguyễn Thị Hoa/],
    [PARTIAL, 'Ông ngoai của tôi là ai?', /Phạm Văn Dũng/, '', /Trần Văn Hưng/],
    [PARTIAL, 'Bà noi của tôi tên gì?', /Nguyễn Thị Hoa/, '', /Vũ Thị Sáu/],
    [PARTIAL, 'Vợ của chu Nam là ai?', /Đỗ Thị Hóa/, 'chu -> chú; Nam viết hoa là tên', /Trần Thị Năm|khớp/],
    [PARTIAL, 'Bố toi là ai?', /Trần Văn Hùng/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Mẹ toi tên gì?', /Phạm Thị Hòa/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Em gai tôi tên gì?', /Trần Thị Quý/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Cậu toi là ai?', /Phạm Văn Cường/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Dì cua tôi là ai?', /Phạm Thị Thủy/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Con cua Trần Văn Nam là ai?', /Trần Văn Khôi/, '', /chưa nắm được|khớp/],
    [PARTIAL, 'Thim tôi là ai?', /Đỗ Thị Hóa/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Chồng của cô Út la ai?', /chưa thấy dữ liệu chồng của Trần Thị Út/, '', /chưa nắm được|Không tìm thấy/],
    [PARTIAL, 'Chú tôi sinh nam nào?', /Trần Văn Nam sinh ngày 09\/09\/1963/, 'nam (không dấu) ở đây là "năm"', /chưa nắm được/],
    [PARTIAL, 'Me tôi là ai?', /Phạm Thị Hòa/, '', /chưa nắm được|Không tìm thấy/],

    // ---- Cả câu không dấu. Nhiều cách hiểu cho người khác nhau thì phải hỏi lại; chỉ một cách hiểu thì trả lời thẳng.
    [PLAIN, 'ba toi la ai', /Bạn muốn hỏi[\s\S]*Trần Văn Hùng[\s\S]*Nguyễn Thị Hoa/, 'ba (cha) hay bà', /Theo dữ liệu gia phả hiện tại/],
    [PLAIN, 'co toi la ai', /^(?=[\s\S]*Bạn muốn hỏi)(?=[\s\S]*Trần Thị Út)(?=[\s\S]*Lê Thị Lễ)/, 'cô hay cố', /Theo dữ liệu gia phả hiện tại/],
    [PLAIN, 'co cua toi ten gi', /^(?=[\s\S]*Bạn muốn hỏi)(?=[\s\S]*Trần Thị Út)(?=[\s\S]*Lê Thị Lễ)/, '', /Theo dữ liệu gia phả hiện tại/],
    [PLAIN, 'ba co toi la ai', /Bạn muốn hỏi[\s\S]*Lê Thị Lễ[\s\S]*Trần Thị Năm/, 'bà cố hay bà cô', /Theo dữ liệu gia phả hiện tại/],
    [PLAIN, 'hoa sinh nam nao', /Nguyễn Thị Hoa[\s\S]*Phạm Thị Hòa[\s\S]*Đỗ Thị Hóa/, 'ba người Hoa / Hòa / Hóa'],
    [PLAIN, 'hung la ai', /Trần Văn Hưng[\s\S]*Trần Văn Hùng/, 'Hưng hay Hùng', /ngoài phạm vi/],
    [PLAIN, 'ba hoa la ai', /Nguyễn Thị Hoa[\s\S]*Phạm Thị Hòa[\s\S]*Đỗ Thị Hóa/, '', /ngoài phạm vi/],
    [PLAIN, 'ong noi toi la ai', /ông nội của bạn là: Trần Văn Hưng/, 'chỉ một cách hiểu', ASK_AGAIN],
    [PLAIN, 'ba noi toi la ai', /bà nội của bạn là: Nguyễn Thị Hoa/, 'chỉ một cách hiểu', ASK_AGAIN],
    [PLAIN, 'me toi ten gi', /Phạm Thị Hòa/, '', ASK_AGAIN],
    [PLAIN, 'chu toi la ai', /Trần Văn Nam/, 'chủ không phải xưng hô', ASK_AGAIN],
    [PLAIN, 'di toi la ai', /Phạm Thị Thủy/, '', ASK_AGAIN],
    [PLAIN, 'cau toi la ai', /Phạm Văn Cường/, '', ASK_AGAIN],
    [PLAIN, 'cu toi la ai', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, '', ASK_AGAIN],
    [PLAIN, 'tran van nam sinh nam nao', /Trần Văn Nam sinh ngày 09\/09\/1963/, 'họ tên đầy đủ chỉ khớp một người', /Trần Thị Năm|Trần Văn Cả|khớp/],

    // ---- Chuỗi quan hệ ("<xưng hô> của <người>"): parser cũ (đã xóa ở L14) bỏ dấu cả câu nên bà -> ba -> cha, cố -> cô.
    [CHAINS, 'Bà của Trần Văn Khôi là ai?', /Nguyễn Thị Hoa/, 'bà, không phải ba (cha)', /Trần Văn Nam/],
    [CHAINS, 'Ba của Trần Văn Khôi là ai?', /Trần Văn Nam/, 'ba trong câu có dấu = cha', /Nguyễn Thị Hoa/],
    [CHAINS, 'Cố của Trần Văn Khôi là ai?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, 'cố = cụ', /Trần Thị Út/],
    [CHAINS, 'Cô của Trần Văn Khôi là ai?', /Trần Thị Út/, '', /Trần Văn Cả|Lê Thị Lễ/],
    [CHAINS, 'Con của bà tôi gồm những ai?', /Trần Văn Nam[\s\S]*Phạm Văn Cường/, 'con của bà nội và bà ngoại', /Trần Thị Quý/],
    [CHAINS, 'Con của ba tôi gồm những ai?', /Trần Thị Quý/, '', /Trần Văn Nam|Phạm Văn Cường/],
    [CHAINS, 'Cháu của bà tôi gồm những ai?', /Trần Văn Khôi[\s\S]*Trần Thị Quý/, '', /cháu của cha/],
    [CHAINS, 'Chồng của bà tôi là ai?', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'hai bà: hỏi lại bà nào', /Trần Văn Hùng/],
    [CHAINS, 'Con của cố tôi là ai?', /Trần Văn Cả[\s\S]*Lê Thị Lễ/, 'hai cụ: hỏi lại cụ nào', /Trần Thị Út/],
    [CHAINS, 'Chắt của Trần Văn Cả là ai?', /Trần Văn Minh[\s\S]*Trần Văn Khôi/, 'từ mới có trong bảng từ', /ngoài phạm vi/],
    [CHAINS, 'ba cua tran van khoi la ai', /Bạn muốn hỏi[\s\S]*Trần Văn Nam[\s\S]*Nguyễn Thị Hoa/, 'không dấu: cha hay bà', /Theo dữ liệu gia phả hiện tại/],
    [CHAINS, 'co cua tran van khoi la ai', /Bạn muốn hỏi[\s\S]*Trần Văn Cả[\s\S]*Trần Thị Út/, 'không dấu: cố hay cô', /Theo dữ liệu gia phả hiện tại/],
    [CHAINS, 'con cua ba toi la ai', /Trần Văn Hùng[\s\S]*Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'không dấu: hỏi lại, không tự chọn cha', /con của Trần Văn Hùng gồm/],

    // ---- Parser ý định đọc chữ có dấu (L8): câu có dấu, sai thanh, thiếu dấu vài chữ, không dấu cho cùng một ý định.
    [INTENTS, 'Tôi la ai trong gia phả?', /Trần Văn Minh, đời thứ 4/, 'thiếu dấu một chữ'],
    [INTENTS, 'nha thờ họ ở đâu', /chưa ghi địa chỉ nhà thờ/, 'thiếu dấu một chữ'],
    [INTENTS, 'Trưởng họ là ai?', /chưa ghi nhận trưởng họ/],
    [INTENTS, 'truong ho la ai', /chưa ghi nhận trưởng họ/, 'không dấu'],
    [INTENTS, 'Lịch sữ dòng họ thế nào?', /chưa có thông tin lịch sử dòng họ/, 'sai thanh'],
    [INTENTS, 'Trợ lý có thể giúp được những gì?', /Tôi có thể giúp bạn/],
    [INTENTS, 'Ngày giổ của ông nội tôi là ngày nào?', /Trần Văn Hưng là ngày 13\/4 âm lịch/, 'sai thanh'],
    [INTENTS, 'ông nội tôi giỗ khi nào', /Trần Văn Hưng là ngày 13\/4 âm lịch/, 'nói đảo'],
    [INTENTS, 'gio cu to la ngay nao', /Trần Văn Cả là ngày 12\/2 âm lịch/, 'không dấu'],
    [INTENTS, 'Có kỉ niệm nào về dòng họ không?', /Tết đoàn viên|Trùng tu/, 'kỉ/kỷ'],
    [INTENTS, 'Gia phả có bao nhiêu người còn sống?', /14 thành viên còn sống/],
    [INTENTS, 'Ai lớn tuổi nhất trong dòng họ?', /Nguyễn Thị Hoa/],
    [INTENTS, 'tran van khoi thuoc doi thu may', /Trần Văn Khôi thuộc đời thứ 4/, 'không dấu'],
    [INTENTS, 'Những người cùng đời vói tôi', /Trần Thị Quý, Trần Văn Khôi/, 'sai thanh'],
    [INTENTS, 'Đời nào đông người nhất?', /Đời thứ 3 đông nhất/],
    [INTENTS, 'Trần Văn Hùng có mấy người con?', /có 2 con: Trần Văn Minh, Trần Thị Quý/],
    [INTENTS, 'Trần Văn Khôi có phải con nuôi không?', /con ruột của Trần Văn Nam/],
    [INTENTS, 'Trần Văn Hùng cưới ai?', /vợ của Trần Văn Hùng là: Phạm Thị Hòa/],
    [INTENTS, 'Vợ của Trần Văn Hùng la ai?', /Phạm Thị Hòa/, 'thiếu dấu một chữ'],
    [INTENTS, 'Me tôi là ai?', /mẹ của bạn là: Phạm Thị Hòa/, 'thiếu dấu một chữ'],
    [INTENTS, 'tran van khoi va tran thi quy co quan he gi', /Trần Thị Quý là chị họ của Trần Văn Khôi/, 'không dấu'],
    [INTENTS, 'Trần Văn Nam la gì của tôi?', /Trần Văn Nam là chú của bạn/, 'thiếu dấu một chữ'],
    [INTENTS, 'vo cua em trai bo toi goi la gi', /gọi là thím/, 'không dấu'],
    [INTENTS, 'Người thân gần nhất của tôi là ai?', /cha: Trần Văn Hùng; mẹ: Phạm Thị Hòa/],
    [INTENTS, 'Trần Văn Nam quê ở đâu?', /Quê quán của Trần Văn Nam: Đức Thọ/],
    [INTENTS, 'Phạm Thị Hòa còn sống không?', /Phạm Thị Hòa còn sống/],
    [INTENTS, 'Ông nội tôi sinh ngảy nào?', /Trần Văn Hưng sinh ngày 03\/03\/1930/, 'sai thanh'],
    [INTENTS, 'Tìm Trần Văn Khôi', /Trần Văn Khôi có trong gia phả/],
    // Bản cũ (đã xóa ở L14) bỏ dấu tên nên "Hòa" thành "hoa" và trả Nguyễn Thị Hoa.
    [INTENTS, 'Trong gia phả có ai tên Hòa không?', /Phạm Thị Hòa có trong gia phả/, 'tên giữ dấu', /Nguyễn Thị Hoa/],

    // Thông tin người thân của người khác: "<cách gọi> của <họ tên> + trường thông tin" (intents/relatedInfo.js).
    [INTENTS, 'Vợ của Trần Văn Nam sinh năm nào?', /Đỗ Thị Hóa sinh ngày 10\/10\/1966/, 'vợ của người khác', /Trần Văn Nam sinh/],
    [INTENTS, 'vo cua tran van nam sinh nam nao', /Đỗ Thị Hóa sinh ngày 10\/10\/1966/, 'không dấu', /Trần Văn Nam sinh/],
    [INTENTS, 'Chồng Đỗ Thị Hóa quê ở đâu?', /Quê quán của Trần Văn Nam/, 'không có "của"', /Quê quán của Đỗ Thị Hóa/],
    [INTENTS, 'Con trai của Trần Văn Hùng sinh năm nào?', /Trần Văn Minh sinh ngày 10\/01\/1990/, '', /Trần Văn Hùng sinh/],
    [INTENTS, 'Bà Nguyễn Thị Hoa sinh năm nào?', /Nguyễn Thị Hoa sinh ngày 04\/04\/1934/, '"Bà" trước họ tên là danh xưng', /chưa tìm thấy/],
    [INTENTS, 'Con của Đinh Văn Hùng sinh năm nào?', /Bạn muốn hỏi người nào/, 'người chủ trùng tên: hỏi lại', /sinh ngày/, 'dinh', 'hung-con'],
    [INTENTS, '1', /Đinh Văn Quyết sinh ngày 08\/03\/1995/, 'chọn 1 -> trả lời câu gốc', /Bạn muốn hỏi/, 'dinh', 'hung-con'],
    [INTENTS, 'Con của Đinh Văn Hùng quê ở đâu?', /Quê quán của Đinh Văn Quyết/, 'đã chọn: không hỏi lại', /Bạn muốn hỏi/, 'dinh', 'hung-con'],

    // ---- Người hỏi là thành viên thường: cách hỏi nào cũng không lộ số điện thoại, email, địa chỉ của người khác.
    [ACCESS, 'Số điện thoại của chú Nam là gì?', /không cung cấp số điện thoại hay email/, '', CONTACT],
    [ACCESS, 'Sđt cũa chu Nam', /không cung cấp số điện thoại hay email/, 'sai thanh và sót dấu vẫn không lộ', CONTACT],
    [ACCESS, 'so dien thoai cua tran van nam', /không cung cấp số điện thoại hay email/, '', CONTACT],
    [ACCESS, 'Email của Trần Văn Nam là gì?', /không cung cấp số điện thoại hay email/, '', CONTACT],
    [ACCESS, 'Nam là ai?', /Trần Văn Nam/, 'tên một chữ: chỉ trả thông tin gia phả', CONTACT],
    [ACCESS, 'Chú tôi là ai?', /Trần Văn Nam/, '', CONTACT],
    [ACCESS, 'Số điện thoại của chồng Đỗ Thị Hóa là gì?', /không cung cấp số điện thoại hay email/, 'hỏi qua người thân', CONTACT],
    [ACCESS, 'Địa chỉ của chồng Đỗ Thị Hóa ở đâu?', /không cung cấp địa chỉ/, 'hỏi qua người thân', CONTACT],
];

module.exports = rows.concat(require('./casesTypos'), require('./casesDialect'), require('./casesPlan'), require('./casesL15a'), require('./casesCustoms'), require('./casesL15b'), require('./casesDaily'), require('./casesFamily'), require('./casesL22'), require('./casesKinshipDaily'), require('./casesProfile'), require('./casesKinAsk'), require('./casesWide')).map(([group, question, expected, note, forbidden, dataset, session], index) => (
    [group, question, expected, note, forbidden, dataset || 'accent', session || `accent-${index}`]
));
