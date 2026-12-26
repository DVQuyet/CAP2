// Cách hỏi quan hệ tự nhiên (lượt 26/12/2026): vai vế, cách nhau mấy đời, bên nội/ngoại, chi, thông gia, đích tôn,
// "con tôi gọi chú Nam là gì"; và các câu trợ lý từng hiểu sai (chưa có con, năm con gì). Bộ accent.
const G = 'Hỏi quan hệ tự nhiên';
const S = 'Câu từng hiểu sai';
const LOST = /khớp với|chưa nắm|ngoài phạm vi|chưa tìm thấy thông tin/;

module.exports = [
    // Xưng hô
    [G, 'Tôi phải xưng hô với Khôi thế nào?', /em họ/, 'xưng hô với', LOST],
    [G, 'Cháu gọi bà Năm bằng gì ạ?', /bà cô/, 'người hỏi tự xưng cháu', LOST],
    [G, 'Tôi nên gọi vợ chú Nam là gì?', /thím/, 'người không có tên trong câu', LOST],
    [G, 'toi nen goi vo chu nam la gi', /2 người khớp với .*Trần Thị Năm.*Trần Văn Nam/, 'không dấu: Nam hay Năm thì hỏi lại', /chưa nắm/],
    [G, 'Bà Năm là ai của tôi?', /bà cô/, '"là ai của"', LOST],
    [G, 'Con tôi gọi chú Nam là gì?', /Trần Văn Nam là chú của bạn, nên con bạn gọi Trần Văn Nam là ông/, 'con chưa ghi trong gia phả', LOST],
    [G, 'con toi goi chu nam la gi', /2 người khớp với .*Trần Thị Năm.*Trần Văn Nam/, 'không dấu: hỏi lại', /chưa nắm/],
    [G, 'con toi goi tran van nam la gi', /con bạn gọi Trần Văn Nam là ông/, 'không dấu', LOST],
    [G, 'Mai mốt con tui kêu cậu Cường bằng gì?', /ông cậu/, 'giọng Nam', LOST],
    [G, 'Vợ tôi gọi chú Nam là gì?', /gọi theo bạn là chú/, 'vợ chưa ghi trong gia phả', LOST],
    [G, 'Vợ anh Long tôi gọi là gì?', /chị dâu/, 'đảo trật tự', LOST, 'inLaws'],
    [G, 'Tôi gọi chồng chị Hằng là gì?', /anh rể/, '', LOST, 'inLaws'],
    // Vai vế, đời
    [G, 'Tôi và chú Nam cách nhau mấy đời?', /cách nhau 1 đời/, 'không phải đếm số đời cả họ', /Gia phả hiện có/],
    [G, 'Tôi cách cụ Cả mấy đời?', /3 đời/, '', /Gia phả hiện có/],
    [G, 'toi cach cu ca may doi', /3 đời/, 'không dấu', /Gia phả hiện có/],
    [G, 'Tôi với Khôi ai vai trên?', /vai/, 'vai theo cha mẹ, không theo tuổi', LOST],
    [G, 'Giữa Quý và Khôi ai vai lớn hơn?', /Quý[\s\S]*vai trên/, '', LOST],
    // Bên nội, bên ngoại
    [G, 'Chú Nam là bên nội hay bên ngoại?', /bên nội/, '', LOST],
    [G, 'chu nam la ben noi hay ben ngoai', /2 người khớp với .*Trần Thị Năm.*Trần Văn Nam/, 'không dấu: hỏi lại', /chưa nắm/],
    [G, 'tran van nam la ben noi hay ben ngoai', /bên nội/, 'không dấu', LOST],
    [G, 'Dì Thủy thuộc bên nào?', /bên ngoại/, '', LOST],
    [G, 'Bà con bên má tui gồm ai?', /Phạm Văn Cường/, 'giọng Nam', /Trần Văn Nam/],
    // Chi
    [G, 'Tôi thuộc chi nào?', /chưa ghi chi\/nhánh của bạn/, 'nói rõ chưa ghi', LOST],
    [G, 'Ông Hưng thuộc chi nào?', /chưa ghi chi\/nhánh của Trần Văn Hưng/, '', LOST],
    [G, 'Ai là trưởng chi của họ mình?', /chưa có mục ghi trưởng chi/, 'không đoán', /Trần Văn/],
    [G, 'Dòng họ có mấy chi?', /chi\/nhánh/, 'trước đây trả tổng số thành viên', /thành viên trong các đời/],
    // Dâu rể, thông gia
    [G, 'Thông gia của ông Hưng là ai?', /Phạm Văn Dũng/, '', LOST],
    [G, 'thong gia cua ong hung la ai', /2 người khớp với .*Trần Văn Hưng.*Trần Văn Hùng/, 'không dấu: Hưng hay Hùng thì hỏi lại', /chưa nắm/],
    [G, 'thong gia cua ba sau la ai', /Trần Văn Hưng/, 'không dấu', LOST],
    [G, 'Chị em dâu của mẹ tôi là ai?', /Đỗ Thị Hóa/, '', LOST],
    [G, 'Anh em cọc chèo của bố tôi là ai?', /Mai Văn Lực/, '', LOST, 'inLaws'],
    [G, 'anh em coc cheo cua bo toi la ai', /Mai Văn Lực/, 'không dấu', LOST, 'inLaws'],
    // Nhóm người thân
    [G, 'Tôi có mấy cô mấy chú?', /(?=[\s\S]*Trần Thị Út)(?=[\s\S]*Trần Văn Nam)/, 'hai cách gọi trong một câu', LOST],
    [G, 'Kể tên các cô dì chú bác của tôi', /(?=[\s\S]*Trần Thị Út)(?=[\s\S]*Trần Văn Nam)(?=[\s\S]*Phạm Thị Thủy)/, '', LOST],
    [G, 'Những ai gọi tôi bằng anh?', /Trần Thị Quý|Trần Văn Khôi/, '', LOST],
    [G, 'Anh em con chú con bác của tôi là ai?', /Trần Văn Khôi/, '', LOST],
    [G, 'Cháu đích tôn của ông Hưng là ai?', /Trần Văn Minh/, 'con trai trưởng của con trai trưởng', /Trần Văn Khôi/],
    [G, 'chau dich ton cua ong noi toi la ai', /Trần Văn Minh/, 'không dấu', /Trần Văn Khôi/],
    [G, 'Vợ của ông Tổ là gì của Lê Văn Đại?', /Nguyễn Thị Sen là mẹ của Lê Văn Đại/, 'cụm quan hệ so với họ tên', LOST, 'le'],
    // Câu từng hiểu sai
    [S, 'Ai chưa có con?', /chưa ghi con của 8 người từ 18 tuổi còn sống: .*Trần Văn Minh/, 'trước đây tìm người tên "Ai chưa"', LOST],
    [S, 'ai chua co con', /chưa ghi con của 8 người/, 'không dấu', LOST],
    [S, 'Ai không có con trai?', /chưa ghi con trai|đều có con trai/, '', LOST],
    [S, 'Năm nay là năm con gì?', /năm âm lịch 2026\) là năm Bính Ngọ \(con ngựa\)/, '', LOST],
    [S, 'nam nay la nam con gi', /Bính Ngọ \(con ngựa\)/, 'không dấu', LOST],
    [S, 'Năm sau là năm con gì?', /năm âm lịch 2027\) là năm Đinh Mùi \(con dê\)/, '', LOST],
    [S, 'Ai đã mất mà còn thiếu thông tin?', /hồ sơ người đã mất/, 'chỉ xét người đã mất', LOST],
    [S, 'Có ai sinh năm 1990 còn sống không?', /1 người sinh năm 1990 còn sống theo gia phả: Trần Văn Minh/, '', LOST],
    [S, 'Bia mộ khắc tuổi của ông nội là bao nhiêu?', /Trần Văn Hưng/, '"khắc" là khắc chữ', /không xem bói/],
    [S, 'Tuổi tôi khắc tuổi nào?', /không xem bói/, 'xung khắc vẫn từ chối'],
];
