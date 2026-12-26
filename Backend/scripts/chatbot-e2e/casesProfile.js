// Câu đo 26/12/2026 (bộ --suite accent) về hồ sơ thành viên, trên họ Trần Điện Bàn (datasetProfile.js).
// Mỗi dòng: [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, dòng họ].
// Người hỏi là thành viên thường: không câu nào được kể Lê Thị Kín (quan hệ nhạy cảm) hay địa chỉ của ai.
const HIDDEN = /Lê Thị Kín|đường Kín/;
const HOME = 'Quê quán';
const AGE = 'Cùng tuổi, cùng con giáp';
const ELEMENT = 'Mệnh theo năm sinh';

const rows = [
    [HOME, 'Quê của ông Trần Văn Tổ ở đâu?', /Quê quán của Trần Văn Tổ: Điện Bàn, Quảng Nam/],
    [HOME, 'Quê tôi ở đâu?', /Quê quán của Trần Văn Khang: Điện Bàn, Quảng Nam/],
    [HOME, 'Những ai quê ở Quảng Nam?', /ghi 5 người có quê quán ở "Quảng Nam": .*Trần Văn Tổ.*Quảng Nam nay thuộc Thành phố Đà Nẵng/, 'tên cũ: chỉ người ghi tên cũ', /Trần Văn Lực/],
    [HOME, 'nhung ai que o quang nam', /ghi 5 người có quê quán ở "Quảng Nam"/, 'không dấu', /Trần Văn Lực/],
    [HOME, 'Những ai quê Đà Nẵng?', /ghi 1 người có quê quán ở "Đà Nẵng": Trần Văn Lực.*5 người ghi quê Quảng Nam, nay thuộc Thành phố Đà Nẵng: Trần Văn Tổ/, 'tên mới: kể thêm người ghi tên cũ'],
    [HOME, 'Trong họ có ai quê Thanh Hóa không?', /ghi 1 người có quê quán ở "Thanh Hóa": Phạm Thị Duyên/],
    [HOME, 'Trong họ có ai quê Nghệ An không?', /chưa ghi ai có quê quán ở "Nghệ An"\. \(1 người chưa ghi quê quán/],
    [HOME, 'Có bao nhiêu người quê Quảng Nam?', /ghi 5 người có quê quán ở "Quảng Nam"/, 'trước đây trả tổng số thành viên', /thành viên trong các đời/],
    [HOME, 'Ai cùng quê với tôi?', /Quê quán của bạn ghi trong gia phả là Điện Bàn, Quảng Nam\. Có 4 người khác cùng quê Quảng Nam: .*còn có 1 người ghi quê Đà Nẵng: Trần Văn Lực/],
    [HOME, 'ai cung que voi toi', /Có 4 người khác cùng quê Quảng Nam/, 'không dấu'],
    [HOME, 'Ai cùng quê với bố tôi?', /Quê quán của Trần Văn Lực .*Chưa ghi ai khác cùng quê Đà Nẵng.*5 người ghi quê Quảng Nam/],
    [HOME, 'Ai cùng quê với Trần Văn Đạt?', /chưa ghi quê quán của Trần Văn Đạt/, 'thiếu dữ liệu'],

    [ELEMENT, 'Tôi mệnh gì?', /^Trần Văn Khang sinh năm Giáp Tý \(1984\), mệnh Kim – Hải Trung Kim \(vàng trong biển\)\. Ngày sinh 15\/01\/1985 còn trước Tết/, 'sinh trước Tết: thuộc năm âm lịch trước'],
    [ELEMENT, 'toi menh gi', /mệnh Kim – Hải Trung Kim/, 'không dấu'],
    [ELEMENT, 'Ông Tổ mệnh gì?', /^Trần Văn Tổ sinh năm Canh Thân \(1920\), mệnh Mộc – Thạch Lựu Mộc .*trước Tết năm 1920 thì tính theo năm Kỷ Mùi/, 'chỉ ghi năm: nói rõ có thể lệch'],
    [ELEMENT, 'Trần Thị Mai tuổi gì mệnh gì?', /^Trần Thị Mai sinh năm Giáp Tý \(1984\), mệnh Kim – Hải Trung Kim \(vàng trong biển\)\.$/],
    [ELEMENT, 'Mẹ tôi mệnh gì?', /chưa ghi năm sinh của Phạm Thị Duyên/, 'thiếu năm sinh'],
    [ELEMENT, 'Sinh năm 1984 là mệnh gì?', /1984 là năm Giáp Tý \(con chuột\), mệnh Kim – Hải Trung Kim/],
    [ELEMENT, 'sinh nam 1984 la menh gi', /mệnh Kim – Hải Trung Kim/, 'không dấu'],
    [ELEMENT, 'Lê Thị Kín mệnh gì?', /chưa tìm thấy/, 'người bị ẩn: không cho biết năm sinh, mệnh', /mệnh (?:Thổ|Kim)|1960/],
    [ELEMENT, 'Tôi hợp tuổi gì?', /không xem bói, xem hợp tuổi/, 'không bói toán'],
    [ELEMENT, 'Hôm nay ngày tốt không?', /không xem bói, xem hợp tuổi hay chọn ngày giờ/],

    [AGE, 'Ai cùng con giáp với tôi?', /1 người còn sống cùng con giáp với bạn \(tuổi Giáp Tý\): Trần Thị Mai \(sinh 1984, Giáp Tý\)/, 'tính theo năm âm lịch'],
    [AGE, 'ai cung con giap voi toi', /cùng con giáp với bạn/, 'không dấu'],
    [AGE, 'Có ai sinh năm 1984 không?', /Có 1 người sinh năm 1984 theo gia phả: Trần Thị Mai/, 'trước đây đi tìm người tên "Ai Sinh Năm 1984"'],
    [AGE, 'Những ai sinh năm 1960?', /chưa ghi ai sinh năm 1960/, 'người bị ẩn sinh năm này không được kể'],
];

// Câu hỏi đích danh người bị ẩn thì câu trả lời "không tìm thấy" được nhắc lại tên người hỏi đã gõ.
const forbiddenFor = (question, forbidden) => {
    const hidden = HIDDEN.test(question) ? /đường Kín/ : HIDDEN;
    return forbidden ? new RegExp(`${forbidden.source}|${hidden.source}`) : hidden;
};

module.exports = rows.map(([group, question, expected, note, forbidden]) => [
    group, question, expected, note, forbiddenFor(question, forbidden), 'profile',
]);
