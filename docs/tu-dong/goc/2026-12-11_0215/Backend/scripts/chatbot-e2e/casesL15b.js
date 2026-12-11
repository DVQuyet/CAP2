// Nhóm "Câu quan hệ mới" (L15) cho bộ đo có dấu. Định dạng như casesDialect.js:
// [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, dòng họ, phiên].
// Dòng họ inLaws (datasetInLaws.js, người hỏi Trần Văn Minh): anh rể Ngô Văn Bảo, chị dâu Lê Thị Ngọc, em rể Hồ Văn Tín;
// em dâu của bố Đỗ Thị Hóa, em rể của bố Đặng Văn Toàn; em rể của mẹ Mai Văn Lực.
// Dòng họ dinh (người hỏi Đinh Văn Quyết): chắt của cụ Đinh Công Thành = Quyết, Linh, Nam; hai người tên Đinh Văn Hùng.
// Dòng họ le (người hỏi Lê Văn Tâm): em dâu của bố Phạm Thị Thơm, Đỗ Thị Mận; chị dâu của bố Trần Thị Bích.
const NEW = 'Câu quan hệ mới';
const NOT_FOUND = /chưa tìm thấy|chưa nắm được/;
// Ngày giỗ: so khớp dạng câu (số ngày và ngày dương đổi theo "hôm nay"; số chính xác kiểm ở tests/chatbot.anniversaryCountdown.test.js).
const countdown = (name, lunar) => new RegExp(`Còn \\d+ ngày nữa đến giỗ ${name}: ngày ${lunar} âm lịch, lần tới rơi vào \\d{2}/\\d{2}/\\d{4} dương lịch|Hôm nay \\(\\d{2}/\\d{2}/\\d{4}\\) là ngày giỗ của ${name}`);
const COUNT_HOA = countdown('Đinh Văn Hòa', '13/10');
const COUNT_THANH = countdown('Đinh Công Thành', '10/3');
const NOT_COUNT = /chưa nắm được|Ngày giỗ trong|Gia phả hiện có/;
const GREAT_GRANDCHILDREN = /chắt của Đinh Công Thành gồm: Đinh Văn Quyết, Đinh Thị Linh, Đinh Văn Nam/;
const NOT_DESCENDANT = /Đinh Văn Hùng|Đinh Văn An|chưa nắm được/;

