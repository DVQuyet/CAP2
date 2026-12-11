// mysql2 trả cột DATE là nửa đêm GIỜ ĐỊA PHƯƠNG. Đổi sang 'YYYY-MM-DD' phải đọc theo giờ địa phương:
// toISOString() trên máy chạy giờ Việt Nam lùi một ngày, String(date) ra "Sat Apr 04".
process.env.TZ = 'Asia/Ho_Chi_Minh';
const test = require('node:test');
const assert = require('node:assert');
const member = require('../src/modules/member/memberAccount.helpers');
const manager = require('../src/modules/manager/common.service');

for (const [name, fmt] of [['member', member.fmtSqlDate], ['manager', manager.fmtSqlDate]]) {
    test(`${name}.fmtSqlDate giữ đúng ngày`, () => {
        assert.strictEqual(fmt(new Date(1990, 0, 10)), '1990-01-10');
        assert.strictEqual(fmt(new Date(1934, 3, 4)), '1934-04-04');
        assert.strictEqual(fmt('1990-01-10'), '1990-01-10');
        assert.strictEqual(fmt(null), null);
    });
}
