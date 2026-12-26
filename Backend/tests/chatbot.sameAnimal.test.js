// "Ai cùng con giáp với tôi?" (theo năm âm lịch) và "Có ai sinh năm N không?".
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { DATASET, askProfile } = require('./helpers.profileClan');

test('nhận câu cùng con giáp, có dấu và không dấu; "cùng tuổi" vẫn là cùng năm sinh', () => {
    for (const question of ['Ai cùng con giáp với tôi?', 'ai cung con giap voi toi', 'Trong họ những ai cùng con giáp với tôi?']) {
        assert.deepEqual(parser.parse(question).entities.filter, { type: 'same_branch', person: { self: true, names: [] } }, question);
    }
    assert.equal(parser.parse('Ai cùng tuổi với tôi?').entities.filter.type, 'same_year');
    assert.equal(parser.parse('Ai cùng con giáp với bà Mai?').entities.filter.person.names[0], 'bà Mai');
});

test('so theo năm âm lịch; thành viên thường không thấy người bị ẩn cùng con giáp', async () => {
    // Người hỏi sinh 15/01/1985 còn trước Tết Ất Sửu nên cùng tuổi Tý với Trần Thị Mai (1984) và Lê Thị Kín (1960, bị ẩn).
    const member = await askProfile('Ai cùng con giáp với tôi?');
    assert.match(member.answer, /có 1 người còn sống cùng con giáp với bạn \(tuổi Giáp Tý\): Trần Thị Mai \(sinh 1984, Giáp Tý\)/);
    assert.doesNotMatch(JSON.stringify(member.payload), /Kín/);
    const manager = await askProfile('Ai cùng con giáp với tôi?', { canSeeSensitive: true });
    assert.match(manager.answer, /có 2 người.*Lê Thị Kín \(sinh 1960, Canh Tý\)/);
});

test('người được so chưa ghi ngày sinh thì nói thiếu', async () => {
    assert.match((await askProfile('Ai cùng con giáp với Phạm Thị Duyên?')).answer, /chưa ghi ngày sinh của Phạm Thị Duyên/);
    assert.match((await askProfile('Ai cùng con giáp với tôi?', { people: DATASET.people.map((row) => (row.id === 9 ? { ...row, birth_date: null } : row)) })).answer, /chưa ghi ngày sinh của bạn/);
});

test('"Có ai sinh năm 1984 không?" lọc theo năm sinh, không tra tên', async () => {
    for (const question of ['Có ai sinh năm 1984 không?', 'co ai sinh nam 1984 khong', 'Trong họ có ai sinh năm 1984 không?']) {
        assert.deepEqual(parser.parse(question).entities, { birthYear: 1984 }, question);
    }
    assert.equal(parser.parse('Có ai tên Hùng sinh năm 1984 không?').intent, 'person_exists');
    assert.doesNotMatch((await askProfile('Có ai sinh năm 1960 không?')).answer, /Kín/);
});
