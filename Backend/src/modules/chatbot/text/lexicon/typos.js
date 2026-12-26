const B = '(?<![\\p{L}\\p{N}_])';
const E = '(?![\\p{L}\\p{N}_])';
const re = (source, flags = 'giu') => new RegExp(source, flags);

// [mẫu, dạng có dấu, dạng không dấu, kiểu bảo vệ]
//   'lower'  : chỉ đổi khi token viết thường và token đứng trước không viết hoa (không phải một phần tên người)
//   'family' : chỉ đổi "nôi" -> "nội" ngay sau ông/bà/họ
const ABBREVIATIONS = [
    [re(`${B}(?:a\\s*\\/\\s*c\\s*\\/\\s*e|a\\s+chị\\s+(?:e|em)|anh\\s+chị\\s+e)${E}`), 'anh chị em', 'anh chi em'],
    [re(`${B}a\\s*\\/\\s*e${E}`), 'anh em', 'anh em'],
    [re(`${B}c\\s*\\/\\s*e${E}`), 'chị em', 'chi em'],
    [re(`${B}dc${E}`), 'được', null, 'lower'],
    [re(`${B}bn${E}`), 'bao nhiêu', 'bao nhieu'],
    [re(`${B}ck${E}`), 'chồng', 'chong'],
    [re(`${B}vk${E}`), 'vợ', 'vo'],
    [re(`${B}e\\s+(gái|gai)${E}`), 'em $1'],
    [re(`${B}e\\s+(trai)${E}`), 'em $1'],
    [re(`${B}(ko|k0|hok)${E}`), 'không', 'khong', 'lower'],
    [re(`${B}(?:tui|(?<=(?:của|bố|mẹ|nội|ngoại|chú|bác|cô|dì|cậu|anh|chị|em|vợ|chồng|cháu)\\s)t)${E}`), 'tôi', 'toi', 'lower'], // "bố t", "của t"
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
    // "bu" (Bắc Bộ) là mẹ, "chế" (Tây Nam Bộ) là chị: chỉ khi ngay sau là "tôi/của" ("Chế Linh" là họ tên).
    [re(`${B}bu(?=\\s+(?:tôi|tui|của|mình)${E})`), 'mẹ', null, 'kin'],
    [re(`${B}chế(?=\\s+(?:tôi|tui|của|mình)${E})`), 'chị gái', null, 'kin'],
    // Miền Trung "là chi của" = "là gì của"; "là chi của họ/dòng họ" là chi nhánh.
    [re(`${B}là\\s+chi(?=\\s+(?:của|với)\\s+(?!(?:dòng |cả |gia )?(?:họ|tộc|phả)${E}))`), 'là gì', null, 'phrase'],
    // "ông nội và bà nội tôi", "bố và mẹ tôi": gộp về cụm đã có trong bảng xưng hô (trước đây hiểu là tên một người).
    [re(`${B}ông (nội|ngoại) (?:và|với) bà \\1(?=\\s+(?:tôi|mình|tui|của)${E})`), 'ông bà $1', null, 'kin'],
    [re(`${B}(bố|cha|ba) (?:và|với) (mẹ|má)(?=\\s+(?:tôi|mình|tui|của)${E})`), '$1 $2', null, 'kin'],
    // Cách nói khác của câu đã hiểu được (cả câu, chỉ câu có dấu): đổi về dạng quen thuộc cho các parser sẵn có.
    [re(`^(?:họ và tên|họ tên)(?: đầy đủ)?(?: của)? (.+? (?:tôi|mình))(?: là gì)?(?=\\s*[?.!]*$)`, 'iu'), '$1 tên là gì', null, 'sentence'],
    [re(`^(?:tôi|mình) tên (?:là )?gì(?=\\s*[?.!]*$)`, 'iu'), 'tôi là ai', null, 'sentence'],
    [re(`^(.+?) là ai trong (?:dòng )?họ(?: mình| ta)?(?=\\s*[?.!]*$)`, 'iu'), '$1 là ai', null, 'sentence'],
    [re(`^(?:hãy )?kể(?: cho (?:tôi|mình|tui) nghe)? về (?:cuộc đời (?:của )?)?(?!dòng|họ|gia|lịch|sự|kỷ|ngày|giỗ|phong)(.+?)(?=\\s*[?.!]*$)`, 'iu'), '$1 là ai', null, 'sentence'],
    [re(`^(?:mấy|các) (?:đứa )?(em|anh|chị|con|cháu) (?:của )?(tôi|mình)(?: tên (?:là )?gì| là ai| là những ai)(?=\\s*[?.!]*$)`, 'iu'), '$1 của $2 là ai', null, 'sentence'],
    [re(`^(?:(?:nhà|gia đình) (?:tôi|mình) có (?:bao nhiêu|mấy) (?:người )?anh (?:chị )?em|anh (?:chị )?em trong (?:nhà|gia đình) (?:tôi|mình)(?: gồm)?(?: có)?(?: những)? ai)(?=\\s*[?.!]*$)`, 'iu'), 'anh chị em của tôi gồm những ai', null, 'sentence'],
    [re(`^(.+?) (?:và|với) (.+?),? ai (?:sinh|ra đời) trước(?: ai)?(?=\\s*[?.!]*$)`, 'iu'), 'ai lớn tuổi hơn, $1 hay $2', null, 'sentence'],
    // "Ông Hòa có bao nhiêu cháu?", "Bố tôi có mấy anh chị em?" -> hỏi danh sách theo cách gọi (người hỏi là "tôi" thì để
    // parser xưng hô sẵn có lo). Cả câu, chỉ câu có dấu.
    [re(`^(?!(?:tôi|mình|tui)\\s)(.+?) có (?:tất cả |tổng cộng |cả thảy )?(?:bao nhiêu|mấy) (?:người )?(anh chị em|anh em|chị em|con dâu|con rể|cháu|chắt)((?: (?:ruột|họ|nội|ngoại|trai|gái))?)(?=\\s*[?.!]*$)`, 'iu'), '$2$3 của $1 gồm những ai', null, 'sentence'],
    // "bác cả nhà tôi" = "bác cả của tôi" ("ông nhà tôi", "bà nhà tôi" là chồng, vợ nên không nhận).
    [re(`(?<=${B}(?:bác|chú|cô|cậu|dì|mợ|thím|dượng|(?:ông|bà|cụ) (?:nội|ngoại))(?: (?:cả|hai|ba|tư|năm|sáu|bảy|út|trưởng))? )nhà(?=\\s+(?:tôi|mình|tui)${E})`), 'của', null, 'lower'],
    [re(`${B}(?:già|giá|giả)(?=\\s+phả${E})`), 'gia', null, 'lower'],
    [re(`${B}[Ôô]ng xã(?=\\s+(?:của|\\p{Lu}|tôi|mình|tui))`, 'gu'), 'chồng', null, 'sentence'],
    [re(`${B}[Bb]à xã(?=\\s+(?:của|\\p{Lu}|tôi|mình|tui))`, 'gu'), 'vợ', null, 'sentence'],
    [re(`${B}([bcghklmnpqrstvx])\\1(?=[aeiouyàáảãạăâèéẻẽẹêìíỉĩịòóỏõọôơùúủũụưỳýỷỹỵ])`), '$1', '$1', 'phrase'], // "ccó"
    [re(`${B}tôii+${E}`), 'tôi', null, 'lower'],
    [re(`${B}xinh(?=\\s+(?:năm|ngày|tháng)${E})`), 'sinh', null, 'phrase'],
    // "đời thứ sáu" -> "đời thứ 6": các parser đếm và xếp hạng theo đời chỉ đọc chữ số.
    ...['nhất', 'hai', 'ba', '(?:tư|bốn)', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'].map((word, index) => [re(`(?<=${B}(?:đời|thế hệ) thứ )${word}${E}`), String(index + 1), null, 'phrase']),
    // Gõ thừa dấu ở chữ "ai" cuối câu ("là ái"); tên người viết hoa ("là Ái") giữ nguyên.
    [re(`${B}là\\s+(?:ái|ải|aii+)(?=\\s*[?.!]*$)`), 'là ai', null, 'phrase'],
    // "ma" không dấu ngay trước "toi/tui/minh" ("ma toi la ai", "em re cua ma toi"): má/mạ đều là mẹ, không còn nghĩa khác.
    [re(`${B}ma(?=\\s+(?:toi|tui|minh)${E})`), 'mẹ', 'me', 'lower'],
    // "ông cố (nội/ngoại)", "bà cố" -> cụ ông/cụ bà. Chữ "cố" phải viết thường và có dấu (không dấu "co" lẫn với "cô").
    [re(`${B}(ông|bà)\\s+(cố)(?:\\s+(nội|ngoại))?${E}`), 'cụ $1 $3', null, 'ancestor'],
    // "ong/ba co noi/ngoai", "ong co toi/minh/cua" (không dấu) = cụ. Chỉ khi cả câu không dấu, viết thường và có từ đi sau
    // như trên, tránh nhầm với "bà cô" (em gái của ông/bà nội).
    [re(`${B}(ong|ba)\\s+co(?=\\s+(?:noi|ngoai)${E})`), 'cu $1', null, 'plainCu'],
    // "ba co toi/minh/cua" cố ý KHÔNG đổi: vừa là "bà cố" vừa là "bà cô" (em gái của ông nội), nên để
    // intentParserService.parseKinshipLookup coi là mơ hồ và hỏi lại. "ông cô" không phải xưng hô nên chắc chắn là "ông cố".
    [re(`${B}(ong)\\s+co(?=\\s+(?:toi|minh|cua)${E})`), 'cu $1', null, 'plainCu'],
    // Lỗi chính tả/phương ngữ trong câu hỏi ngày tháng, chức danh.
    [re(`${B}lăm(?=\\s+(?:nào|nao))`), 'năm', 'nam', 'lower'],
    [re(`${B}(ngày|năm|khi|lúc|tháng|đời)\\s+lào${E}`), '$1 nào', null, 'phrase'],
    [re(`${B}dỗ${E}`), 'giỗ', 'gio', 'lower'],
    [re(`${B}chưởng(?=\\s+(?:họ|chi|tộc))`), 'trưởng', null, 'phrase'],
    [re(`${B}mất\\s+giỗ${E}`), 'giỗ', null, 'phrase'],
    // Miền Trung "chi" = "gì" ở cuối câu hỏi: "gọi tôi là chi?", "tên chi rứa?". Chỉ khi chữ đứng trước có dấu (câu không
    // dấu "la chi" còn có thể là "là chị" nên để nguyên); "chi họ", "chi trưởng" không ở cuối câu nên không bị đổi.
    [re(`${B}(là|bằng|tên)\\s+chi(?:\\s+(?:rứa|rứa rứa|vậy|hả|ạ))?(?=\\s*[?.!]*$)`), '$1 gì', null, 'phrase'],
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
