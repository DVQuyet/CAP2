// Nhóm "Phương ngữ" cho bộ đo có dấu (L12). Dòng họ: datasetAccent.js, người hỏi Trần Văn Minh.
// Cha = Trần Văn Hùng, mẹ = Phạm Thị Hòa, cô = Trần Thị Út, ông = Trần Văn Hưng / Phạm Văn Dũng,
// bà = Nguyễn Thị Hoa / Vũ Thị Sáu, cậu = Phạm Văn Cường, mợ = Lý Thị Mơ.
const DIALECT = 'Phương ngữ';
const FATHER = /Trần Văn Hùng/;
const MOTHER = /Phạm Thị Hòa/;
const NOT_PARENT = /Nguyễn Thị Hoa|Vũ Thị Sáu|Trần Văn Hưng/;
const ASK_AGAIN = /Bạn muốn hỏi/;
const INTENTS = 'Ý định có dấu';
const RELATION_ANSWER = /là cha của bạn|là mẹ của bạn|là ông nội của bạn|bạn →/;

module.exports = [
    // Miền Nam
    [DIALECT, 'Tía tôi là ai?', FATHER, 'Nam: tía = cha', NOT_PARENT],
    [DIALECT, 'Má tôi là ai?', MOTHER, 'Nam: má = mẹ', NOT_PARENT],
    [DIALECT, 'Ba má tôi là ai?', /Trần Văn Hùng[\s\S]*Phạm Thị Hòa/, 'Nam: ba má = cha mẹ', NOT_PARENT],
    [DIALECT, 'Tía má tôi là ai?', /Trần Văn Hùng[\s\S]*Phạm Thị Hòa/, 'Nam: tía má = cha mẹ', NOT_PARENT],
    [DIALECT, 'Tía tôi sinh năm nào?', /Trần Văn Hùng sinh ngày 06\/06\/1958/, 'tía = cha', NOT_PARENT],
    [DIALECT, 'Mạ tôi quê ở đâu?', /Quê quán của Phạm Thị Hòa/, 'mạ = mẹ', NOT_PARENT],
    // Miền Trung
    [DIALECT, 'Bọ tôi là ai?', FATHER, 'Trung: bọ = cha', NOT_PARENT],
    [DIALECT, 'Mạ tôi là ai?', MOTHER, 'Trung: mạ = mẹ', NOT_PARENT],
    [DIALECT, 'Bọ mạ tôi là ai?', /Trần Văn Hùng[\s\S]*Phạm Thị Hòa/, 'Trung: bọ mạ = cha mẹ', NOT_PARENT],
    [DIALECT, 'O tôi là ai?', /Trần Thị Út/, 'Trung: o = cô', /Trần Văn Cả|Lê Thị Lễ/],
    [DIALECT, 'Mệ tôi là ai?', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'Trung: mệ = bà', /Phạm Thị Hòa/],
    [DIALECT, 'Ôn tôi là ai?', /Trần Văn Hưng[\s\S]*Phạm Văn Dũng/, 'Trung: ôn = ông', /Trần Văn Hùng/],
    // Miền Bắc
    [DIALECT, 'Bố tôi là ai?', FATHER, 'Bắc: bố = cha', NOT_PARENT],
    [DIALECT, 'Thầy tôi là ai?', FATHER, 'Bắc cũ: thầy = cha', NOT_PARENT],
    [DIALECT, 'U tôi là ai?', MOTHER, 'Bắc: u = mẹ', NOT_PARENT],
    [DIALECT, 'Bầm tôi là ai?', MOTHER, 'Bắc: bầm = mẹ', NOT_PARENT],
    [DIALECT, 'Thầy u tôi là ai?', /Trần Văn Hùng[\s\S]*Phạm Thị Hòa/, 'Bắc: thầy u = cha mẹ', NOT_PARENT],
    // Từ khác nghĩa theo vùng (regionalSenses.js): dòng họ ghi rõ vùng thì theo vùng, chưa rõ thì hỏi lại một lần rồi nhớ.
    [DIALECT, 'Mợ tôi tên gì?', /Lý Thị Mơ/, 'dòng họ miền Nam: mợ = vợ của cậu', ASK_AGAIN, 'accentSouth'],
    [DIALECT, 'Mợ tôi tên gì?', /"mợ" \(Lý Thị Mơ\) hay "mẹ" \(Phạm Thị Hòa\)/, 'chưa rõ vùng: hỏi lại', /mợ của bạn là/, 'accent', 'mo-hoi-lai'],
    [DIALECT, '1', /mợ của bạn là: Lý Thị Mơ/, 'chọn 1 -> trả lời câu gốc', ASK_AGAIN, 'accent', 'mo-hoi-lai'],
    [DIALECT, 'Mợ tôi là ai?', /Lý Thị Mơ/, 'đã chọn: không hỏi lại', ASK_AGAIN, 'accent', 'mo-hoi-lai'],
    [DIALECT, 'Mợ tôi tên gì?', ASK_AGAIN, 'miền Bắc dùng cả hai nghĩa: hỏi lại', /mợ của bạn là/, 'accentNorth'],
    [DIALECT, 'Mợ ba tôi là ai?', /Lý Thị Mơ/, 'có thứ bậc: chỉ là vợ của cậu', ASK_AGAIN],
    [DIALECT, 'Mợ tôi là ai?', /Tôi hiểu "mợ" là mẹ[\s\S]*Võ Thị Lài/, 'chưa rõ vùng, không có mợ: trả lời theo mẹ, nói rõ cách hiểu', ASK_AGAIN, 'le'],
    [DIALECT, 'anh hai của tôi là ai', /Cách gọi "anh hai" khác nhau theo vùng/, 'chưa rõ vùng: hỏi lại', /anh hai của bạn/, 'le'],
    [DIALECT, 'anh hai của tôi là ai', /anh hai của bạn \(anh trai\) là: Lê Văn Hiếu\./, 'miền Nam: hai = con thứ 1', /Cách gọi|Hưng/, 'leSouth'],
    [DIALECT, 'anh hai của tôi là ai', /anh hai của bạn \(anh trai\) là: Lê Văn Hưng\./, 'miền Bắc: hai = con thứ 2', /Cách gọi|Hiếu/, 'leNorth'],
    // "chị hai" (biến thể leSisters: người hỏi Lê Thị Na, chị ruột 1 Lan, 2 Liên).
    [DIALECT, 'chị hai của tôi là ai', /Cách gọi "chị hai" khác nhau theo vùng[\s\S]*Lê Thị Lan[\s\S]*Lê Thị Liên/, 'chưa rõ vùng: hỏi lại', /chị hai của bạn/, 'leSisters'],
    [DIALECT, 'chị hai của tôi là ai', /chị hai của bạn \(chị gái\) là: Lê Thị Lan\./, 'miền Nam: hai = con thứ 1', /Cách gọi|Liên/, 'leSistersSouth'],
    [DIALECT, 'chị hai của tôi là ai', /chị hai của bạn \(chị gái\) là: Lê Thị Liên\./, 'miền Bắc: hai = con thứ 2', /Cách gọi|Lan/, 'leSistersNorth'],
    [DIALECT, 'anh ba của tôi là ai', /Tôi hiểu "anh ba" theo cách đếm miền Nam \(con thứ 2\)[\s\S]*Lê Văn Hưng/, 'chưa rõ vùng, chỉ cách đếm Nam có người: nói rõ', ASK_AGAIN, 'le'],
    [DIALECT, 'anh ba tôi sinh năm nào', /Tôi hiểu "anh ba"[\s\S]*Lê Văn Hưng sinh ngày/, 'nhánh thông tin người cũng nói rõ', ASK_AGAIN, 'le'],
    [DIALECT, 'anh ba của tôi là ai', /anh ba của bạn \(anh trai\) là: Lê Văn Hưng/, 'miền Nam ghi rõ: không cần nói', /Tôi hiểu/, 'leSouth'],
    [DIALECT, 'chú năm tên gì', /chú năm của bạn là: Lê Văn Sơn/, 'dòng họ miền Nam: năm = con thứ 4', /Cách gọi|Út/, 'leSouth'],
    [DIALECT, 'chú năm tên gì', /chú năm của bạn là: Lê Văn Út/, 'dòng họ miền Bắc: năm = con thứ 5', /Cách gọi|Sơn/, 'leNorth'],
    [DIALECT, 'chú năm tên gì', /Cách gọi "chú năm" khác nhau theo vùng/, 'miền Trung dùng cả hai cách đếm: hỏi lại', /chú năm của bạn là/, 'leCentral'],
    // Không dấu nhiều cách hiểu: phải hỏi lại, không đoán.
    [DIALECT, 'ba toi la ai', ASK_AGAIN, 'ba/bà: hỏi lại', /^(?![\s\S]*Bạn muốn hỏi)/],
    [DIALECT, 'ba toi sinh nam nao', /Bạn muốn hỏi "cha" \(Trần Văn Hùng\) hay "bà"/, 'ba/bà ở nhánh thông tin người: hỏi lại', /sinh ngày|Có 3 người/],
    [DIALECT, 'ba cua toi que o dau', /Bạn muốn hỏi "cha"/, 'ba/bà ở nhánh thông tin người: hỏi lại', /Quê quán|Có 3 người/],
    [DIALECT, 'ba toi sinh nam nao', /Bạn muốn hỏi "cha"/, 'hỏi lại có câu chờ', /sinh ngày/, 'accent', 'ba-sinh'],
    [DIALECT, 'cha', /Trần Văn Hùng sinh ngày 06\/06\/1958/, 'chọn "cha" -> trả lời câu năm sinh', ASK_AGAIN, 'accent', 'ba-sinh'],
    [DIALECT, 'ba toi que o dau', /Quê quán của Trần Văn Hùng/, 'đã chọn cha trong hội thoại: không hỏi lại', ASK_AGAIN, 'accent', 'ba-sinh'],
    [DIALECT, 'ba cua toi que o dau', ASK_AGAIN, 'hỏi lại có câu chờ', /Quê quán/, 'accent', 'ba-que'],
    [DIALECT, '2', /Nguyễn Thị Hoa[\s\S]*Vũ Thị Sáu/, 'chọn 2 (bà) -> trả lời quê của bà', /Bạn muốn hỏi|Trần Văn Hùng/, 'accent', 'ba-que'],
    // "X của tôi" + trường thông tin: hỏi năm sinh/quê, không trả lời quan hệ (giống "Bố tôi sinh năm nào?").
    [INTENTS, 'Bố của tôi sinh năm nào?', /Trần Văn Hùng sinh ngày 06\/06\/1958/, 'có "của"', RELATION_ANSWER],
    [INTENTS, 'Ba của tôi sinh năm nào?', /Trần Văn Hùng sinh ngày 06\/06\/1958/, 'có "của"', RELATION_ANSWER],
    [INTENTS, 'Mẹ của tôi quê ở đâu?', /Quê quán của Phạm Thị Hòa/, 'có "của"', RELATION_ANSWER],
    // Cờ tắt: parser cũ bỏ dấu ("bà tôi" thành cha, "cố tôi" thành cô); câu có dấu phải theo đúng cách gọi.
    [INTENTS, 'Bà tôi sinh năm nào?', /Nguyễn Thị Hoa sinh ngày[\s\S]*Vũ Thị Sáu sinh ngày/, 'bà, không phải ba', /Trần Văn Hùng/],
    [INTENTS, 'Cố tôi sinh năm nào?', /Trần Văn Cả sinh năm 1900/, 'cố, không phải cô', /Trần Thị Út/],
    [INTENTS, 'Ông nội của tôi sinh năm nào?', /Trần Văn Hưng sinh ngày 03\/03\/1930/, 'có "của"', RELATION_ANSWER],
    // Miền Trung: "chi" = "gì" cuối câu hỏi (trước đây bị sửa thành "chị"); mệ nội, ôn ngoại.
    [DIALECT, 'Trần Văn Hưng gọi tôi là chi?', /Trần Văn Hưng \(ông nội của bạn\) gọi bạn là cháu nội/, 'Trung: là chi = là gì', /chị/],
    [DIALECT, 'Ôn nội gọi tôi là chi rứa?', /Trần Văn Hưng \(ông nội của bạn\) gọi bạn là cháu nội/, 'Trung: ôn nội, rứa', /chị/],
    [DIALECT, 'Mệ nội tôi tên chi?', /bà nội của bạn là: Nguyễn Thị Hoa/, 'Trung: mệ nội, tên chi', /Vũ Thị Sáu|chị/],
    [DIALECT, 'Mệ ngoại tôi sinh năm nào?', /Vũ Thị Sáu sinh ngày/, 'Trung: mệ ngoại', /Nguyễn Thị Hoa/],
];
