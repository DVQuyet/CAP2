const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const { preview, commit } = require('../src/modules/genealogy/gedcomPreview.controller');

// Mẫu INDI từ tests/genealogy.gedcomPreview.test.js.
const file = { originalname: 'Dòng họ.GED', buffer: Buffer.from('0 HEAD\n0 @I1@ INDI\n1 NAME Văn Ba /Đinh/\n0 TRLR') };

async function setup(t, fail) {
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 26) });
    const mock = createMockDb(sql => {
        if (fail?.test(sql)) throw new Error('db down');
        if (/SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 8 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, plan_name: 'Free' }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: 19, current_accounts: 0 }]];
        return [[]];
    });
    const conn = await db.getConnection();
    const release = t.mock.method(conn, 'release');
    const acquire = db.getConnection = t.mock.fn(async () => conn);
    const run = async (overrides = {}, handler = preview) => {
        const res = mockRes();
        res.set = (key, value) => { res.headers[key] = value; return res; };
        await handler({ file, query: {}, body: {}, user: { id: 2, role_id: 2 }, ...overrides }, res);
        return res;
    };
    const steps = () => mock.find(/^(BEGIN|COMMIT|ROLLBACK)$/).map(c => c.sql);
    return { run, steps, acquire, release, mock };
}

test('đuôi GED viết hoa và số người vừa đủ hạn mức cho phép xem trước', async (t) => {
    const { run, steps, release } = await setup(t);
    const res = await run();
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(res.body.people[0].display_name, 'Đinh Văn Ba');
    assert.equal(res.body.plan_limit.ok, true);
    assert.equal(res.body.plan_limit.over_by, 0);
    assert.deepEqual(steps(), ['BEGIN', 'COMMIT']);
    assert.equal(release.mock.callCount(), 1);
});

test('mã họ lặp dạng mảng, quá giới hạn số hoặc có số 0 đầu bị chặn trước khi đọc DB', async (t) => {
    const { run, mock } = await setup(t);
    for (const clan_id of [['8'], '08', '9007199254740992']) {
        assert.equal((await run({ query: { clan_id } })).statusCode, 400);
    }
    assert.equal(mock.calls.length, 0);
});

test('đổi họ trong query dù body đúng khiến cả xem trước và nhập bị từ chối', async (t) => {
    const { run, acquire } = await setup(t);
    for (const handler of [preview, commit]) {
        const res = await run({ body: { clan_id: '8' }, query: { clan_id: '9' } }, handler);
        assert.equal(res.statusCode, 403);
    }
    assert.equal(acquire.mock.callCount(), 0);
});

test('thiếu tệp hoặc tên chứa đuôi kép không mở giao dịch', async (t) => {
    const { run, acquire } = await setup(t);
    for (const invalid of [null, { ...file, originalname: 'tree.ged.txt' }]) {
        assert.equal((await run({ file: invalid })).statusCode, 400);
    }
    assert.equal(acquire.mock.callCount(), 0);
});

test('đọc danh sách hồ sơ đang hoạt động lỗi phải rollback và đóng kết nối', async (t) => {
    const { run, steps, release } = await setup(t, /SELECT DISTINCT p.id/);
    const res = await run();
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { message: 'Không thể xử lý tệp GEDCOM.' });
    assert.deepEqual(steps(), ['BEGIN', 'ROLLBACK']);
    assert.equal(release.mock.callCount(), 1);
});

test('Xem trước báo đúng dòng CHIL lồng sai và cách sửa trước khi mở giao dịch', async (t) => {
    const { run, acquire } = await setup(t);
    const buffer = Buffer.from('0 HEAD\r\n0 @F9@ FAM\r\n1 WIFE @I3@\r\n2 CHIL @I4@\r\n0 TRLR');
    const res = await run({ file: { ...file, buffer } });
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.code, 'STRUCTURE');
    assert.equal(res.body.line, 4);
    assert.match(res.body.message, /1 CHIL.*FAM.*@F9@/);
    assert.equal(acquire.mock.callCount(), 0);
});
