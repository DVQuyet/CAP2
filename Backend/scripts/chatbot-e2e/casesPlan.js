// Nhóm "Lên kế hoạch" (mục C, nhóm 2): ý định plan_event. Dòng họ: datasetAccent.js, người hỏi Trần Văn Minh;
// "hôm nay" cố định 15/10/2026 trong chatbot-e2e-check.js nên ngày dương và mốc việc không phụ thuộc ngày chạy.
// Ông nội = Trần Văn Hưng (mất 05/05/2001, giỗ 13/04 âm -> 18/05/2027), con trai trưởng Trần Văn Hùng;
// cụ Trần Văn Cả (giỗ 12/02 âm), cụ Lê Thị Lễ không ghi ngày mất/ngày giỗ; bà nội Nguyễn Thị Hoa sinh 1934.
const PLAN = 'Lên kế hoạch';
// Không lộ liên hệ của người khác (Trần Văn Nam có SĐT, email, địa chỉ trong dữ liệu mẫu).
const CONTACT = /0900000008|example\.test|Số 8 đường/;
const GRANDPA = /Kế hoạch giỗ Trần Văn Hưng[\s\S]*13\/04 âm lịch[\s\S]*18\/05\/2027[\s\S]*Trước 30 ngày \(18\/04\/2027\)[\s\S]*Đúng ngày \(18\/05\/2027\)/;
const NOT_GRANDPA = new RegExp(`Phạm Văn Dũng|${CONTACT.source}`);
const YEAR_END = /Kế hoạch họp họ[\s\S]*trước 23 tháng Chạp \(30\/01\/2027\)[\s\S]*17\/01\/2027 hoặc 24\/01\/2027/;
const ASK_PERSON = /Bạn muốn hỏi người nào/;

module.exports = [
    [PLAN, 'Lên kế hoạch giỗ ông nội', GRANDPA, 'ngày giỗ âm -> dương lần tới, mốc lùi', NOT_GRANDPA],
    [PLAN, 'len ke hoach gio ong noi', GRANDPA, 'không dấu', NOT_GRANDPA],
    [PLAN, 'Chuẩn bị giỗ Trần Văn Hưng', /giỗ thường[\s\S]*khoảng 8 người, cần chừng 2 mâm[\s\S]*con trai trưởng là Trần Văn Hùng/, 'theo họ tên: giỗ thứ mấy, chủ trì, số mâm', /con trai trưởng là Trần Văn Nam/],
    [PLAN, 'Lên kế hoạch giỗ cụ Cả', /Kế hoạch giỗ Trần Văn Cả[\s\S]*19\/03\/2027[\s\S]*đích tôn là Trần Văn Hùng/, 'trưởng nam đã mất: đích tôn', CONTACT],
    [PLAN, 'Lên kế hoạch giỗ Lê Thị Lễ', /chưa ghi ngày mất hoặc ngày giỗ của Lê Thị Lễ[\s\S]*Trước 30 ngày:/, 'không có ngày giỗ: mốc tương đối, không bịa ngày', /Ngày giỗ:/],
    [PLAN, 'Lên kế hoạch giỗ Trần Văn Toàn', /chưa tìm thấy Trần Văn Toàn/, 'người không tồn tại', /Trần Văn Cả|Trần Văn Nam|Kế hoạch giỗ/],
    [PLAN, 'Lên kế hoạch giỗ bố tôi', /Trần Văn Hùng còn sống nên chưa có ngày giỗ/, 'người còn sống', /Ngày giỗ:/],
    [PLAN, 'chuan bi gio ba toi', /Bạn muốn hỏi "cha"/, 'không dấu ba/bà: hỏi lại, không đoán', /Kế hoạch giỗ/],
    [PLAN, 'len ke hoach gio tran van hung', ASK_PERSON, 'không dấu Hùng/Hưng: hỏi lại', /Kế hoạch giỗ/],
    [PLAN, 'Lập kế hoạch họp họ cuối năm', YEAR_END, 'không gắn người: gợi ý chọn ngày', /chưa hiểu/],
    [PLAN, 'lap ke hoach hop ho cuoi nam', YEAR_END, 'không dấu', /chưa hiểu/],
    [PLAN, 'Lên kế hoạch họp họ ngày 20/12/2026', /Ngày tổ chức: 20\/12\/2026[\s\S]*Trước 30 ngày \(20\/11\/2026\)/, 'ngày người dùng nói', /23 tháng Chạp/],
    [PLAN, 'Lên kế hoạch mừng thọ bà nội ngày 20/12', /Nguyễn Thị Hoa tròn 92 tuổi[\s\S]*20\/12\/2026/, 'mừng thọ: tuổi từ năm sinh', /Vũ Thị Sáu/],
    [PLAN, 'Lên kế hoạch giỗ', /giỗ của ai/, 'thiếu người: hỏi lại', /Kế hoạch giỗ/],
    // Trùng tên (dòng họ Đinh): hỏi lại có câu chờ, chọn "1" trả lời câu gốc.
    [PLAN, 'Lên kế hoạch giỗ Đinh Văn Hùng', ASK_PERSON, 'trùng tên: hỏi lại', /Kế hoạch giỗ/, 'dinh', 'plan-hung'],
    [PLAN, '1', /Đinh Văn Hùng còn sống nên chưa có ngày giỗ/, 'chọn 1 -> trả lời câu gốc', ASK_PERSON, 'dinh', 'plan-hung'],
];
