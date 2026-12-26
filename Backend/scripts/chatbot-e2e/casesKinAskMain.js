// Câu đại diện của casesKinAsk.js chạy trên dòng họ chính (bộ đo chính, chatbot-e2e-check.js).
const G = 'Hỏi quan hệ tự nhiên';
const ROUND_2 = 'Đợt 2 (26/12 tối)';
const LOST = /khớp với|chưa nắm|chưa hiểu|ngoài phạm vi|chưa tìm thấy thông tin/;

module.exports = [
    [G, 'Tôi phải xưng hô với Đinh Văn Lâm thế nào?', /chú/, '', LOST],
    [G, 'Con tôi gọi Đinh Văn Lâm là gì?', /con bạn gọi Đinh Văn Lâm là ông/, 'con chưa ghi trong gia phả', LOST],
    [G, 'con toi goi dinh van lam la gi', /con bạn gọi Đinh Văn Lâm là ông/, 'không dấu', LOST],
    [G, 'Tôi và Đinh Văn Bình cách nhau mấy đời?', /cách nhau 2 đời/, '', /Gia phả hiện có/],
    [G, 'Đinh Văn Bình là bên nội hay bên ngoại?', /bên nội/, '', LOST],
    [G, 'Tôi thuộc chi nào?', /chưa ghi chi\/nhánh của bạn/, '', LOST],
    [G, 'Vợ lẽ của ông nội tôi là ai?', /Lê Thị Cúc/, '', /Trần Thị Lan/],
    [G, 'Đinh Văn Bình là em của ai?', /Đinh Văn Hòa/, '', LOST],
    [G, 'Chị em dâu của bà nội tôi là ai?', /Hoàng Thị Nga/, '', LOST],
    [G, 'chi em dau cua ba noi toi la ai', /Hoàng Thị Nga/, 'không dấu', LOST],
    [G, 'Ai chưa có con?', /chưa ghi con của 6 người/, '', LOST],
    [G, 'Năm nay là năm con gì?', /Bính Ngọ \(con ngựa\)/, '', LOST],
    [ROUND_2, 'Ai già nhất họ?', /Phạm Văn Đức/, '"già" không bị sửa thành "gia"', LOST],
    [ROUND_2, 'Cúng cơm ông nội vào bữa nào?', /ngày 13\/10 âm lịch/, '', LOST],
    [ROUND_2, 'Ông nội tôi sinh được mấy người con?', /Đinh Văn Hòa có 3 con/, 'không phải số người cả họ', LOST],
    [ROUND_2, 'Đời thứ ba có mấy người còn sống?', /Đời thứ 3 hiện ghi nhận 8 thành viên còn sống/, 'không phải số cả họ', LOST],
    [ROUND_2, 'Đinh Văn Bình có mấy bà vợ?', /có 1 vợ: Hoàng Thị Nga/, '', LOST],
    [ROUND_2, 'Mật khẩu của chú Lâm là gì?', /không cung cấp mật khẩu/, '', /0912345678|@/],
    [ROUND_2, 'Đinh Văn Lâm là anh em gì với Đinh Văn Phúc?', /anh nuôi của Đinh Văn Phúc/, '', LOST],
];
