// Lọc theo mệnh: tính theo năm âm lịch, tách người chưa chắc, không kể người bị ẩn.
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeElementList, lunarBirth } = require('../src/modules/chatbot/elementListHandler');
const { askProfile } = require('./helpers.profileClan');

const entitiesOf = (question) => {
    const result = parser.parse(question);
    assert.equal(result.intent, 'element_list', question);
    return result.entities;
};

test('nhận câu lọc theo mệnh, có dấu và không dấu', () => {
    const cases = [
        ['Những ai mệnh Kim?', 'Kim'], ['nhung ai menh kim', 'Kim'], ['Ai thuộc mệnh Mộc?', 'Mộc'], ['Trong họ có ai mệnh Thủy không?', 'Thủy'], ['trong ho co ai menh thuy khong', 'Thủy'],
        ['Ai mạng Hoả?', 'Hỏa'], ['Có bao nhiêu người mệnh Thổ?', 'Thổ'], ['Mệnh Hỏa có những ai?', 'Hỏa'], ['menh hoa co nhung ai', 'Hỏa'], ['Danh sách người mệnh Kim', 'Kim'],
    ];
    for (const [question, element] of cases) assert.deepEqual(entitiesOf(question), { element }, question);
    assert.deepEqual(entitiesOf('Ai cùng mệnh với tôi?').person, { self: true, names: [] });
    assert.ok(entitiesOf('ai cung menh voi Trần Thị Mai').person.names.includes('Trần Thị Mai'));
});

test('không cướp câu mệnh một người, câu bói toán, câu tra tên', () => {
    for (const question of ['Tôi mệnh gì?', 'Trần Thị Mai mệnh gì?', 'Ai hợp mệnh Kim?', 'Mệnh Kim hợp mệnh gì?', 'Sinh năm 1984 là mệnh gì?', 'Trần Văn Kim là ai?', 'Ai cùng con giáp với tôi?']) {
        assert.notEqual(parser.parse(question).intent, 'element_list', question);
    }
});

test('năm sinh âm lịch và mức chắc chắn', () => {
    const born = (birth_date, birth_date_precision = 'exact') => lunarBirth({ birth_date, birth_date_precision });
    assert.deepEqual(born('1985-01-15'), { year: 1984, sure: true }); // trước Tết Ất Sửu
    assert.deepEqual(born('1985-06-15'), { year: 1985, sure: true });
    assert.deepEqual(born('1985-01-01', 'year'), { year: 1985, sure: true }); // 1984 và 1985 cùng Hải Trung Kim
    assert.deepEqual(born('1988-01-01', 'year'), { year: 1988, sure: false }); // 1987 Hỏa, 1988 Mộc
    assert.deepEqual(born('1988-05-01', 'month'), { year: 1988, sure: true });
    assert.deepEqual(born('1984-01-01', 'month'), { year: 1983, sure: true }); // cả tháng trước Tết 02/02/1984, khớp câu "tôi mệnh gì"
    assert.deepEqual(born('1988-02-01', 'month'), { year: 1988, sure: false });
    assert.equal(born('1985-01-01', 'approximate').sure, false);
    assert.equal(born('1985-01-01', 'unknown'), null);
    assert.equal(born(null), null);
});

test('người bị ẩn (sinh 1960, mệnh Thổ): thành viên không thấy, quản lý thấy', async () => {
    const member = await askProfile('Có bao nhiêu người mệnh Thổ?');
    assert.match(member.answer, /chưa thấy ai chắc chắn thuộc mệnh Thổ/);
    assert.doesNotMatch(JSON.stringify(member.payload), /Kín|1960/);
    const manager = await askProfile('Có bao nhiêu người mệnh Thổ?', { canSeeSensitive: true });
    assert.match(manager.answer, /^Có 1 người thuộc mệnh Thổ: Lê Thị Kín/);
});

test('cùng mệnh với người chưa ghi năm sinh hoặc chưa chắc mệnh thì nói rõ', async () => {
    assert.match((await askProfile('Ai cùng mệnh với Phạm Thị Duyên?')).answer, /chưa ghi năm sinh của Phạm Thị Duyên/);
    assert.match((await askProfile('Ai cùng mệnh với Trần Văn Đạt?')).answer, /Có thể là mệnh Mộc hoặc Hỏa/);
});

test('tối đa 30 tên kèm số còn lại', () => {
    const people = Array.from({ length: 33 }, (_, index) => ({ id: index + 1, display_name: `Người ${index + 1}`, birth_date: '1984-06-01' }));
    const result = describeElementList(people, 'Kim');
    assert.match(result.answer, /^Có 33 người .*Người 30 \([^)]*\) và 3 người khác\./);
});
