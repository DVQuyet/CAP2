// Họ Đinh: An là con của Nam (em họ của Quyết). Ông bà sơ của An là ông bà cố của Quyết.
const GROUP = 'Quan hệ thường ngày 26/12';
const CONTACT = /09\d{8}|@|Số 8 đường Mẫu/;
const GRANDCHILD = /Đinh Văn An là cháu họ của bạn.*gọi bạn bằng bác họ/;
const AUNT = /Đinh Thị Hạnh là cô của bạn/;
const rows = [
    ['An là cháu gì của tôi?', GRANDCHILD, /cháu nội|cháu ngoại/],
    ['Tôi có mấy đứa cháu?', /bạn có 1 cháu.*cháu họ.*Đinh Văn An.*cháu nội, cháu ngoại/],
    ['a chị e của t gồm những ai', /em gái.*Đinh Thị Linh/, /Đinh Văn Nam/],
    ['Ông cố tôi là ai?', /Đinh Công Thành/, /Nguyễn Thị Lựu/],
    ['Bà cô Hạnh', AUNT, /chưa tìm thấy|Đinh Thị Mai/],

    // 15 cách hỏi thêm. Chấm tên, vai, số lượng và cả những người không được trả kèm.
    ['An là cháu nội hay cháu ngoại của tôi?', GRANDCHILD, /cháu nội|cháu ngoại/],
    ['Tôi có bao nhiêu đứa cháu nội?', /chưa ghi nhận cháu nội/, /Đinh Văn An/],
    ['Tôi có mấy cháu họ?', /bạn có 1 cháu họ.*Đinh Văn An/],
    ['Tôi có mấy đứa em gái?', /bạn có 1 em gái.*Đinh Thị Linh/],
    ['Mình có tất cả bao nhiêu anh chị em?', /bạn có 1 anh chị em.*Đinh Thị Linh/],
    ['Anh chị em ruột của mình gồm những ai?', /em gái.*Đinh Thị Linh/, /Đinh Văn Nam/],
    ['Mình có mấy người em họ?', /bạn có 1 em họ.*Đinh Văn Nam/, /Đinh Thị Linh/],
    ['Linh là gì với tôi?', /Đinh Thị Linh là em gái của bạn/],
    ['Nam có quan hệ gì với tôi?', /Đinh Văn Nam là em họ của bạn/],
    ['Hạnh có họ gì với mình?', AUNT],
    ['Cho mình hỏi em gái của bố mình là ai?', AUNT],
    ['Ông chú Hòa là ai?', /Đinh Văn Hòa là ông nội của bạn/, /Đinh Văn Bình/],
    ['Cô Linh là ai?', /Đinh Thị Linh là em gái của bạn/],
    ['Bà cô Mai', /^Đinh Thị Mai: đời thứ 2/, /Bùi Thị Mai/],
    ['Mẹ của bố mình tên gì?', /mẹ của Đinh Văn Hùng là: Trần Thị Lan/, /Lê Thị Cúc/],
];

module.exports = rows.map(([question, expected, forbidden]) => [
    GROUP, question, expected, '', forbidden || CONTACT, 'dinh',
]);
