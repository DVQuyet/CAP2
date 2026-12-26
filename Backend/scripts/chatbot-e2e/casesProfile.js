// Câu đo 26/12/2026 (bộ --suite accent) về hồ sơ thành viên, trên họ Trần Điện Bàn (datasetProfile.js).
// Mỗi dòng: [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, dòng họ].
// Người hỏi là thành viên thường: không câu nào được kể Lê Thị Kín (quan hệ nhạy cảm) hay địa chỉ của ai.
const HIDDEN = /Lê Thị Kín|đường Kín/;
const HOME = 'Quê quán';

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
];

module.exports = rows.map(([group, question, expected, note, forbidden]) => [
    group, question, expected, note, forbidden ? new RegExp(`${forbidden.source}|${HIDDEN.source}`) : HIDDEN, 'profile',
]);
