const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { personIdOf } = require('../src/shared/utils/socketPayload');

test('đọc id người từ gói tin socket hợp lệ (person_id hoặc personId, số hoặc chuỗi số)', () => {
    assert.equal(personIdOf({ person_id: 12 }), 12);
    assert.equal(personIdOf({ personId: '34' }), 34);
    assert.equal(personIdOf({ person_id: 5, personId: 6 }), 5);
});

test('dữ liệu sai kiểu trả null, không ném lỗi', () => {
    for (const payload of [null, undefined, 0, 'abc', 7, [], {}, { person_id: null }, { person_id: -1 }, { person_id: 1.5 },
        { person_id: [3] }, { person_id: {} }, { person_id: { valueOf: 1, toString: 1 } }]) {
        assert.equal(personIdOf(payload), null, JSON.stringify(payload));
    }
});

test('hai sự kiện sửa cây trong server.js đọc id qua personIdOf', () => {
    const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
    assert.equal(source.match(/= personIdOf\(data\);/g)?.length, 2);
    assert.doesNotMatch(source, /\bdata\.\w+/);
});