module.exports = [
    // Dâu rể theo chuỗi (intents/inLawChain.js; câu một từ do parseKinshipLookup).
    [NEW, 'Em dâu của bố tôi là ai?', /em dâu của cha bạn[\s\S]*Đỗ Thị Hóa/, 'vợ của em trai bố', NOT_FOUND, 'inLaws'],
    [NEW, 'em dau cua bo toi la ai', /Đỗ Thị Hóa/, 'không dấu', NOT_FOUND, 'inLaws'],
    [NEW, 'Em dâu của tía tôi tên gì?', /Đỗ Thị Hóa/, 'Nam: tía = cha', NOT_FOUND, 'inLaws'],
    [NEW, 'Em rể của bố tôi là ai?', /Đặng Văn Toàn/, 'chồng của em gái bố', /Mai Văn Lực|chưa tìm thấy/, 'inLaws'],
    [NEW, 'em re cua ma toi la ai', /em rể của mẹ bạn[\s\S]*Mai Văn Lực/, 'không dấu: ma tôi = mẹ (má/mạ)', /chưa nắm được/, 'inLaws'],
    [NEW, 'Em rể của mẹ tôi là ai?', /Mai Văn Lực/, 'chồng của em gái mẹ', NOT_FOUND, 'inLaws'],
    [NEW, 'em re cua me toi ten gi', /Mai Văn Lực/, 'không dấu', NOT_FOUND, 'inLaws'],
    [NEW, 'Em rể của mạ tôi là ai?', /Mai Văn Lực/, 'Trung: mạ = mẹ', NOT_FOUND, 'inLaws'],
    [NEW, 'Anh rể tôi là ai?', /anh rể của bạn là: Ngô Văn Bảo/, 'chồng của chị gái', /Hồ Văn Tín|Lê Thị Ngọc/, 'inLaws'],
    [NEW, 'anh re cua toi la ai', /Ngô Văn Bảo/, 'không dấu', /Hồ Văn Tín/, 'inLaws'],
    [NEW, 'Chị dâu tôi là ai?', /chị dâu của bạn là: Lê Thị Ngọc/, 'vợ của anh trai', /Ngô Văn Bảo/, 'inLaws'],
    [NEW, 'Em rể tôi là ai?', /em rể của bạn là: Hồ Văn Tín/, 'chồng của em gái', /Ngô Văn Bảo/, 'inLaws'],
    [NEW, 'Em dâu của bố tôi là ai?', /Phạm Thị Thơm[\s\S]*Đỗ Thị Mận/, 'họ Lê: hai thím', /Trần Thị Bích|Võ Thị Lài/, 'le'],
    [NEW, 'Chị dâu của bố tôi là ai?', /Trần Thị Bích/, 'họ Lê: vợ của bác', /Phạm Thị Thơm/, 'le'],
    [NEW, 'Anh rể tôi là ai?', /chưa tìm thấy anh rể của bạn/, 'không có dữ liệu: nói rõ, không đoán', /Ngô Văn Bảo|Trần Văn/, 'accent'],

    // Con cháu theo độ sâu của người có tên (intents/namedDescendants.js; cờ bật thì bước "quan hệ của người có tên" trả lời trước).
    [NEW, 'Chắt của cụ Đinh Công Thành gồm những ai?', GREAT_GRANDCHILDREN, '', NOT_DESCENDANT, 'dinh'],
    [NEW, 'chắt của cụ Thành', GREAT_GRANDCHILDREN, 'tên một chữ, có danh xưng', NOT_DESCENDANT, 'dinh'],
    [NEW, 'chat cua cu dinh cong thanh gom nhung ai', GREAT_GRANDCHILDREN, 'không dấu', NOT_DESCENDANT, 'dinh'],
    [NEW, 'Chắt của ông Thành là ai?', GREAT_GRANDCHILDREN, '', NOT_DESCENDANT, 'dinh'],
    [NEW, 'Cháu của ông Đinh Văn Hòa là những ai?', /cháu của Đinh Văn Hòa gồm:[\s\S]*Đinh Văn Quyết, Đinh Thị Linh, Đinh Văn Nam/, 'cháu nội và cháu gọi bằng ông (Nam là cháu nội của em trai ông)', /Đinh Văn An|chưa nắm được/, 'dinh'],
    // Giỗ đầu: một năm âm lịch sau ngày mất (trước đây tìm người tên "đầu của ông nội").
    [NEW, 'Giỗ đầu của ông nội là ngày nào?', /Giỗ đầu của Đinh Văn Hòa là ngày 13\/10 âm lịch năm 2000, tức 08\/11\/2000 dương lịch/, 'giỗ đầu', /chưa tìm thấy thành viên/, 'dinh'],
    [NEW, 'gio dau cua cu Dinh Cong Thanh la ngay nao', /Giỗ đầu của Đinh Công Thành là ngày 10\/3 âm lịch, một năm sau năm mất \(1950\)/, 'không dấu, chỉ biết năm mất', /chưa tìm thấy thành viên/, 'dinh'],
    // "con cháu" = hậu duệ (trước đây hiểu là "con của cháu": ra Đinh Văn Quyết, Đinh Thị Linh); câu đếm "X có bao nhiêu con cháu".
    [NEW, 'Con cháu của Đinh Văn Bình là ai?', /con cháu của Đinh Văn Bình gồm: Đinh Văn Lâm, Đinh Văn Phúc, Đinh Văn Nam, Đinh Văn An/, 'hậu duệ', /Đinh Văn Quyết|Đinh Thị Linh/, 'dinh'],
    [NEW, 'Cụ Thành có bao nhiêu con cháu?', /con cháu của Đinh Công Thành có 13 người/, 'câu đếm', /chưa nắm được/, 'dinh'],
    [NEW, 'Ai trong họ tên Linh?', /Đinh Thị Linh có trong gia phả/, 'tra theo tên (trước: ngoài phạm vi)', /ngoài phạm vi/, 'dinh'],
    // Câu đếm theo cách gọi, câu gộp hai người, câu đã có vợ/chồng chưa (trước đây unknown hoặc trả lời câu khác).
    [NEW, 'Bố tôi có mấy anh chị em?', /anh chị em của cha bạn gồm: Đinh Thị Hạnh \(cô của bạn\), Đinh Văn Hùng \(chú của bạn\)/, 'đếm anh chị em', /chưa nắm được/, 'dinh'],
    [NEW, 'Đinh Văn Bình có mấy cháu nội?', /cháu nội của Đinh Văn Bình là: Đinh Văn Nam/, 'đếm cháu nội', /chưa nắm được/, 'dinh'],
    [NEW, 'Ông nội và bà nội tôi là ai?', /ông nội: Đinh Văn Hòa; bà nội: Trần Thị Lan/, 'gộp hai người', /chưa tìm thấy thông tin/, 'dinh'],
    [NEW, 'Đinh Văn Lâm có vợ chưa?', /vợ của Đinh Văn Lâm là: Ngô Thị Hoa/, 'đã có vợ chưa', /là chú|chưa nắm được/, 'dinh'],
    [NEW, 'Đời thứ 4 có những ai?', /đời thứ 4 có 4 người: Đinh Văn Quyết \(1995\), Đinh Thị Linh \(1998\), Đinh Văn Nam \(2000\), Bùi Thị Mai \(2001\)/, 'liệt kê một đời', /chưa tìm thấy thành viên/, 'dinh'],
    [NEW, 'Con gái út của ông Hòa là ai?', /con gái út của Đinh Văn Hòa là Đinh Thị Hạnh/, 'giới tính + thứ bậc; không nói Hạnh là con út', /con út của/, 'dinh'],
    [NEW, 'Đinh Văn Lâm và Đinh Văn Phúc có phải anh em ruột không?', /Đinh Văn Phúc là em nuôi của Đinh Văn Lâm/, 'hỏi có phải anh em ruột: nói rõ là anh em nuôi', /chưa nắm được/, 'dinh'],
    [NEW, 'Cô Hạnh là con thứ mấy?', /Đinh Thị Hạnh là con thứ 2 trong 3 người con của Đinh Văn Hòa/, 'thứ bậc', /chưa nắm được/, 'dinh'],
    [NEW, 'Bố tôi là con trưởng phải không?', /^Đúng\. .*Đinh Văn Hùng là con thứ 1 \(con cả\)/, 'có/không', /chưa nắm được/, 'dinh'],
    [NEW, 'Chút của cụ Đinh Công Thành là ai?', /chút của Đinh Công Thành là: Đinh Văn An/, 'chút = con của chắt', /chưa nắm được|Đinh Văn Quyết/, 'dinh'],
    [NEW, 'Chít của cụ Thành gồm những ai?', /chưa có thông tin chít của Đinh Công Thành/, 'chít: chưa có ai', /chưa nắm được/, 'dinh'],
    [NEW, 'chắt của Trần Văn Cả là những ai', /chắt của Trần Văn Cả gồm: Trần Văn Minh, Trần Văn Khôi, Trần Thị Quý/, 'họ Trần', /Trần Văn Hùng|chưa nắm được/, 'accent'],
    [NEW, 'Chắt của Đinh Văn Hùng là ai?', /Có 2 người tên "Đinh Văn Hùng"[\s\S]*chắt của người nào/, 'trùng tên: hỏi lại', /chưa có thông tin/, 'dinh', 'l15-chat-hung'],
    [NEW, '1', /chưa có thông tin chắt của Đinh Văn Hùng\./, 'chọn 1 (Hùng 1960): trả lời câu gốc; An gọi Hùng bằng ông nên là cháu họ, không phải chắt', /Có 2 người|Đinh Văn Quyết|Đinh Văn An/, 'dinh', 'l15-chat-hung'],

    // Còn bao nhiêu ngày đến giỗ (intents/anniversaryCountdown.js -> handler ngày giỗ sẵn có, đổi âm sang dương lần tới).
    [NEW, 'Giỗ ông nội còn bao nhiêu ngày nữa?', COUNT_HOA, 'ông nội = Đinh Văn Hòa, giỗ đổi từ ngày mất', NOT_COUNT, 'dinh'],
    [NEW, 'gio ong noi con bao nhieu ngay nua', COUNT_HOA, 'không dấu', NOT_COUNT, 'dinh'],
    [NEW, 'Giỗ ông nội tôi còn mấy bữa nữa?', COUNT_HOA, 'Nam: bữa = ngày', NOT_COUNT, 'dinh'],
    [NEW, 'Còn mấy ngày nữa đến giỗ cụ Thành?', COUNT_THANH, 'giỗ ghi sẵn âm lịch', NOT_COUNT, 'dinh'],
    [NEW, 'con may ngay nua den gio cu dinh cong thanh', COUNT_THANH, 'không dấu', NOT_COUNT, 'dinh'],
    [NEW, 'Còn mấy hôm nữa tới giỗ cụ Thành?', COUNT_THANH, 'Bắc: hôm', NOT_COUNT, 'dinh'],
    [NEW, 'bao giờ đến giỗ bà nội', /Gia phả chưa ghi ngày mất hoặc ngày giỗ của Trần Thị Lan/, 'không có dữ liệu: nói rõ', /Còn \d+ ngày|chưa nắm được/, 'dinh'],
    [NEW, 'Giỗ bố tôi còn mấy ngày nữa?', /Đinh Văn Hùng còn sống nên chưa có ngày giỗ/, 'người còn sống', /Còn \d+ ngày/, 'dinh'],
    [NEW, 'Chừng nào tới đám giỗ ông nội?', /Còn \d+ ngày nữa đến giỗ Trần Văn Hưng: ngày 13\/4 âm lịch/, 'Nam: chừng nào, đám giỗ; họ Trần', NOT_COUNT, 'accent'],
    [NEW, 'Giỗ Đinh Văn Hùng còn bao nhiêu ngày nữa?', /Có 2 người khớp với "Đinh Văn Hùng"/, 'trùng tên: hỏi lại', /Còn \d+ ngày/, 'dinh', 'l15-gio-hung'],
    [NEW, '2', /Đinh Văn Hùng còn sống nên chưa có ngày giỗ/, 'chọn 2: trả lời câu gốc', /Có 2 người/, 'dinh', 'l15-gio-hung'],
];
