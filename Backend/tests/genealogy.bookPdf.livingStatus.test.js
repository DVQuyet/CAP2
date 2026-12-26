// Sổ gia phả PDF: còn sống / đã mất / chưa rõ theo cùng quy tắc với Frontend/src/shared/utils/livingStatus.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/modules/genealogy/bookPdf.model');

const NOW = new Date(2026, 11, 26);
const base = { gender: 1, generation: 1, birth_date: '1950-01-01', birth_date_precision: 'year' };
const people = [
    { ...base, id: 1, display_name: 'Có ngày mất, cờ còn sống', death_date: '2001-05-06', is_living: 1 },
    { ...base, id: 2, display_name: 'Có ngày mất, cờ trống', death_date: '2001-05-06', is_living: null },
    { ...base, id: 3, display_name: 'Không ngày mất, cờ đã mất', is_living: 0 },
    { ...base, id: 4, display_name: 'Không ngày mất, cờ còn sống', is_living: 1 },
    { ...base, id: 5, display_name: 'Không ngày mất, cờ trống', is_living: null },
    { ...base, id: 6, display_name: 'Không ngày mất, không có cờ' },
    { ...base, id: 7, display_name: 'Không ngày mất, cờ chuỗi rỗng', is_living: '' },
];
const build = (filters = {}) => model.buildBookModel({ clanName: 'Họ Thử', people, families: [], children: [] }, filters, NOW);
const byId = (m) => new Map(m.generations.flatMap((g) => g.people).map((p) => [p.id, p]));

test('có ngày mất thì là đã mất dù is_living ghi 1, và sổ vẫn in ngày mất', () => {
    const person = byId(build()).get(1);
    assert.equal(person.status, 'deceased');
    assert.equal(person.death, '06/05/2001');
    assert.equal(byId(build()).get(2).status, 'deceased');
});

test('không có ngày mất thì theo is_living; bỏ trống là chưa rõ, không mặc định đã mất hay còn sống', () => {
    const map = byId(build());
    assert.deepEqual([3, 4, 5, 6, 7].map((id) => map.get(id).status), ['deceased', 'living', 'unknown', 'unknown', 'unknown']);
});

test('thống kê và lọc "chỉ người còn sống" theo đúng quy tắc đó', () => {
    const all = build();
    assert.deepEqual([all.stats.people, all.stats.living, all.stats.deceased], [7, 1, 3]);
    const living = build({ livingOnly: true });
    assert.deepEqual([...byId(living).keys()], [4]);
});

test('dòng chữ in ra: người có ngày mất nhưng cờ còn sống không bị ghi "còn sống"; người chưa rõ ghi chưa rõ', () => {
    const labels = model.pickLabels('vi');
    const map = byId(build());
    const text = (id) => model.personLines(map.get(id), labels).map((line) => line.text).join('\n');
    assert.ok(text(1).includes('06/05/2001'));
    assert.ok(!text(1).includes(`${labels.died}: ${labels.living}`));
    assert.ok(text(4).includes(`${labels.died}: ${labels.living}`));
    assert.ok(text(5).includes(`${labels.died}: ${labels.unknown}`));
    assert.ok(text(3).includes(`${labels.died}: ${labels.deceasedNoDate}`));
});
