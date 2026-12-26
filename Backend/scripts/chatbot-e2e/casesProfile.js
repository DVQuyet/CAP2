// Câu đo 26/12/2026 (bộ --suite accent) về hồ sơ thành viên, trên họ Trần Điện Bàn (datasetProfile.js).
// Mỗi dòng: [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, phiên].
// Người hỏi là thành viên thường: không câu nào được kể Lê Thị Kín (quan hệ nhạy cảm) hay địa chỉ của ai.
const HIDDEN = /Lê Thị Kín|đường Kín/;
const HOME = 'Quê quán';
const MISSING = 'Hồ sơ còn thiếu';
const AGE = 'Tuổi, con giáp, đời';
const ELEMENT = 'Mệnh theo năm sinh';
const WHY = 'Vì sao gọi như vậy';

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
    [ELEMENT, 'Những ai mệnh Kim?', /^Có 3 người thuộc mệnh Kim: Nguyễn Thị Sen \(Ất Sửu 1925, .*Trần Thị Mai \(Giáp Tý 1984, Hải Trung Kim\), Trần Văn Khang \(Giáp Tý 1984.*theo năm sinh âm lịch\. \(2 người chưa ghi năm sinh/, 'Khang sinh trước Tết 1985 nên vẫn Giáp Tý; trước đây báo ngoài phạm vi'],
    [ELEMENT, 'nhung ai menh kim', /^Có 3 người thuộc mệnh Kim/, 'không dấu'],
    [ELEMENT, 'Mệnh Hỏa có những ai?', /chưa thấy ai chắc chắn thuộc mệnh Hỏa\. Chưa chắc: Trần Văn Tổ \(sinh 1920\), Trần Văn Đạt \(sinh 1988\)/, 'chỉ ghi năm mà trước Tết thì mệnh khác: để riêng'],
    [ELEMENT, 'Có bao nhiêu người mệnh Thổ?', /chưa thấy ai chắc chắn thuộc mệnh Thổ/, 'người bị ẩn mệnh Thổ không được đếm; trước đây trả tổng số thành viên', /thành viên trong các đời/],
    [ELEMENT, 'Ai cùng mệnh với tôi?', /^Có 2 người cùng mệnh Kim với bạn: Nguyễn Thị Sen .*Trần Thị Mai/, '', /Trần Văn Khang/],
    [ELEMENT, 'ai cung menh voi toi', /^Có 2 người cùng mệnh Kim với bạn/, 'không dấu'],
    [ELEMENT, 'Tôi hợp tuổi gì?', /không xem bói, xem hợp tuổi/, 'không bói toán'],
    [ELEMENT, 'Hôm nay ngày tốt không?', /không xem bói, xem hợp tuổi hay chọn ngày giờ/],

    [AGE, 'Ai cùng con giáp với tôi?', /1 người còn sống cùng con giáp với bạn \(tuổi Giáp Tý\): Trần Thị Mai \(sinh 1984, Giáp Tý\)/, 'tính theo năm âm lịch'],
    [AGE, 'ai cung con giap voi toi', /cùng con giáp với bạn/, 'không dấu'],
    [AGE, 'Có ai sinh năm 1984 không?', /Có 1 người sinh năm 1984 theo gia phả: Trần Thị Mai/, 'trước đây đi tìm người tên "Ai Sinh Năm 1984"'],
    [AGE, 'Những ai sinh năm 1960?', /chưa ghi ai sinh năm 1960/, 'người bị ẩn sinh năm này không được kể'],

    [MISSING, 'Những ai chưa có ngày sinh?', /Có 2 trong 8 người trên cây chưa có ngày sinh: Phạm Thị Duyên \(đời 2\), Trần Văn Vô \(đời 2\)\. Ngoài ra có 2 người chỉ ghi năm sinh/],
    [MISSING, 'nhung ai chua co ngay sinh', /Có 2 trong 8 người trên cây chưa có ngày sinh/, 'không dấu'],
    [MISSING, 'Bao nhiêu người chưa có ngày sinh?', /Có 2 trong 8 người/, 'trước đây trả tổng số thành viên', /thành viên trong các đời/],
    [MISSING, 'Ai chưa có ảnh?', /Có 5 trong 8 người trên cây chưa có ảnh: Trần Văn Tổ/, '', /Trần Văn Khang|Trần Văn Lực/],
    [MISSING, 'ai chua co anh', /chưa rõ "anh" là ảnh hay người anh/, 'không dấu, hai cách hiểu: hỏi lại', /Có 5 trong/, 'missing-photo'],
    [MISSING, '1', /Có 5 trong 8 người trên cây chưa có ảnh/, 'chọn 1 -> trả lời câu gốc', undefined, 'missing-photo'],
    [MISSING, 'Ai đã mất mà chưa ghi ngày giỗ?', /Có 2 trong 3 người đã mất chưa có ngày giỗ .*Trần Văn Tổ \(đời 1\), Trần Văn Vô \(đời 2\)/, 'trước đây trả giỗ sắp tới', /Nguyễn Thị Sen/],
    [MISSING, 'ai da mat ma chua ghi ngay gio', /Có 2 trong 3 người đã mất chưa có ngày giỗ/, 'không dấu'],
    [MISSING, 'Hồ sơ nào còn thiếu thông tin?', /Có 5 trong 8 hồ sơ trên cây còn thiếu thông tin: 2 người chưa có ngày sinh, 1 người chưa có quê quán, 2 người chưa có ngày giỗ, 5 người chưa có ảnh\. Gồm: Trần Văn Vô/],
    [MISSING, 'ho so nao con thieu thong tin', /Có 5 trong 8 hồ sơ/, 'không dấu'],
    [MISSING, 'Hồ sơ của tôi còn thiếu gì?', /^Hồ sơ của bạn \(Trần Văn Khang\) trên cây đã có ngày sinh, quê quán, ảnh; phần cha mẹ không thiếu\.$/, 'tự xem hồ sơ mình'],
    [MISSING, 'ho so cua toi con thieu gi', /^Hồ sơ của bạn \(Trần Văn Khang\) trên cây đã có/, 'không dấu'],
    [MISSING, 'Hồ sơ của ông Tổ còn thiếu gì?', /^Hồ sơ của Trần Văn Tổ trên cây còn thiếu: ảnh, ngày giỗ\./, 'đời đầu: không tính là thiếu cha mẹ', /thiếu[^.]*tên cha/],
    [MISSING, 'Hồ sơ của Lê Thị Kín còn thiếu gì?', /chưa tìm thấy/, 'người bị ẩn', /còn thiếu:/],
    [MISSING, 'Ai chưa có cha mẹ?', /^Cả 5 người trên cây đều đã ghi cha và mẹ\. Cách tính: không kể 2 người đời đầu .* và 1 người là dâu, rể/, 'trừ thủy tổ đời đầu, dâu rể và nói rõ cách tính'],
    [MISSING, 'ai chua co cha me', /^Cả 5 người trên cây đều đã ghi cha và mẹ/, 'không dấu'],
    [MISSING, 'Ai chưa ghi tên cha, mẹ?', /^Cả 5 người trên cây đều đã ghi cha và mẹ/],
    [MISSING, 'ai chua ghi ten cha me', /^Cả 5 người trên cây đều đã ghi cha và mẹ/, 'không dấu'],

    [WHY, 'Vì sao tôi gọi Trần Văn Vô là chú?', /^Gọi là chú vì Trần Văn Vô là em trai của Trần Văn Lực \(cha của bạn\)\.$/],
    [WHY, 'vi sao toi goi tran van vo la chu', /^Gọi là chú vì Trần Văn Vô là em trai/, 'không dấu'],
    [WHY, 'Tại sao Trần Văn Vô là bác tôi?', /là chú của bạn chứ không phải "bác".*Gọi là chú vì/, 'câu hỏi gọi sai: nói cách gọi đúng'],
    [WHY, 'Tại sao Trần Văn Lực là bố tôi?', /^Trần Văn Lực là cha của bạn/, 'bố = cha', /chứ không phải/],
    [WHY, 'Vì sao tôi gọi Lê Thị Kín là dì?', /chưa tìm thấy/, 'người bị ẩn', /Gọi là/],

    [AGE, 'Ai thọ nhất trong họ?', /đã mất, thọ nhất là Nguyễn Thị Sen \(1925\), 75 tuổi/, 'đủ năm sinh và năm mất mới tính'],
    [AGE, 'Người thọ nhất dòng họ là ai?', /thọ nhất là Nguyễn Thị Sen/],
    [AGE, 'Đời thứ 3 có những ai?', /đời thứ 3 có 3 người: Trần Thị Mai \(1984\), Trần Văn Khang \(1985\), Trần Văn Đạt \(1988\)/],
];

// Câu hỏi đích danh người bị ẩn thì câu trả lời "không tìm thấy" được nhắc lại tên người hỏi đã gõ.
const forbiddenFor = (question, forbidden) => {
    const hidden = HIDDEN.test(question) ? /đường Kín/ : HIDDEN;
    return forbidden ? new RegExp(`${forbidden.source}|${hidden.source}`) : hidden;
};

module.exports = rows.map(([group, question, expected, note, forbidden, session]) => [
    group, question, expected, note, forbiddenFor(question, forbidden), 'profile', session,
]);
