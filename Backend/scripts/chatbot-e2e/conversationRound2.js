// Hội thoại nối tiếp, lượt 26/12/2026 tối: đại từ nói gộp, câu chỉ vào danh sách vừa trả lời. [câu, phải có, cấm có]
module.exports = [
    ['Đinh Văn Bình có mấy con?', /Đinh Văn Lâm, Đinh Văn Phúc/],
    ['Người thứ hai sinh năm nào?', /Đinh Văn Phúc/],
    ['Thế người con cả thì sao?', /Đinh Văn Lâm/, /Đinh Văn Phúc/],
    ['Đinh Văn Bình có mấy con?', /Đinh Văn Lâm, Đinh Văn Phúc/],
    ['Ai là con nuôi trong số đó?', /Đinh Văn Phúc/, /Đinh Văn Lâm/],
    ['Anh ấy sinh năm bao nhiêu?', /Đinh Văn Phúc/, /Đinh Văn Bình sinh/],
    ['Đinh Văn Lâm là gì của tôi?', /chú/],
    ['Vợ ổng tên gì?', /Ngô Thị Hoa/],
    ['Bả sinh năm mấy?', /1972/],
    ['Hai vợ chồng cô ấy có mấy đứa con?', /Đinh Văn Nam/],
    ['Nó sinh năm nào?', /Đinh Văn Nam/, /Ngô Thị Hoa sinh/],
    // Lọc danh sách vừa kể theo còn sống / đã mất (datasets.js: Hòa đã mất, Mai và Bình còn sống).
    ['Đinh Công Thành có mấy con?', /Đinh Văn Hòa, Đinh Thị Mai, Đinh Văn Bình/],
    ['Trong số đó ai còn sống?', /có 2 người còn sống: Đinh Thị Mai, Đinh Văn Bình/, /Đinh Văn Hòa/],
    ['Trong số đó ai đã mất?', /có 1 người đã mất: Đinh Văn Hòa/, /Đinh Thị Mai|Đinh Văn Bình/],
];
