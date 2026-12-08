// Nhóm "Phương ngữ" cho bộ đo có dấu (L12). Dòng họ: datasetAccent.js, người hỏi Trần Văn Minh.
// Cha = Trần Văn Hùng, mẹ = Phạm Thị Hòa, cô = Trần Thị Út, ông = Trần Văn Hưng / Phạm Văn Dũng,
// bà = Nguyễn Thị Hoa / Vũ Thị Sáu, cậu = Phạm Văn Cường, mợ = Lý Thị Mơ.
const DIALECT = 'Phương ngữ';
const FATHER = /Trần Văn Hùng/;
const MOTHER = /Phạm Thị Hòa/;
const NOT_PARENT = /Nguyễn Thị Hoa|Vũ Thị Sáu|Trần Văn Hưng/;
const ASK_AGAIN = /Bạn muốn hỏi/;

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
    [DIALECT, 'Mợ tôi tên gì?', /Lý Thị Mơ/, 'mợ = vợ của cậu', ASK_AGAIN],
    // Không dấu nhiều cách hiểu: phải hỏi lại, không đoán.
    [DIALECT, 'ba toi la ai', ASK_AGAIN, 'ba/bà: hỏi lại', /^(?![\s\S]*Bạn muốn hỏi)/],
];
