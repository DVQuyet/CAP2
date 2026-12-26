// Câu đại diện của casesKinAsk.js chạy trên dòng họ chính (bộ đo chính, chatbot-e2e-check.js).
const G = 'Hỏi quan hệ tự nhiên';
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
];
