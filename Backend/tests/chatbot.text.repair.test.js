const test = require('node:test');
const assert = require('node:assert/strict');
const { repairTypos, repairAbbreviations } = require('../src/modules/chatbot/text/repair');

test('sửa Telex và VNI giữ dấu câu, ghi từng chỗ sửa và chạy lại không phát sinh sửa đổi', () => {
    const result = repairTypos('ba2 noi65 tôi là ai?');
    assert.equal(result.text, 'bà nội tôi là ai?');
    assert.deepEqual(result.repairs, [{ from: 'ba2', to: 'bà' }, { from: 'noi65', to: 'nội' }]);
    assert.deepEqual(repairTypos(result.text.normalize('NFD')), { text: result.text, repairs: [] });
});

test('sửa từ dính và khoảng trắng giữa từ đã biết, giữ tên người và khoảng trắng trong tên', () => {
    assert.equal(repairTypos('ôngnội tôi').text, 'ông nội tôi');
    assert.deepEqual(repairTypos('ông  nội!'), { text: 'ông nội!', repairs: [{ from: '  ', to: ' ' }] });
    for (const text of ['Tìm Nguyễn Văn Bát', 'Tìm Nguyễn Văn Oong', 'Đinh  Văn Hòa', '']) {
        assert.deepEqual(repairTypos(text), { text, repairs: [] });
    }
});

test('viết tắt theo chế độ dấu và ranh giới từ, giữ nguyên khi bộ lọc từ chối', () => {
    const repairs = [];
    assert.equal(repairAbbreviations('bn? xbn bn_1', true, repairs, () => true), 'bao nhieu? xbn bn_1');
    assert.deepEqual(repairs, [{ from: 'bn', to: 'bao nhieu' }]);
    const blocked = [];
    assert.equal(repairAbbreviations('dc', false, blocked, (guard) => guard !== 'lower'), 'dc');
    assert.deepEqual(blocked, []);
});

test('gộp ông bà giữ đúng bên, không gộp hai bên nội ngoại khác nhau', () => {
    const allow = (guard) => guard === 'kin';
    assert.equal(repairAbbreviations('ông ngoại và bà ngoại tôi', false, [], allow), 'ông bà ngoại tôi');
    const mixed = 'ông nội và bà ngoại tôi';
    assert.equal(repairAbbreviations(mixed, false, [], allow), mixed);
});
