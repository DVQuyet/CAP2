// Nhóm "Câu quan hệ mới" cho bộ đo có dấu (L15, phần a): "X gọi tôi là gì", "Tôi có họ hàng với X không",
// "Bên nội/ngoại tôi có những ai". Dòng họ: datasetAccent.js (người hỏi Trần Văn Minh), 'dinh' là bộ chính
// (người hỏi Đinh Văn Quyết). Định dạng như casesDialect.js: [nhóm, câu, đáp án phải có, ghi chú, KHÔNG được có, dataset, phiên].
const NEW = 'Câu quan hệ mới';
const ACCESS = 'Quyền hạn';
const ASK_AGAIN = /Bạn muốn hỏi/;
const NOT_SELF = /khớp với "tôi"/;
const CONTACT = /0900000008|nam@example.test|Số 8 đường Mẫu/;
const GRANDPA_CALLS = /Trần Văn Hưng \(ông nội của bạn\) gọi bạn là cháu nội/;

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
];
