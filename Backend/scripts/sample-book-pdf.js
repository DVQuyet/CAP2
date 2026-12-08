// Sinh PDF mẫu "Sổ gia phả" từ dữ liệu giả (không cần DB): node scripts/sample-book-pdf.js <file.pdf> [soNguoi=40]
const fs = require('fs');
const path = require('path');
const { buildBookModel } = require('../src/modules/genealogy/bookPdf.model');
const { renderBookPdf } = require('../src/modules/genealogy/bookPdf.render');

const target = process.argv[2];
const count = Number(process.argv[3]) || 40;
if (!target) {
    console.error('Cách dùng: node scripts/sample-book-pdf.js <file.pdf> [soNguoi]');
    process.exit(1);
}

const surnames = ['Đinh', 'Nguyễn', 'Lê', 'Trần', 'Phạm'];
const middles = ['Văn', 'Thị', 'Hữu', 'Ngọc', 'Quang'];
const givens = ['Ánh', 'Bảo', 'Cường', 'Dũng', 'Hạnh', 'Khuê', 'Lịch', 'Mỹ', 'Phượng', 'Quyền', 'Sơn', 'Thủy', 'Uyên', 'Việt', 'Yến'];
const people = [];
const families = [];
const kids = [];
for (let i = 1; i <= count; i += 1) {
    const female = i % 2 === 0;
    people.push({
        id: i,
        display_name: `${surnames[i % 5]} ${female ? 'Thị' : middles[i % 5]} ${givens[i % givens.length]}`,
        gender: female ? 2 : 1,
        generation: 1 + Math.floor(Math.log2(i)),
        birth_date: `${1900 + (i % 100)}-0${1 + (i % 9)}-1${i % 9}`,
        birth_date_precision: ['exact', 'year', 'month', 'approximate', 'unknown'][i % 5],
        death_date: i % 3 === 0 ? `${1960 + (i % 60)}-06-20` : null,
        death_date_precision: 'year',
        is_living: i % 3 === 0 ? 0 : 1,
        death_anniversary_lunar: i % 3 === 0 ? '07-15' : null,
    });
    if (i > 2) { families.push({ id: i, father_id: Math.floor(i / 2), mother_id: null }); kids.push({ family_id: i, person_id: i }); }
}
const model = buildBookModel({ clanName: 'Họ Đinh Làng Cổ (dữ liệu mẫu)', people, families, children: kids }, { lang: process.argv[4] === 'en' ? 'en' : 'vi' });
const out = fs.createWriteStream(path.resolve(target));
renderBookPdf(model, out).then(() => console.log(`Đã ghi ${path.resolve(target)} (${fs.statSync(target).size} byte, ${model.stats.people} người)`));
