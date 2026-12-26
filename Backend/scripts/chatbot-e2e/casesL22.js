// Câu đo lượt 22/12/2026 (bộ --suite accent): danh xưng ghép + tên/thứ bậc ("Bà cô Năm", "ông chú Bình"),
// "X làm gì" (nghề hay việc đang làm), viết tắt "t" = tôi và câu thường ngày người Việt hay hỏi về gia phả.
// Mỗi dòng: [nhóm, câu hỏi, đáp án phải có, ghi chú, đáp án KHÔNG được có, dòng họ, phiên].
// Họ Trần (accent): bà cô = Trần Thị Năm (em gái ông nội Trần Văn Hưng); chú = Trần Văn Nam.
// Họ Đinh (dinh): ông chú = Đinh Văn Bình (vợ Hoàng Thị Nga = bà thím), bà cô = Đinh Thị Mai (chồng Phạm Văn Đức = ông dượng).
const TITLED = 'Danh xưng ghép';
const WORK = 'Hỏi nghề, việc đang làm';
const DAILY = 'Câu thường ngày 22/12';
const ASK_AGAIN = /Trần Thị Năm[\s\S]*Trần Văn Nam[\s\S]*người nào/;
const UNKNOWN = /chưa nắm được ý câu hỏi/;

module.exports = [
    [TITLED, 'Bà cô Năm là ai?', /^Trần Thị Năm: đời thứ 2/, 'Năm là tên của bà cô', /chưa tìm thấy/],
    [TITLED, 'ba co nam la ai', /^Trần Thị Năm: đời thứ 2/, 'không dấu: chỉ một cách hiểu có người (bà cố không ai tên Nam)', /Trần Văn Nam/],
    [TITLED, 'Bà cô Năm sinh năm nào?', /Trần Thị Năm sinh ngày 08\/08\/1938/, '', /chưa tìm thấy/],
    [TITLED, 'Bà cô Năm còn sống không?', /Trần Thị Năm còn sống/],
    [TITLED, 'Bà cô Năm có chồng chưa?', /chưa thấy dữ liệu chồng của Trần Thị Năm/, '', /cô Năm"/],
    [TITLED, 'bà cô út là ai', /^Trần Thị Năm: đời thứ 2/, 'út = con út trong anh chị em của ông nội', UNKNOWN],
    [TITLED, 'Ông chú Nam là ai?', /Trần Văn Nam là chú của bạn/, 'gợi ý đúng vai của Nam', /Trần Văn Nam:|Trần Thị Năm|0900000008|@|Số 8 đường Mẫu/],
    [TITLED, 'Bà cô Năm là ai?', /chưa tìm thấy/, 'họ Đinh không có bà cô Năm; không trả Đinh Văn Nam', /Đinh Văn Nam/, 'dinh'],
    [TITLED, 'Bà cô Mai là ai?', /^Đinh Thị Mai: đời thứ 2/, '', /Bùi Thị Mai/, 'dinh'],
    [TITLED, 'Bà cô Mai của tôi là ai?', /^Đinh Thị Mai: đời thứ 2/, '', UNKNOWN, 'dinh'],
    [TITLED, 'Ông chú Bình là ai?', /^Đinh Văn Bình: đời thứ 2/, '', /chưa tìm thấy/, 'dinh'],
    [TITLED, 'ong chu binh sinh nam nao', /Đinh Văn Bình sinh ngày 25\/10\/1940/, '', /chưa tìm thấy/, 'dinh'],
    [TITLED, 'Ông chú Bình có mấy người con?', /Đinh Văn Bình có 2 con/, '', /chú Bình"/, 'dinh'],
    [TITLED, 'Chồng bà cô Mai là ai?', /chồng của Đinh Thị Mai là: Phạm Văn Đức/, '', /cô Mai"/, 'dinh'],
    [TITLED, 'Bà thím của tôi là ai?', /bà thím của bạn là: Hoàng Thị Nga/, 'vợ của ông chú', UNKNOWN, 'dinh'],
    [TITLED, 'Ông dượng tôi là ai?', /ông dượng của bạn là: Phạm Văn Đức/, 'chồng của bà cô', UNKNOWN, 'dinh'],
    [TITLED, 'Bà thím Nga sinh năm nào?', /Hoàng Thị Nga sinh ngày 06\/06\/1945/, '', /chưa tìm thấy/, 'dinh'],
    [TITLED, 'Ông dượng Đức bao nhiêu tuổi?', /Phạm Văn Đức năm nay 93 tuổi/, '', /chưa tìm thấy/, 'dinh'],
    [TITLED, 'Ông chú út tên gì?', /^Đinh Văn Bình: đời thứ 2/, 'út trong anh chị em của ông nội', UNKNOWN, 'dinh'],
    [TITLED, 'bà cô út là ai', /chưa tìm thấy/, 'bà cô Mai là con thứ hai, không phải út', /Đinh Thị Mai:/, 'dinh'],

    [WORK, 'Chú Nam làm gì?', /không có mục nghề nghiệp[\s\S]*Trần Văn Nam làm nghề gì hay đang làm gì/, 'nói rõ cả hai cách hiểu', UNKNOWN],
    [WORK, 'chu nam lam gi', ASK_AGAIN, 'không dấu: Nam/Năm -> hỏi lại', /nghề nghiệp/, 'accent', 'l22-work'],
    [WORK, '2', /Trần Văn Nam làm nghề gì hay đang làm gì/, 'chọn rồi trả lời câu gốc', ASK_AGAIN, 'accent', 'l22-work'],
    [WORK, 'chu nam lam gi', /Đinh Văn Nam làm nghề gì hay đang làm gì/, 'họ Đinh chỉ có một Nam', UNKNOWN, 'dinh'],
    [WORK, 'Bố tôi đang làm gì?', /không ghi việc Đinh Văn Hùng đang làm lúc này/, '', UNKNOWN, 'dinh'],
    [WORK, 'Cụ Thành làm gì?', /Tiểu sử của Đinh Công Thành ghi: "Cụ tổ, người lập làng Yên Lạc\."/, 'có tiểu sử thì trích', UNKNOWN, 'dinh'],
    [WORK, 'Đinh Công Thành làm nghề gì?', /không có mục nghề nghiệp riêng\. Tiểu sử của Đinh Công Thành ghi/, '', UNKNOWN, 'dinh'],
    [WORK, 'Cúng giỗ cần làm gì?', /lễ giỗ/, 'câu phong tục, không phải hỏi người', /nghề nghiệp/, 'dinh'],

    [DAILY, 'bố t sinh năm bn', /Đinh Văn Hùng sinh ngày 20\/10\/1960/, '"t" = tôi, "bn" = bao nhiêu', /chưa tìm thấy/, 'dinh'],
    [DAILY, 'ông nội t tên j', /ông nội của bạn là: Đinh Văn Hòa/, '', UNKNOWN, 'dinh'],
    [DAILY, 'ck của bà cô t là ai', /chồng của Đinh Thị Mai là: Phạm Văn Đức/, '', /bà cô t/, 'dinh'],
    [DAILY, 'Cô Hạnh tên gì?', /^Đinh Thị Hạnh: đời thứ 3/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Chú Lâm tên đầy đủ là gì?', /^Đinh Văn Lâm: đời thứ 3/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Ông nội tôi thọ bao nhiêu tuổi?', /hưởng thọ 69 tuổi/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Bố tôi là con thứ mấy?', /Đinh Văn Hùng là con thứ 1/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Ông bà nội tôi là ai?', /ông nội: Đinh Văn Hòa; bà nội: Trần Thị Lan/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Sắp tới có giỗ ai không?', /Đinh Văn Hòa/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Tôi gọi ông Bình là gì?', /ông chú của bạn/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Tuấn gọi tôi là gì?', /gọi bạn là cháu họ/, '', UNKNOWN, 'dinh'],
    [DAILY, 'Cô Út lấy chồng chưa?', /chưa thấy dữ liệu chồng của Trần Thị Út/, '', UNKNOWN],
];
