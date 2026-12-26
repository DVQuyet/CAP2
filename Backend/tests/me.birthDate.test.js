// PUT /api/me/profile: ngày sinh sai thì báo lỗi, không lặng lẽ xóa ngày đang có. Chạy qua đúng schema của route.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const { mockRes } = require('./helpers.mockDb');
const me = require('../src/modules/me/me.controller');
const schemas = require('../src/shared/validation/schemas');

async function save(state, body) {
    const req = { body: { ...body } };
    const res = mockRes();
    let passed = false;
    schemas.updateMyProfile(req, res, () => { passed = true; });
    return passed ? call(state, me.updateMyProfile, 12, { body: req.body }) : res;
}
const birthOf = (state) => state.all('SELECT birth_date FROM people WHERE id = 112')[0].birth_date;

test('ngày sinh sai định dạng hoặc không có thật trả 400 và giữ ngày cũ; để trống thì xóa', async () => {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec("UPDATE people SET birth_date = '1990-05-01' WHERE id = 112");
    for (const birth_date of ['01/05/1991', '1991-02-30', 'hôm qua']) {
        const res = await save(state, { birth_date });
        assert.equal(res.statusCode, 400, birth_date);
        assert.match(JSON.stringify(res.body), /ngày sinh/i);
        assert.equal(birthOf(state), '1990-05-01');
    }
    assert.equal((await save(state, { birth_date: '1991-05-01' })).statusCode, 200);
    assert.equal(birthOf(state), '1991-05-01');
    assert.equal((await save(state, { birth_date: null })).statusCode, 200);
    assert.equal(birthOf(state), null);
});
