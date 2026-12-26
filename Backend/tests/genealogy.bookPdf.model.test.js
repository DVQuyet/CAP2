process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const test = require('node:test');
const assert = require('assert');
const { Writable } = require('stream');
const fontkit = require('fontkit');
const model = require('../src/modules/genealogy/bookPdf.model');
const { renderBookPdf, FONT_REGULAR, FONT_BOLD } = require('../src/modules/genealogy/bookPdf.render');

const people = [
    { id: 1, display_name: 'Đinh Văn Ba', gender: 1, generation: 1, birth_date: '1940-11-15', birth_date_precision: 'exact', death_date: '1999-01-01', death_date_precision: 'year', is_living: 0, death_anniversary_lunar: '03-07' },
    { id: 2, display_name: 'Lê Thị Hoa', gender: 2, generation: 1, birth_date: '1945-01-01', birth_date_precision: 'approximate', is_living: 0 },
    { id: 3, display_name: 'Đinh Văn Con', gender: 1, generation: 2, birth_date: '1970-05-05', birth_date_precision: 'month', is_living: 1 },
    { id: 4, display_name: 'Đinh Thị Ngọc Ánh', gender: 2, generation: 3, birth_date: '2001-02-03', birth_date_precision: 'unknown', is_living: 1 },
];
const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 3, mother_id: null }];
const children = [{ family_id: 10, person_id: 3 }, { family_id: 11, person_id: 4 }];
const NOW = new Date(2026, 11, 2);

const build = (filters = {}) => model.buildBookModel({ clanName: 'Họ Đinh', people, families, children }, filters, NOW);
const sink = () => {
    const chunks = [];
    const w = new Writable({ write(chunk, _enc, cb) { chunks.push(chunk); cb(); } });
    w.chunks = chunks;
    return w;
};

test('ngày theo độ chính xác và giỗ âm lịch', () => {
    assert.strictEqual(model.formatPartialDate('1940-11-15', 'exact'), '15/11/1940');
    assert.strictEqual(model.formatPartialDate('1940-11-15', 'year'), '1940');
    assert.strictEqual(model.formatPartialDate('1940-11-15', 'month'), '11/1940');
    assert.strictEqual(model.formatPartialDate('1940-11-15', 'approximate'), '~1940');
    assert.strictEqual(model.formatPartialDate('1940-11-15', 'unknown'), '');
    assert.strictEqual(model.formatPartialDate(new Date(1940, 10, 15), 'exact'), '15/11/1940');
    assert.strictEqual(model.formatPartialDate(null), '');
    assert.strictEqual(model.formatAnniversary('03-07'), '07/03');
});

test('buildBookModel: gom theo đời, vợ/chồng, cha mẹ, con, thống kê', () => {
    const m = build();
    assert.deepStrictEqual(m.generations.map((g) => g.generation), [1, 2, 3]);
    assert.deepStrictEqual(m.stats, { people: 4, generations: 3, living: 2, deceased: 2 });
    const ba = m.generations[0].people.find((p) => p.id === 1);
    assert.deepStrictEqual(ba.spouses, ['Lê Thị Hoa']);
    assert.deepStrictEqual(ba.children, ['Đinh Văn Con']);
    assert.strictEqual(ba.birth, '15/11/1940');
    assert.strictEqual(ba.death, '1999');
    assert.strictEqual(m.generations[1].people[0].birth, '05/1970');
    assert.strictEqual(m.generations[2].people[0].birth, '');
    assert.deepStrictEqual(m.generations[2].people[0].parents, ['Đinh Văn Con']);
    assert.strictEqual(m.generatedOn, '02/12/2026');
});

test('bộ lọc: đời, chỉ người còn sống, nhánh', () => {
    assert.deepStrictEqual(build({ generationFrom: 2 }).generations.map((g) => g.generation), [2, 3]);
    assert.deepStrictEqual(build({ generationTo: 1 }).generations.map((g) => g.generation), [1]);
    assert.deepStrictEqual(build({ generationFrom: 2, generationTo: 2 }).generations.map((g) => g.generation), [2]);
    const living = build({ livingOnly: true });
    assert.strictEqual(living.stats.people, 2);
    assert.ok(living.generations.every((g) => g.people.every((p) => p.status === 'living')));
    const branch = build({ rootId: 3 });
    assert.deepStrictEqual(branch.generations.flatMap((g) => g.people.map((p) => p.id)).sort(), [3, 4]);
    assert.strictEqual(build({ generationFrom: 9 }).generations.length, 0);
});

