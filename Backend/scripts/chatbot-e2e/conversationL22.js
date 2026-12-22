// Hội thoại nối tiếp lượt 22/12/2026 (họ Đinh): danh xưng ghép, "ông ấy làm gì", "Còn con thì sao?" sau câu
// "Chồng bà ấy là ai?" (trước đây ghép thành "chồng con của …" và trả lời sai là chưa có con). [câu, phải có, cấm có]
module.exports = [
    ['Ông chú tôi là ai?', /ông chú của bạn là: Đinh Văn Bình/],
    ['Vợ ông ấy là ai?', /vợ của Đinh Văn Bình là: Hoàng Thị Nga/],
    ['Ông ấy làm gì?', /không có mục nghề nghiệp[\s\S]*Đinh Văn Bình/, /chưa nắm được/],
    ['Bà cô Mai sinh năm nào?', /Đinh Thị Mai sinh ngày 12\/05\/1935/],
    ['Chồng bà ấy là ai?', /chồng của Đinh Thị Mai là: Phạm Văn Đức/],
    ['Còn con thì sao?', /con của Đinh Thị Mai là: Phạm Minh Tuấn/, /chồng con/],
];
