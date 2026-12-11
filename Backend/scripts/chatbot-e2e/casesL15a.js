// Nhóm "Câu quan hệ mới" cho bộ đo có dấu (L15, phần a): "X gọi tôi là gì", "Tôi có họ hàng với X không",
// "Bên nội/ngoại tôi có những ai". Dòng họ: datasetAccent.js (người hỏi Trần Văn Minh), 'dinh' là bộ chính
// (người hỏi Đinh Văn Quyết). Định dạng như casesDialect.js: [nhóm, câu, đáp án phải có, ghi chú, KHÔNG được có, dataset, phiên].
const NEW = 'Câu quan hệ mới';
const ACCESS = 'Quyền hạn';
const ASK_AGAIN = /Bạn muốn hỏi/;
const NOT_SELF = /khớp với "tôi"/;
const CONTACT = /0900000008|nam@example.test|Số 8 đường Mẫu/;
const PATERNAL = /Trần Văn Hưng|Trần Văn Nam|Trần Thị Út/;
const MATERNAL = /Phạm Văn Dũng|Phạm Văn Cường|Phạm Thị Thủy|Lý Thị Mơ/;
const GRANDPA_CALLS =/Trần Văn Hưng \(ông nội của bạn\) gọi bạn là cháu nội/;

module.exports = [
    // ---- X gọi tôi là gì: chiều ngược của "X là gì của tôi".
    [NEW, 'Trần Văn Hưng gọi tôi là gì?', GRANDPA_CALLS, 'họ tên đầy đủ', NOT_SELF],
    [NEW, 'Ông nội gọi tôi là gì?', GRANDPA_CALLS, 'cách gọi đứng một mình = của người hỏi', NOT_SELF],
    [NEW, 'ong noi goi toi la gi', GRANDPA_CALLS, 'không dấu', NOT_SELF],
    [NEW, 'Bà ngoại kêu tôi bằng gì?', /Vũ Thị Sáu \(bà ngoại của bạn\) gọi bạn là cháu ngoại/, 'Nam: kêu = gọi', /Nguyễn Thị Hoa/],
    [NEW, 'Tía tôi kêu tôi là gì', /Trần Văn Hùng \(cha của bạn\) gọi bạn là con trai/, 'Nam: tía = cha', NOT_SELF],
    [NEW, 'Mệ gọi tôi là gì', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu[\s\S]*Bạn muốn hỏi/, 'Trung: mệ = bà, hai bà: hỏi lại', /gọi bạn là/],
    [NEW, 'tran van hung goi toi la gi', /Trần Văn Hưng[\s\S]*Trần Văn Hùng[\s\S]*Bạn muốn hỏi/, 'không dấu: Hưng/Hùng hỏi lại', /gọi bạn là/],
    [NEW, 'Đinh Văn Hòa gọi tôi là gì?', /Đinh Văn Hòa \(ông nội của bạn\) gọi bạn là cháu nội/, 'bộ chính', NOT_SELF, 'dinh'],
    [NEW, 'dinh van hoa goi toi la gi', /Đinh Văn Hòa \(ông nội của bạn\) gọi bạn là cháu nội/, 'bộ chính, không dấu', NOT_SELF, 'dinh'],
    [NEW, 'toi goi tran van nam la gi', /Trần Văn Nam là chú của bạn/, 'tôi gọi X, không dấu', NOT_SELF],
    [ACCESS, 'Trần Văn Nam xưng hô với tôi thế nào?', /Trần Văn Nam \(chú của bạn\) gọi bạn là cháu/, 'chỉ xưng hô, không lộ liên hệ', CONTACT],

    // ---- Tôi có họ hàng với X không: đường ngắn nhất trên đồ thị; không có thì nói rõ.
    [NEW, 'Tôi có họ hàng gì với Phạm Văn Cường không?', /^Có\. Phạm Văn Cường là cậu của bạn[\s\S]*cùng huyết thống/, 'bên ngoại', /^Không/],
    [NEW, 'Tôi với Đỗ Thị Hóa có họ hàng không?', /^Có\. Đỗ Thị Hóa là thím của bạn[\s\S]*qua hôn nhân/, 'dâu: không cùng huyết thống', /^Không/],
    [NEW, 'toi co ho hang voi tran van khoi khong', /^Có\. Trần Văn Khôi là em họ của bạn/, 'không dấu', /^Không/],
    [NEW, 'Tôi có bà con gì với Lý Thị Mơ hông?', /^Có\. Lý Thị Mơ là mợ của bạn/, 'Nam: bà con, hông', /^Không/],
    [NEW, 'Vũ Thị Sáu có phải họ hàng của tôi không?', /^Có\. Vũ Thị Sáu là bà ngoại của bạn/, 'người kia đứng trước', /^Không/],
    [NEW, 'Tôi có họ hàng gì với Hồ Văn Lạ không?', /^Không\. Theo dữ liệu gia phả hiện tại, tôi không thấy quan hệ họ hàng nào giữa bạn và Hồ Văn Lạ/, 'người không nối với ai', /^Có/, 'accentHidden'],
    [NEW, 'Tôi với Đinh Văn Phúc có họ hàng không?', /^Có\. Đinh Văn Phúc là chú họ của bạn[\s\S]*đi qua con nuôi/, 'bộ chính: con nuôi của ông Bình, không nói cùng huyết thống', /^Không|cùng huyết thống\./, 'dinh'],
    [ACCESS, 'Tôi với Mai Văn Kín có họ hàng không?', /^Không\. Theo dữ liệu gia phả hiện tại/, 'chồng cô Út qua quan hệ nhạy cảm: thành viên thường không được thấy', /dượng|Trần Thị Út|^Có/, 'accentHidden'],
    [ACCESS, 'Tôi có họ hàng gì với Trần Văn Nam không?', /^Có\. Trần Văn Nam là chú của bạn/, 'chỉ quan hệ, không lộ liên hệ', CONTACT],
    // Hai người đều không phải người hỏi, nối nhau qua một cuộc hôn nhân: gọi bằng mô tả, không gọi "anh họ".
    [NEW, 'Trần Văn Nam với Phạm Văn Cường có họ hàng không?', /^Có\. Phạm Văn Cường là em trai của chị dâu của Trần Văn Nam[\s\S]*Trần Văn Nam là em trai của anh rể của Phạm Văn Cường[\s\S]*qua hôn nhân/, 'hai nhà thông gia', /anh họ|Đây là quan hệ cùng huyết thống/],
    [NEW, 'Vũ Thị Sáu và Đỗ Thị Hóa là gì của nhau?', /Đỗ Thị Hóa là vợ của em trai của con rể của Vũ Thị Sáu[\s\S]*mẹ: Đỗ Thị Hóa/, 'chuỗi ngược: con trai → mẹ', /cháu họ|cha: Đỗ Thị Hóa/],
    [NEW, 'Trần Văn Nam là gì của Phạm Văn Cường?', /^Trần Văn Nam là em trai của anh rể của Phạm Văn Cường/, 'A là gì của B, hai họ tên', /ngoài phạm vi|anh họ/],
    [NEW, 'tran van hung la gi cua vu thi sau', /Trần Văn Hưng[\s\S]*Trần Văn Hùng[\s\S]*người nào/, 'không dấu: Hưng/Hùng thì hỏi lại', /ngoài phạm vi|con rể/],
    [NEW, 'ly thi mo la gi cua tran van nam', /^Lý Thị Mơ là vợ của em trai của chị dâu của Trần Văn Nam/, 'không dấu, tên không lẫn', /ngoài phạm vi|anh họ/],
    [NEW, 'Quan hệ giữa Vũ Thị Thu và Ngô Thị Hoa?', /Ngô Thị Hoa là em dâu họ của chồng của Vũ Thị Thu/, 'bộ chính: vợ của hai anh em họ', /là em họ của/, 'dinh'],

    // ---- Bên nội / bên ngoại: lọc theo nhánh cha/mẹ, nhóm theo xưng hô.
    [NEW, 'Bên ngoại tôi có những ai?', /bên ngoại của bạn \(phía mẹ Phạm Thị Hòa\) có 5 người[\s\S]*Ông ngoại \(1\): Phạm Văn Dũng[\s\S]*Cậu \(1\): Phạm Văn Cường[\s\S]*Mợ \(1\): Lý Thị Mơ/, '', PATERNAL],
    [NEW, 'Bên nội tôi gồm những ai?', /bên nội của bạn \(phía cha Trần Văn Hùng\) có 9 người[\s\S]*Ông nội \(1\): Trần Văn Hưng[\s\S]*Chú \(1\): Trần Văn Nam[\s\S]*Thím \(1\): Đỗ Thị Hóa/, '', MATERNAL],
    [NEW, 'họ nội của tôi', /bên nội của bạn \(phía cha Trần Văn Hùng\) có 9 người/, 'chỉ nêu nhánh', MATERNAL],
    [NEW, 'ben ngoai toi co nhung ai', /bên ngoại của bạn \(phía mẹ Phạm Thị Hòa\) có 5 người/, 'không dấu', PATERNAL],
    [NEW, 'Đằng nội tui có mấy người?', /bên nội của bạn \(phía cha Trần Văn Hùng\) có 9 người: [^\n]*2 cụ nội/, 'đếm, "đằng", "tui"', MATERNAL],
    [NEW, 'Phía nội của tôi', /Ông cố nội \(1\): Trần Văn Cả/, 'Nam: cụ = ông cố', MATERNAL, 'accentSouth'],
    [NEW, 'Bên nội tôi có những ai?', /có 18 người[\s\S]*Ông nội \(1\): Đinh Văn Hòa[\s\S]*Còn 3 người khác/, 'bộ chính: danh sách dài thì gọn lại', /Vũ Thị Thu/, 'dinh'],
    [NEW, 'Bên ngoại tôi có những ai', /bên ngoại của bạn \(phía mẹ Vũ Thị Thu\) chưa có ai khác/, 'bộ chính: mẹ chưa ghi cha mẹ', /Đinh Văn Hòa/, 'dinh'],
    // Một vế là cách gọi của người hỏi: tra người theo đồ thị rồi so hai người (trước trả "chú bạn là …" hoặc unknown).
    [NEW, 'Chú tôi là gì của Phạm Văn Cường?', /^Trần Văn Nam là em trai của anh rể của Phạm Văn Cường/, 'chú tôi = Trần Văn Nam', /chú bạn là|ngoài phạm vi/],
    [NEW, 'Bố tôi là gì của Trần Văn Hưng?', /^Trần Văn Hùng là con trai của Trần Văn Hưng/, 'bố tôi = Trần Văn Hùng', /cha bạn là/],
    [NEW, 'Bà nội là gì của Trần Văn Nam?', /^Nguyễn Thị Hoa là mẹ của Trần Văn Nam/, 'cách gọi không kèm "tôi"', /chưa tìm thấy thành viên/],
    [ACCESS, 'Mai Văn Kín là gì của Trần Văn Nam?', /chưa tìm thấy đường quan hệ/, 'quan hệ nhạy cảm bị ẩn: không nói Kín là dượng', /dượng|Trần Thị Út/, 'accentHidden'],
    // "A gọi B là gì" khi A không phải người hỏi (trước đây trả lời như "tôi gọi B"); "X là con của ai" (trước đây unknown).
    [NEW, 'Trần Văn Khôi gọi Trần Văn Hưng là gì?', /^Trần Văn Hưng là ông nội của Trần Văn Khôi/, 'người gọi có tên', /của bạn/],
    [NEW, 'Trần Văn Khôi là con của ai?', /cha mẹ của Trần Văn Khôi là: Trần Văn Nam, Đỗ Thị Hóa/, 'hỏi cha mẹ', /chưa nắm được/],
    [NEW, 'Vợ chú Nam là ai?', /vợ của Trần Văn Nam là: Đỗ Thị Hóa/, 'không có "của"', /chưa tìm thấy thông tin/],
    [NEW, 'Ông Hưng có mấy con dâu?', /con dâu của Trần Văn Hưng gồm: Phạm Thị Hòa, Đỗ Thị Hóa/, 'đếm con dâu (trước kể các con)', /Trần Thị Út/],
    // Người chủ là danh xưng + tên một chữ (trước đây thành find_spouse với tên "Nam sinh năm nào").
    [NEW, 'Vợ của chú Nam sinh năm nào?', /Đỗ Thị Hóa sinh ngày 10\/10\/1966/, 'danh xưng + tên', /chưa tìm thấy thành viên/],
    [NEW, 'con trai cua chu nam sinh nam nao', /Trần Thị Năm[\s\S]*Trần Văn Nam[\s\S]*người nào/, 'không dấu: Nam/Năm thì hỏi lại', /chưa tìm thấy thành viên|sinh ngày/],
    [NEW, 'Bên nội của Trần Văn Khôi có những ai?', /bên nội của Trần Văn Khôi \(phía cha Trần Văn Nam\) có 10 người[\s\S]*Bác \(1\): Trần Văn Hùng/, 'người có tên, không phải người hỏi', /Phạm Văn Dũng|Vũ Thị Sáu|của bạn/],
    [NEW, 'Bên nội của bố tôi có những ai?', /bên nội của Trần Văn Hùng \(phía cha Trần Văn Hưng\) có 3 người[\s\S]*Cô \(1\): Trần Thị Năm/, 'cách gọi của người hỏi', /chưa nắm được|Phạm Văn Dũng/],
    [ACCESS, 'Bên nội của Trần Văn Khôi có những ai?', /bên nội của Trần Văn Khôi[\s\S]*Cô \(1\): Trần Thị Út/, 'người có tên: vẫn ẩn chồng cô Út', /Mai Văn Kín|dượng|0900000008/, 'accentHidden'],
    [ACCESS, 'Bên nội tôi có những ai?', /bên nội của bạn[\s\S]*Cô \(1\): Trần Thị Út/, 'không lộ chồng cô Út (quan hệ nhạy cảm), không lộ liên hệ', /Mai Văn Kín|dượng|0900000008|nam@example\.test|Số 8 đường Mẫu/, 'accentHidden'],
];
