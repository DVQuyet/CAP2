// Nhóm "Câu quan hệ mới" (L15) cho bộ đo có dấu. Định dạng như casesDialect.js:
// [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, dòng họ, phiên].
// Dòng họ inLaws (datasetInLaws.js, người hỏi Trần Văn Minh): anh rể Ngô Văn Bảo, chị dâu Lê Thị Ngọc, em rể Hồ Văn Tín;
// em dâu của bố Đỗ Thị Hóa, em rể của bố Đặng Văn Toàn; em rể của mẹ Mai Văn Lực.
// Dòng họ le (người hỏi Lê Văn Tâm): em dâu của bố Phạm Thị Thơm, Đỗ Thị Mận; chị dâu của bố Trần Thị Bích.
const NEW = 'Câu quan hệ mới';
const NOT_FOUND = /chưa tìm thấy|chưa nắm được/;

module.exports = [
    // Dâu rể theo chuỗi (intents/inLawChain.js; câu một từ do parseKinshipLookup).
    [NEW, 'Em dâu của bố tôi là ai?', /em dâu của cha bạn[\s\S]*Đỗ Thị Hóa/, 'vợ của em trai bố', NOT_FOUND, 'inLaws'],
    [NEW, 'em dau cua bo toi la ai', /Đỗ Thị Hóa/, 'không dấu', NOT_FOUND, 'inLaws'],
    [NEW, 'Em dâu của tía tôi tên gì?', /Đỗ Thị Hóa/, 'Nam: tía = cha', NOT_FOUND, 'inLaws'],
    [NEW, 'Em rể của bố tôi là ai?', /Đặng Văn Toàn/, 'chồng của em gái bố', /Mai Văn Lực|chưa tìm thấy/, 'inLaws'],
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
];
