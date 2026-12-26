const test = require('node:test');
const assert = require('node:assert/strict');
const { isDbInputError } = require('../src/shared/utils/dbInputError');

test('nhận lỗi giá trị ngày, độ dài và miền số từ mã lỗi thay vì nội dung thông báo', () => {
    for (const code of [
        'ER_TRUNCATED_WRONG_VALUE', 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD',
        'ER_DATA_TOO_LONG', 'ER_WARN_DATA_OUT_OF_RANGE', 'WARN_DATA_TRUNCATED',
    ]) {
        assert.equal(isDbInputError({ code }), true, code);
    }
});

test('không quy lỗi máy chủ hoặc lỗi thiếu mã cho người nhập dữ liệu', () => {
    assert.equal(isDbInputError({ code: 'ER_NO_SUCH_TABLE', message: 'ER_DATA_TOO_LONG' }), false);
    assert.equal(isDbInputError(new Error('ER_DATA_TOO_LONG')), false);
    assert.equal(isDbInputError(null), false);
});
