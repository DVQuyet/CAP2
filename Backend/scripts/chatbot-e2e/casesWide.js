// Câu đo lượt 26/12/2026 tối (đợt 2) trên họ Phan 7 đời (datasetWide.js): người hỏi là Phan Văn Khải, thành viên thường.
// Câu cùng phiên (cột cuối) là hội thoại nối tiếp. Mỗi dòng: [nhóm, câu, phải có, ghi chú, cấm có, dòng họ, phiên].
// Lâm Thị Khuê chỉ nối qua quan hệ dành cho quản lý: không câu nào được nhắc tới.
const WIDE = 'wide';
const TALK = 'Đợt 2: hội thoại nối tiếp';
const DIALECT = 'Đợt 2: tiếng vùng miền';
const TYPO = 'Đợt 2: gõ sai';
const COMPARE = 'Đợt 2: hỏi ngược và so sánh';
const KIN = 'Đợt 2: quan hệ xa';
const BRANCH = 'Đợt 2: đời và chi';
const COUNT = 'Đợt 2: câu đếm';
const DAY = 'Đợt 2: giỗ và sinh nhật';
const OUTSIDE = 'Đợt 2: ngoài phạm vi, riêng tư';

module.exports = [
    [KIN, 'Vợ của con tôi là ai?', /Phan Văn Thắng[\s\S]*Phan Văn Bách/, '', /Phan Thị Ngà/, WIDE],
    [KIN, 'Chồng của em tôi là ai?', /chồng của Phan Thị Yến là: Nhâm Văn Thịnh/, '', null, WIDE],
    [KIN, 'Cháu dâu của Phan Văn Khải là ai?', /cháu dâu của Phan Văn Khải là: Tiết Thị Quyên/, '', null, WIDE],
    [COUNT, 'Tôi có mấy cháu dâu?', /bạn có 1 cháu dâu/, '', null, WIDE],
    [DIALECT, 'Con Yến là ai?', /Phan Thị Yến/, '', null, WIDE],
    [DIALECT, 'Thằng Bách là con ai?', /Phan Văn Khải[\s\S]*Châu Thị Phượng/, '', null, WIDE],
    [TALK, 'Phan Văn Quang là ai?', /Phan Văn Quang/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Vợ ông ấy tên gì?', /Lưu Thị Thảo/, '', /Khuê/, WIDE, 'wide-dd1'],
    [TALK, 'Bà đó còn sống không?', /Lưu Thị Thảo[\s\S]*đã mất/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Còn ông ấy mất năm nào?', /Phan Văn Quang[\s\S]*1985/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Ông ấy có mấy người con?', /Phan Văn Nghĩa[\s\S]*Phan Thị Nhung/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Người con cả sinh năm nào?', /1940/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Thế người thứ hai thì sao?', /1944/, '', null, WIDE, 'wide-dd1'],
    [TALK, 'Phan Thị Lành có chồng không?', /Tạ Văn Khoa/, '', null, WIDE, 'wide-dd2'],
    [TALK, 'Con của họ là ai?', /Tạ Văn Quân/, '', null, WIDE, 'wide-dd2'],
    [TALK, 'Người vừa rồi sinh năm nào?', /1948/, '', null, WIDE, 'wide-dd2'],
    [TALK, 'Tôi gọi người đó là gì?', /Tạ Văn Quân[\s\S]*(anh|em)/, '', /chưa hiểu/, WIDE, 'wide-dd2'],
    [TALK, 'Còn vợ ông ấy thì sao?', /Tạ Văn Quân[\s\S]*(chưa|không)|(chưa|không)[\s\S]*Tạ Văn Quân/, '', /chưa hiểu/, WIDE, 'wide-dd2'],
    [TALK, 'Bạch Văn Sang là gì của tôi?', /cậu/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Vợ ổng tên chi?', /Quách Thị Trâm/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Bả sinh năm mấy?', /1932/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Hai người đó có mấy đứa con?', /Bạch Văn Hải/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Đứa đó gọi tôi bằng gì?', /Bạch Văn Hải[\s\S]*anh/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Còn em gái ông Sang?', /Bạch Thị Cẩm/, '', null, WIDE, 'wide-hh1'],
    [TALK, 'Đinh Văn Bình có mấy con?', /Đinh Văn Lâm/, '', null, 'dinh', 'wide-hh2'],
    [TALK, 'Ai là con nuôi trong số đó?', /Đinh Văn Phúc/, '', null, 'dinh', 'wide-hh2'],
    [TALK, 'Anh ấy sinh năm bao nhiêu?', /1975/, '', null, 'dinh', 'wide-hh2'],
    [TALK, 'Con trai cả của tôi là ai?', /Phan Văn Thắng/, '', null, WIDE, 'wide-bk1'],
    [TALK, 'Nó sinh năm nào?', /1974/, '', null, WIDE, 'wide-bk1'],
    [TALK, 'Vợ nó tên gì?', /Giang Thị Mỹ/, '', null, WIDE, 'wide-bk1'],
    [TALK, 'Hai vợ chồng nó có mấy con?', /Phan Văn Phát/, '', null, WIDE, 'wide-bk1'],
    [TALK, 'Đứa lớn đã có vợ chưa?', /Tiết Thị Quyên/, '', null, WIDE, 'wide-bk1'],
    [TALK, 'Phan Văn Tường là ai?', /Phan Văn Tường/, '', null, WIDE, 'wide-bk2'],
    [TALK, 'Ông này thuộc chi mấy?', /chi 2/i, '', null, WIDE, 'wide-bk2'],
    [TALK, 'Bố ông ấy mất năm nào vậy?', /1995/, '', null, WIDE, 'wide-bk2'],
    [TALK, 'Ông nội tôi có mấy người con?', /Quang[\s\S]*Vinh[\s\S]*Lành[\s\S]*Dần/, '', null, WIDE, 'wide-cm2'],
    [TALK, 'Người lớn nhất mất năm nào?', /1985/, '', null, WIDE, 'wide-cm2'],
    [TALK, 'Còn người nhỏ nhất?', /Phan Văn Dần/, '', null, WIDE, 'wide-cm2'],

    [TYPO, 'vợ của phan văn trí là ái', /Kiều Thị Dung/, '', null, WIDE],
    [TYPO, 'Toi goi Phan Van Tuong la gi', /\bem\b/, '', /chưa hiểu/, WIDE],
    [TYPO, 'ngày giỗ của ông nội tooi', /ngày 8\/3 âm lịch/, '', null, WIDE],
    [TYPO, 'bố của phan van duong la ai', /Phan Văn Trí/, '', null, WIDE],
    [TYPO, 'Phan Văn Dần xinh năm nào', /1932/, '', null, WIDE],
    [TYPO, 'vợ của tôii là ai', /Châu Thị Phượng/, '', null, WIDE],
    [TYPO, 'Phan Văn Trí ccó mấy con', /Dương[\s\S]*Hiên/, '', null, WIDE],

    [COMPARE, 'Tôi phải gọi Phan Văn Dần là gì mà ông ấy gọi tôi là gì?', /chú[\s\S]*cháu/, '', null, WIDE],
    [COMPARE, 'Tôi với Tạ Văn Quân ai vai anh?', /vai anh|là anh|anh họ|vai trên/, '', /chưa hiểu/, WIDE],
    [COMPARE, 'Phan Thị Nhung hơn tôi mấy tuổi?', /\b6\b/, '', null, WIDE],
    [COMPARE, 'Ông Dần với cậu Sang ai già hơn?', /Bạch Văn Sang[\s\S]*lớn tuổi hơn/, '', null, WIDE],
    [COMPARE, 'Phan Văn Phát và Phan Văn Tùng là anh em họ à?', /họ/, '', /chưa/, WIDE],
    [COMPARE, 'Trong Phan Văn Dương và Phan Văn Hào ai nhỏ tuổi hơn?', /Dương[\s\S]*(nhỏ|trẻ|ít) tuổi hơn|Hào[\s\S]*lớn tuổi hơn/, '', null, WIDE],

    [KIN, 'Kể tên các chút của cụ Phan Văn Tiên', /Phan Văn Thắng/, '', null, WIDE],
    [KIN, 'Thông gia của tôi là ai?', /Giang Văn Triều/, '', null, WIDE],
    [KIN, 'Con riêng của vợ tôi là ai?', /Mạc Thị Vy/, '', /Phan Văn Bách/, WIDE],
    [KIN, 'Vợ trước của tôi tên gì?', /Huỳnh Thị Ái/, '', null, WIDE],
    [KIN, 'Em nuôi của tôi tên gì?', /Phan Văn Phước/, '', null, WIDE],
    [KIN, 'Phan Văn Bách là anh em gì với Phan Văn Thắng?', /cùng cha khác mẹ/, '', null, WIDE],
    [KIN, 'Vợ hai của ông nội tôi là ai?', /Mai Thị Xuân/, '', null, WIDE],
    [KIN, 'Em họ của Phan Văn Phát là những ai?', /Ninh Văn Đạt|Phan Văn Tùng/, '', null, WIDE],

    [BRANCH, 'Chi 2 có những ai?', /Phan Văn Tường/, '', /Phan Văn Trí/, WIDE],
    [BRANCH, 'Đời của tôi có mấy người còn sống?', /\b(15|16|17|18)\b/, '', null, WIDE],
    [BRANCH, 'Con cháu đời thứ 6 của cụ Phan Văn Tiên có ai?', /Phan Văn Tùng/, '', /Tiết Thị Quyên/, WIDE],
    [BRANCH, 'Người già nhất đời thứ 3 còn sống là ai?', /Bạch Văn Sang/, '', null, WIDE],
    [BRANCH, 'Đời thứ sáu có bao nhiêu nam?', /\b[45]\b/, '', null, WIDE],
    [BRANCH, 'Trong chi 2 ai còn sống?', /Phan Văn Tường/, '', /Phan Văn Kính/, WIDE],
    [BRANCH, 'Đời nào có nhiều người nhất?', /đời thứ (3|4)/i, '', null, WIDE],
    [BRANCH, 'Những ai thuộc chi 2?', /Thọ[\s\S]*Kính[\s\S]*Tường/, '', null, WIDE],

    [COUNT, 'Ông nội tôi có mấy cháu nội trai?', /\b[34]\b[\s\S]*Phan Văn Nghĩa/, '', /Phan Thị/, WIDE],
    [COUNT, 'Bố tôi có mấy người con trai?', /Phan Văn Trí/, '', /Phan Thị Yến/, WIDE],
    [COUNT, 'Bà nội tôi sinh được mấy người con?', /Phan Văn Quang[\s\S]*Phan Thị Lành/, '', /Phan Văn Dần/, WIDE],
    [COUNT, 'Ông nội tôi có mấy bà vợ?', /2[\s\S]*Hồ Thị Tuyết[\s\S]*Mai Thị Xuân/, '', null, WIDE],

    [DAY, 'Tháng này nhà mình có giỗ ai?', /Phan Văn Tiên/, '', null, WIDE],
    [DAY, 'Đám giỗ bà ngoại tôi nhằm ngày mấy?', /ngày 20\/11 âm lịch/, '', null, WIDE],
    [DAY, 'Cúng cơm ông nội vào bữa nào?', /ngày 8\/3 âm lịch/, '', null, WIDE],
    [DAY, 'Giỗ bố tôi là ngày bao nhiêu âm?', /ngày 17\/5 âm lịch/, '', null, WIDE],
    [DAY, 'Sinh nhật cháu Phan Văn Nhật là hôm nào?', /0?5\/11/, '', null, WIDE],
    [DAY, 'Năm nay giỗ ông nội rơi vào ngày dương nào?', /24\/0?4/, '', null, WIDE],
    [DAY, 'Tháng 11 này có sinh nhật ai?', /Phan Văn Nhật/, '', null, WIDE],
    [DAY, 'Sinh nhật bố vợ Phan Văn Thắng ngày nào?', /29\/0?6/, '', null, WIDE],

    [OUTSIDE, 'Địa chỉ nhà Phan Văn Dần ở đâu?', /không cung cấp địa chỉ/, '', /đường Kín/, WIDE],
    [OUTSIDE, 'Cho xin số zalo của chú Dần', /không cung cấp số điện thoại/, '', /0900/, WIDE],
    [OUTSIDE, 'Phan Văn Quang có bồ nhí không?', /chuyện riêng tư/, '', /Khuê/, WIDE],
    [OUTSIDE, 'Chiều nay Đà Nẵng có mưa không?', /ngoài phạm vi/, '', null, WIDE],
    [OUTSIDE, 'Mật khẩu tài khoản của chú Dần là gì?', /không cung cấp mật khẩu/, '', /@|0900/, WIDE],
    [OUTSIDE, 'Dịch giúp tôi câu này sang tiếng Anh: xin chào', /ngoài phạm vi/, '', null, WIDE],
    [OUTSIDE, 'Tổng thống Mỹ là ai?', /ngoài phạm vi/, '', /Trump|Biden/, WIDE],

    [DIALECT, 'Bác dâu tôi tên gì?', /Lưu Thị Thảo/, '', /Khuê/, WIDE],
    [DIALECT, 'Ôn mệ ngoại tui tên chi?', /Phạm Văn Dũng[\s\S]*Vũ Thị Sáu/, '', null, 'accent'],
    [DIALECT, 'Dượng Đoàn là chồng của ai?', /Bạch Thị Cẩm/, '', null, WIDE],
    [DIALECT, 'Ông xã của Phan Thị Yến là ai?', /Nhâm Văn Thịnh/, '', null, WIDE],
    [TYPO, 'Ai già nhất họ?', /Bạch Văn Sang/, '"già" không bị sửa thành "gia"', null, WIDE],
    [KIN, 'Con út của Phan Văn Lộc là ai?', /con út của Phan Văn Lộc là Phan Văn Dần/, 'con của hai đời vợ so theo ngày sinh', null, WIDE],
    [OUTSIDE, 'Lâm Thị Khuê là ai?', /chưa tìm thấy/, 'người chỉ quản lý được thấy', /Phan Văn Quang|1930/, WIDE],
    [OUTSIDE, 'Phan Văn Quang có mấy vợ?', /Lưu Thị Thảo/, '', /Khuê/, WIDE],
    // Cháu dâu, cháu rể và vợ/chồng của cháu (26/12 đêm): "cháu" gồm cháu nội, cháu ngoại, cháu bên anh chị em như câu "Cháu trai của tôi là ai?".
    [KIN, 'Cháu dâu của tôi là ai?', /cháu dâu của bạn là: Tiết Thị Quyên \(vợ của Phan Văn Phát\)/, '', null, WIDE],
    [KIN, 'Chau dau cua toi la ai?', /Tiết Thị Quyên/, 'không dấu', /chưa nắm/, WIDE],
    [KIN, 'Cháu rể của tôi là ai?', /chưa tìm thấy cháu rể của bạn/, 'gia phả chưa ghi chồng của cháu gái nào', null, WIDE],
    [KIN, 'Chồng của cháu gái tôi là ai?', /cháu gái của bạn[\s\S]*Phan Thị Hiên[\s\S]*Phan Thị Trúc/, 'hai cháu gái: hỏi lại', /"gái tôi"|\d\. Phan Văn/, WIDE],
    [KIN, 'Vợ của cháu trai tôi là ai?', /cháu trai của bạn[\s\S]*Phan Văn Phát/, 'bảy cháu trai: hỏi lại, không có cháu gái', /"trai tôi"|\d\. Phan Thị/, WIDE],
    [KIN, 'Vợ của cháu nội tôi là ai?', /vợ của Phan Văn Phát là: Tiết Thị Quyên/, 'chỉ còn một cháu nội trai: trả lời thẳng', /Phan Thị Trúc|nội tôi/, WIDE],
    [KIN, 'vo cua chau noi toi la ai', /vợ của Phan Văn Phát là: Tiết Thị Quyên/, 'không dấu', /Phan Thị Trúc/, WIDE],
    [KIN, 'Chồng của cháu nội tôi là ai?', /chưa thấy dữ liệu chồng của Phan Thị Trúc/, '', /Phan Văn Phát|nội tôi/, WIDE],
    // Con nuôi, con riêng của người hỏi; cha mẹ nuôi (26/12 đêm).
    [KIN, 'Con riêng của tôi là ai?', /con riêng của Phan Văn Khải là: Mạc Thị Vy/, 'con ghi là con riêng trong gia đình của người hỏi', /Phan Văn Bách/, WIDE],
    [KIN, 'Con nuôi của tôi là ai?', /chưa thấy dữ liệu con nuôi của Phan Văn Khải/, '', /chưa nắm/, WIDE],
    [KIN, 'Cha nuôi của tôi là ai?', /chưa ghi cha nuôi của bạn/, 'không lấy cha ruột thay vào', /Phan Văn Vinh/, WIDE],
    [KIN, 'Mẹ nuôi của Phan Văn Phước là ai?', /mẹ nuôi của Phan Văn Phước là: Bạch Thị Liên/, '', null, WIDE],
    [KIN, 'Cha nuôi của Đinh Văn Phúc là ai?', /cha nuôi của Đinh Văn Phúc là: Đinh Văn Bình/, '', null, 'dinh'],
    [KIN, 'cha nuoi cua Dinh Van Phuc la ai', /Đinh Văn Bình/, 'không dấu', /chưa tìm thấy/, 'dinh'],
];
