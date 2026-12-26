// Năm âm lịch khi gia phả chỉ ghi tháng sinh: kết luận khi cả tháng nằm một bên Tết, không thì nói rõ là chưa chắc.
const test = require('node:test');
const assert = require('node:assert/strict');
const { solarIsoToLunar } = require('../src/modules/calendar/lunarConversion');
const { lunarBirthYear } = require('../src/modules/chatbot/lunarBirthYear');
const { DATASET, askProfile } = require('./helpers.profileClan');

const born = (birth_date, birth_date_precision = 'month') => ({ birth_date, birth_date_precision });

test('mốc Tết Việt Nam đã biết: ngày Tết thuộc năm mới, ngày hôm trước thuộc năm cũ', () => {
    for (const tet of ['1968-01-29', '1975-02-11', '1984-02-02', '1985-01-21', '2000-02-05', '2007-02-17', '2025-01-29', '2026-02-17']) {
        const year = Number(tet.slice(0, 4));
        const eve = new Date(Date.parse(`${tet}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
        assert.equal(lunarBirthYear(born(tet, 'exact'), solarIsoToLunar), year, tet);
        assert.equal(lunarBirthYear(born(eve, 'exact'), solarIsoToLunar), year - 1, eve);
    }
});

test('chỉ biết tháng: chắc chắn thì trả năm âm lịch, tháng có Tết hoặc chỉ biết năm thì null', () => {
    const cases = [['1984-01-01', 1983], ['1984-02-01', null], ['1985-01-01', null], ['1985-02-01', 1985], ['1985-03-01', 1985], ['1985-12-01', 1985]];
    for (const [date, year] of cases) assert.equal(lunarBirthYear(born(date), solarIsoToLunar), year, date);
    assert.equal(lunarBirthYear(born('1985-01-01', 'year'), solarIsoToLunar), null);
    assert.equal(lunarBirthYear(born(null), solarIsoToLunar), null);
});

test('sinh tháng 1/1984 (Tết 2/2/1984) là tuổi Quý Hợi ở cả ba câu mệnh, con giáp, cùng con giáp', async () => {
    const people = DATASET.people.map((row) => (row.id === DATASET.me ? { ...row, ...born('1984-01-01') } : row));
    const element = (await askProfile('Tôi mệnh gì?', { people })).answer;
    assert.match(element, /sinh năm Quý Hợi \(1983\), mệnh Thủy – Đại Hải Thủy .*Tháng sinh 01\/1984 còn trước Tết nên tính theo năm âm lịch 1983/);
    const animal = (await askProfile('Tôi tuổi con gì?', { people })).answer;
    assert.match(animal, /sinh tháng 01\/1984 \(trước Tết, còn thuộc năm âm lịch 1983\), tuổi Quý Hợi/);
    assert.doesNotMatch(`${element} ${animal}`, /Giáp Tý/);
    const same = await askProfile('Ai cùng con giáp với tôi?', { people });
    assert.match(same.answer, /tuổi Quý Hợi/);
    assert.deepEqual(same.people, [], 'Trần Thị Mai tuổi Giáp Tý không cùng con giáp');
});

test('chỉ ghi năm sinh vẫn có trong danh sách con giáp, tính theo năm đã ghi', async () => {
    const people = DATASET.people.map((row) => (row.id === 6 ? { ...row, birth_date: '1984-01-01' } : row));
    assert.deepEqual((await askProfile('Ai cùng con giáp với tôi?', { people })).people.map((item) => item.id), [6, 5]);
});
