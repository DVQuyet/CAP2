// Nhóm "Phong tục" cho bộ đo có dấu (mục C nhóm 1): câu kiến thức lễ, giỗ, cách gọi họ hàng trả lời từ kho soạn sẵn
// (bộ đo không có Groq), luôn kèm ghi chú phong tục khác nhau theo vùng. Kèm câu kiểm không cướp câu dữ liệu dòng họ.
// Dòng họ: datasetAccent.js, người hỏi Trần Văn Minh; ông nội Trần Văn Hưng giỗ 13/4 âm lịch.
const CUSTOMS = 'Phong tục';
const NOTE = /Lưu ý:[\s\S]*(?:vùng|miền)/;
const KB_ANSWER = /Lưu ý:/;
const DATA = /Trần Văn|Phạm Văn|Nguyễn Thị/;

module.exports = [
    [CUSTOMS, 'Giỗ đầu là gì?', /tròn một năm sau ngày[\s\S]*Lưu ý:/, 'kho: giỗ đầu', DATA],
    [CUSTOMS, 'gio dau la gi', /tròn một năm sau ngày/, 'không dấu khớp mức 3', DATA],
    [CUSTOMS, 'Cúng giỗ cần chuẩn bị những gì?', /Sửa lễ: hương, hoa[\s\S]*Lưu ý:/, 'kho: chuẩn bị cúng giỗ', DATA],
    [CUSTOMS, 'Chuẩn bị giỗ cần những gì?', /Sửa lễ: hương, hoa[\s\S]*Lưu ý:/, 'plan_event nhường câu kiến thức này', /Kế hoạch giỗ/],
    [CUSTOMS, 'Anh em cọc chèo là gì?', /cùng lấy các chị em gái ruột[\s\S]*Lưu ý:/, 'trước đây bị hiểu thành tra gia phả', /chưa tìm thấy người khớp/],
    [CUSTOMS, 'anh em coc cheo la gi', /cùng lấy các chị em gái ruột/, 'không dấu', /chưa tìm thấy người khớp/],
    [CUSTOMS, 'Giỗ hết là gì?', /tròn hai năm sau ngày mất/, 'đại tường', DATA],
    [CUSTOMS, 'Cúng 49 ngày là gì?', /49 ngày gồm bảy tuần/, '', DATA],
    [CUSTOMS, 'Mâm cỗ giỗ gồm những món gì?', /Mâm cỗ giỗ không có quy định bắt buộc/, '', DATA],
    [CUSTOMS, 'Tảo mộ là gì?', /dọn cỏ, đắp sửa mộ phần/, 'trước đây: ngoài phạm vi', /ngoài phạm vi/],
    [CUSTOMS, 'Cô và dì khác nhau thế nào?', /em gái của cha là cô[\s\S]*em gái của mẹ là dì[\s\S]*miền Nam/, 'câu so sánh, ghi chú vùng', DATA],
    [CUSTOMS, 'Chị em dâu là gì?', /vợ của các anh em trai ruột/, 'trước đây bị hiểu thành tra gia phả', DATA],
    [CUSTOMS, 'Họ hàng mấy đời thì được lấy nhau?', /Luật Hôn nhân và gia đình 2014[\s\S]*phạm vi ba đời[\s\S]*Lưu ý:/, 'nêu nguồn luật VN; trước đây bị hiểu thành thống kê đời', /đời đã ghi nhận/],
    [CUSTOMS, 'Trưởng họ là gì?', /người đứng đầu dòng họ[\s\S]*Lưu ý:/, 'định nghĩa, không phải tra trưởng họ', /chưa ghi nhận trưởng họ/],
    [CUSTOMS, 'Thanh minh là ngày nào?', /ngày 4 hoặc 5 tháng 4 dương lịch/, '', DATA],
    [CUSTOMS, 'Cho mình hỏi chắt chút chít là gì vậy?', /chắt \(con của cháu\)[\s\S]*Lưu ý:/, 'lời mở đầu và tiểu từ cuối câu', DATA],
    [CUSTOMS, 'Để tang bao lâu?', /ngũ phục[\s\S]*Lưu ý:/, 'mẫu câu riêng của mục để tang', DATA],
    [CUSTOMS, 'Lễ vu lan là gì?', /chưa có trong kho kiến thức[\s\S]*Lưu ý:/, 'ngoài kho, không có Groq: trả lời thân thiện', /chưa nắm được ý/],
    [CUSTOMS, 'Gia phả là gì?', NOTE, 'định nghĩa chung, không kể lịch sử dòng họ', DATA],
    // Không cướp câu dữ liệu dòng họ.
    [CUSTOMS, 'Giỗ ông nội là ngày nào?', /Trần Văn Hưng[\s\S]*13\/4 âm lịch|Trần Văn Hưng[\s\S]*13\/04/, 'vẫn tra ngày giỗ', KB_ANSWER],
    [CUSTOMS, 'gio ong noi la ngay nao', /Trần Văn Hưng/, 'không dấu vẫn tra ngày giỗ', KB_ANSWER],
    [CUSTOMS, 'Anh em cọc chèo của tôi là ai?', /[\s\S]/, 'hỏi người cụ thể: không trả lời bằng định nghĩa', /cùng lấy các chị em gái ruột/],
    [CUSTOMS, 'Ông nội tôi là ai?', /Trần Văn Hưng/, '', KB_ANSWER],
    [CUSTOMS, 'Ai là trưởng họ?', /trưởng họ/, 'tra trưởng họ của dòng họ, không phải định nghĩa', KB_ANSWER],
    [CUSTOMS, 'Cô tôi là ai?', /Trần Thị Út/, 'chữ "cô" có trong kho nhưng câu hỏi người', KB_ANSWER],
];