test('parseBookFilters: hợp lệ, lỗi, ngôn ngữ', () => {
    assert.deepStrictEqual(model.parseBookFilters({}).filters, { generationFrom: null, generationTo: null, rootId: null, livingOnly: false, lang: 'vi' });
    const ok = model.parseBookFilters({ generation_from: '2', generation_to: '5', root_id: '12', living_only: 'true', lang: 'en' }).filters;
    assert.deepStrictEqual(ok, { generationFrom: 2, generationTo: 5, rootId: 12, livingOnly: true, lang: 'en' });
    const bads = [{ generation_from: 'x' }, { generation_from: '0' }, { generation_to: '-1' }, { root_id: '1; DROP' }, { generation_from: '5', generation_to: '2' }, { generation_to: '1000' }];
    bads.forEach((bad) => assert.ok(model.parseBookFilters(bad).error, JSON.stringify(bad)));
    assert.strictEqual(model.parseBookFilters({ lang: 'fr' }).filters.lang, 'vi');
});

test('font nhúng có đủ glyph cho mọi chữ trong sổ (cả vi và en)', () => {
    for (const lang of ['vi', 'en']) {
        const text = model.collectBookText(build({ lang }));
        for (const file of [FONT_REGULAR, FONT_BOLD]) {
            const font = fontkit.openSync(file);
            const missing = [...new Set(Array.from(text))].filter((ch) => ch.trim() && !font.hasGlyphForCodePoint(ch.codePointAt(0)));
            assert.deepStrictEqual(missing, [], `thiếu glyph trong ${file}`);
        }
    }
});

test('renderBookPdf: PDF hợp lệ, nhúng font Noto Sans, chữ có dấu nằm trong bảng ToUnicode', async () => {
    const out = sink();
    await renderBookPdf(build(), out, { compress: false });
    const buf = Buffer.concat(out.chunks);
    const text = buf.toString('latin1');
    assert.strictEqual(buf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(/\/FontFile2/.test(text), 'phải nhúng font TrueType');
    assert.ok(/NotoSans-Regular/.test(text) && /NotoSans-Bold/.test(text));
    assert.ok(/%%EOF\s*$/.test(text));
    const cmaps = (text.match(/beginbf(?:char|range)[\s\S]*?endbf(?:char|range)/g) || []).join(' ').toLowerCase();
    const mapped = new Set(cmaps.match(/<[0-9a-f]{4}>/g));
    for (const cp of ['0110', '1ecd', '00c1', '1ee5']) assert.ok(mapped.has(`<${cp}>`), `thiếu U+${cp} (Đ, ọ, Á, ụ)`);
    assert.ok((text.match(/\/Type \/Page\b/g) || []).length >= 4, 'bìa + mục lục + 3 đời');
});

test('renderBookPdf: không có ai khớp bộ lọc vẫn ra PDF hợp lệ', async () => {
    const out = sink();
    await renderBookPdf(build({ generationFrom: 9 }), out);
    assert.strictEqual(Buffer.concat(out.chunks).subarray(0, 5).toString(), '%PDF-');
});

// Đo thời gian CPU của tiến trình, không đo đồng hồ treo tường: máy đang tải nặng thì chờ lâu gấp nhiều lần nhưng CPU dùng gần như không đổi.
async function exportCpuMs(count) {
    const many = [];
    const fams = [];
    const kids = [];
    for (let i = 1; i <= count; i += 1) {
        many.push({ id: i, display_name: `Nguyễn Văn Số ${i}`, gender: i % 2 ? 1 : 2, generation: 1 + (i % 12), birth_date: '1950-01-01', birth_date_precision: 'year', is_living: i % 3 ? 1 : 0 });
        if (i > 2) { fams.push({ id: i, father_id: i - 2, mother_id: null }); kids.push({ family_id: i, person_id: i }); }
    }
    const before = process.cpuUsage();
    const m = model.buildBookModel({ clanName: 'Họ lớn', people: many, families: fams, children: kids }, {}, NOW);
    await renderBookPdf(m, sink());
    const { user, system } = process.cpuUsage(before);
    assert.strictEqual(m.stats.people, count);
    return (user + system) / 1000;
}

test('hiệu năng: dòng họ 5.000 người xuất trong thời gian hợp lý', async (t) => {
    await exportCpuMs(200); // khởi động: nạp font, biên dịch mã
    const small = await exportCpuMs(1000);
    const large = await exportCpuMs(5000);
    t.diagnostic(`CPU: 1.000 người ${Math.round(small)}ms, 5.000 người ${Math.round(large)}ms`);
    // Gấp 5 số người: tuyến tính khoảng 5 lần, tăng theo bình phương sẽ là 25 lần.
    assert.ok(large < small * 15, `thời gian tăng nhanh hơn số người: ${Math.round(small)}ms -> ${Math.round(large)}ms`);
    assert.ok(large < 20000, `quá chậm: ${Math.round(large)}ms CPU`);
});
