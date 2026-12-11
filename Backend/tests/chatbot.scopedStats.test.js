// Xếp hạng tuổi / đếm nam nữ có phạm vi (đời, bên nội/ngoại).
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { rankByAge, describeGender, bornIn, describeBornIn } = require('../src/modules/chatbot/scopedStatsHandler');

test('câu có đời hoặc bên đi ý định scoped_stats, câu cả họ giữ ý định cũ', () => {
    assert.deepStrictEqual(parser.parse('Ai lớn tuổi nhất bên ngoại?').entities, { rank: 'oldest', side: 'maternal', generation: null });
    assert.deepStrictEqual(parser.parse('Đời thứ 3 ai trẻ nhất?').entities, { rank: 'youngest', side: null, generation: 3 });
    assert.deepStrictEqual(parser.parse('Đời thứ 3 có mấy nam?').entities, { gender: 'male', generation: 3 });
    assert.strictEqual(parser.parse('Ai lớn tuổi nhất trong họ?').intent, 'stats_count');
    assert.strictEqual(parser.parse('Gia phả có bao nhiêu nam và nữ?').intent, 'stats_count');
    assert.strictEqual(parser.parse('Đời thứ 3 có bao nhiêu người?').intent, 'stats_count');
});

test('chỉ xếp người còn sống có ngày sinh; đọc được Date', () => {
    const people = [
        { id: 1, is_living: 0, birth_date: '1900-01-01' },
        { id: 2, is_living: 1, birth_date: new Date(1950, 4, 5) },
        { id: 3, is_living: 1, birth_date: '1940-01-01' },
        { id: 4, is_living: 1, birth_date: null },
    ];
    assert.strictEqual(rankByAge(people, 'oldest').id, 3);
    assert.strictEqual(rankByAge(people, 'youngest').id, 2);
    assert.strictEqual(rankByAge([people[0]], 'oldest'), null);
    assert.strictEqual(describeGender([{ gender: 1 }, { gender: 2 }], 'female', 2), 'Đời thứ 2 có 1 nữ trong 2 người được ghi.');
});

test('tìm theo năm, tháng sinh; ngày chỉ ghi năm không tính theo tháng', () => {
    assert.deepStrictEqual(parser.parse('Ai sinh năm 1963?').entities, { birthYear: 1963 });
    assert.deepStrictEqual(parser.parse('Trong họ những ai sinh tháng 9?').entities, { birthMonth: 9 });
    const people = [
        { id: 1, display_name: 'A', birth_date: '1963-09-09', is_living: 0 },
        { id: 2, display_name: 'B', birth_date: '1963-09-01', birth_date_precision: 'year' },
        { id: 3, display_name: 'C', birth_date: null },
    ];
    assert.deepStrictEqual(bornIn(people, { birthYear: 1963 }).map((p) => p.id), [2, 1]);
    assert.deepStrictEqual(bornIn(people, { birthMonth: 9 }).map((p) => p.id), [1]);
    assert.strictEqual(describeBornIn([], { birthMonth: 2 }), 'Gia phả chưa ghi ai sinh tháng 2.');
    assert.match(describeBornIn([people[0]], { birthMonth: 9 }), /A \(ngày 09\/09\/1963, đã mất\)|A \(09\/09\/1963, đã mất\)/);
});
