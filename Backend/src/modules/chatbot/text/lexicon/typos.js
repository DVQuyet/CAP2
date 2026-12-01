const B = '(?<![\\p{L}\\p{N}_])';
const E = '(?![\\p{L}\\p{N}_])';
const re = (source, flags = 'giu') => new RegExp(source, flags);

// [mẫu, dạng có dấu, dạng không dấu, kiểu bảo vệ]
//   'lower'  : chỉ đổi khi token viết thường và token đứng trước không viết hoa (không phải một phần tên người)
//   'family' : chỉ đổi "nôi" -> "nội" ngay sau ông/bà/họ
const ABBREVIATIONS = [
    [re(`${B}a\\s*\\/\\s*c\\s*\\/\\s*e${E}`), 'anh chị em', 'anh chi em'],
    [re(`${B}a\\s*\\/\\s*e${E}`), 'anh em', 'anh em'],
    [re(`${B}c\\s*\\/\\s*e${E}`), 'chị em', 'chi em'],
    [re(`${B}dc${E}`), 'được', null, 'lower'],
    [re(`${B}bn${E}`), 'bao nhiêu', 'bao nhieu'],
    [re(`${B}ck${E}`), 'chồng', 'chong'],
    [re(`${B}vk${E}`), 'vợ', 'vo'],
    [re(`${B}e\\s+(gái|gai)${E}`), 'em $1'],
    [re(`${B}e\\s+(trai)${E}`), 'em $1'],
    [re(`${B}(ko|k0|hok)${E}`), 'không', 'khong', 'lower'],
    [re(`${B}tui${E}`), 'tôi', 'toi', 'lower'],
    [re(`${B}(nọi|nôi)${E}`), 'nội', 'noi', 'family'],
    // Lỗi phát âm l/n: chỉ sửa ngay sau ông/bà/họ và chỉ khi viết thường ("Bà Lội" là tên người).
    [re(`${B}lội${E}`), 'nội', 'noi', 'familyLower'],
    // Teencode chat: chỉ đổi khi viết thường, không đứng sau tên viết hoa hay họ lót (Văn, Thị...).
    [re(`${B}j${E}`), 'gì', 'gi', 'lower'],
    [re(`${B}(mik|mk)${E}`), 'mình', 'minh', 'lower'],
    [re(`${B}ng${E}`), 'người', 'nguoi', 'lower'],
    [re(`${B}sn${E}`), 'sinh năm', 'sinh nam', 'lower'],
    [re(`${B}qh${E}`), 'quan hệ', 'quan he', 'lower'],
    [re(`${B}vs${E}`), 'với', 'voi', 'lower'],
    [re(`${B}nhiu${E}`), 'nhiêu', 'nhieu', 'lower'],
    // Xưng hô Nam/Trung Bộ -> từ chuẩn. Chỉ đổi khi viết thường, hoặc viết hoa đầu câu và theo sau là "tôi/của".
    [re(`${B}(tía|tia)${E}`), 'bố', 'bo', 'kin'],
    [re(`${B}(má|bầm)${E}`), 'mẹ', 'me', 'kin'],
    [re(`${B}u(?=\\s+(?:tôi|toi|tui|của|cua|mình|minh))`), 'mẹ', 'me', 'kin'],
    // "ông cố (nội/ngoại)", "bà cố" -> cụ ông/cụ bà. Chữ "cố" phải viết thường và có dấu (không dấu "co" lẫn với "cô").
    [re(`${B}(ông|bà)\\s+(cố)(?:\\s+(nội|ngoại))?${E}`), 'cụ $1 $3', null, 'ancestor'],
    // "ong/ba co noi/ngoai", "ong co toi/minh/cua" (không dấu) = cụ. Chỉ khi cả câu không dấu, viết thường và có từ đi sau
    // như trên, tránh nhầm với "bà cô" (em gái của ông/bà nội).
    [re(`${B}(ong|ba)\\s+co(?=\\s+(?:noi|ngoai)${E})`), 'cu', null, 'plainCu'],
    // "ba co toi/minh/cua" cố ý KHÔNG đổi: vừa là "bà cố" vừa là "bà cô" (em gái của ông nội), nên để
    // intentParserService.parseKinshipLookup coi là mơ hồ và hỏi lại. "ông cô" không phải xưng hô nên chắc chắn là "ông cố".
    [re(`${B}(ong)\\s+co(?=\\s+(?:toi|minh|cua)${E})`), 'cu $1', null, 'plainCu'],
    // Lỗi chính tả/phương ngữ trong câu hỏi ngày tháng, chức danh.
    [re(`${B}lăm(?=\\s+(?:nào|nao))`), 'năm', 'nam', 'lower'],
    [re(`${B}(ngày|năm|khi|lúc|tháng|đời)\\s+lào${E}`), '$1 nào', null, 'phrase'],
    [re(`${B}dỗ${E}`), 'giỗ', 'gio', 'lower'],
    [re(`${B}chưởng(?=\\s+(?:họ|chi|tộc))`), 'trưởng', null, 'phrase'],
    [re(`${B}mất\\s+giỗ${E}`), 'giỗ', null, 'phrase'],
    // Gõ mất chữ "s": "ap toi co su kien gi" = "sắp tới có sự kiện gì". Chỉ khi theo sau là "có/sẽ" (câu hỏi về sắp tới),
    // và 'lower' để không đụng tên người viết hoa.
    [re(`${B}ap\\s+(?:toi|tới)(?=\\s+(?:co|có|se|sẽ)${E})`), 'sắp tới', 'sap toi', 'lower'],
];

const INITIALS = [['l', 'n'], ['s', 'x'], ['ch', 'tr'], ['d', 'gi', 'r'], ['v', 'd']];
const FINALS = [['n', 'ng'], ['c', 't']];
const VOWELS = ['aáàảãạ', 'ăắằẳẵặ', 'âấầẩẫậ', 'eéèẻẽẹ', 'êếềểễệ', 'iíìỉĩị',
    'oóòỏõọ', 'ôốồổỗộ', 'ơớờởỡợ', 'uúùủũụ', 'ưứừửữự', 'yýỳỷỹỵ'];
const KEYBOARDS = [
    { tones: 'sfrxj', shapes: { ă: 'aw', â: 'aa', ê: 'ee', ô: 'oo', ơ: 'ow', ư: 'uw', đ: 'dd' } },
    { tones: '12345', shapes: { ă: 'a8', â: 'a6', ê: 'e6', ô: 'o6', ơ: 'o7', ư: 'u7', đ: 'd9' } },
];
module.exports = { ABBREVIATIONS, INITIALS, FINALS, VOWELS, KEYBOARDS };
