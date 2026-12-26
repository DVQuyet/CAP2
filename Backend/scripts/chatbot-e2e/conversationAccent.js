// Hội thoại nối tiếp cùng phiên. [câu, phải có, cấm có]
module.exports = [
    ['Đinh Văn Lâm sinh năm nào?', /1970/],
    ['Còn vợ thì sao?', /Ngô Thị Hoa sinh ngày 14\/02\/1972/],
    ['Bà ấy sinh năm nào?', /1972/, /Đinh Văn Lâm/],
    ['Vậy chồng của bà ấy là ai?', /Đinh Văn Lâm/],
    ['Vậy con của ông ấy là ai?', /Đinh Văn Nam/],
    ['Cố ấy mất năm nào?', /không hợp cách gọi[\s\S]*1\. Đinh Văn Lâm/, /mất năm/],
    // Chip là người đã nhắc trong hội thoại; chọn "1" thì trả lời câu gốc với người đó.
    ['1', /Đinh Văn Lâm/, /không hợp cách gọi/],
    ['Đinh Công Thành là ai?', /Đinh Công Thành/],
    ['Vợ của cụ ấy là ai?', /Nguyễn Thị Lựu/],
    ['Thế còn Đinh Văn Bình?', /Hoàng Thị Nga/],
    ['Số điện thoại của ông ấy là gì?', /không cung cấp/, /0912345678/],
    // Bộ nhớ giữ người ở các lượt cũ hơn: "ông ấy" là ông Lâm dù lượt vừa rồi chỉ nhắc bà Hoa.
    ['Vợ của Đinh Văn Lâm là ai?', /Ngô Thị Hoa/],
    ['Bà ấy sinh năm nào?', /1972/],
    ['Con của ông ấy là ai?', /Đinh Văn Nam/, /không hợp cách gọi/],
    // Câu nối không dấu sau câu có dấu: ghép "vợ" chứ không ghép "vo" (trước đây thành "vo của …" và trả lời câu khác).
    ['Đinh Văn Lâm sinh năm nào?', /1970/],
    ['con vo thi sao', /Ngô Thị Hoa sinh ngày 14\/02\/1972/, /vợ của Đinh Văn Lâm là/],
    ...require('./conversationChildren'), ...require('./conversationL22'), ...require('./conversationRound2'),
];
