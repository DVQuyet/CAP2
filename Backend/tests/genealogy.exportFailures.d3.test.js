const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/config/db');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { exportBookPdfMember, exportBookPdfManager } = require('../src/modules/genealogy/bookPdf.controller');
const { exportGedcom } = require('../src/modules/genealogy/gedcom.controller');

function setup(t, fail, clan = 3) {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 26) });
    t.mock.method(console, 'error', () => {});
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    const error = new Error('internal detail');
    const mock = createMockDb(sql => {
        if (fail.test(sql)) throw error;
        if (sql.includes('FROM accounts a')) return [[{ clan_id: clan, person_id: 112 }]];
        return [[]];
    });
    const run = async (handler, params = {}, started = false) => {
        const res = mockRes();
        res.headersSent = started;
        res.destroy = t.mock.fn();
        const user = handler === exportBookPdfMember ? { id: 12, role_id: 3 } : { id: 20, role_id: 2 };
        await handler({ user, query: { clan_id: 7, ...params } }, res);
        return res;
    };
    return { run, mock, error };
}

test('lỗi đọc liên kết con làm cả hai đường xuất sổ dừng trước khi gửi PDF', async t => {
    const { run, mock } = setup(t, /STRAIGHT_JOIN children/);
    for (const handler of [exportBookPdfMember, exportBookPdfManager]) {
        const res = await run(handler);
        assert.equal(res.statusCode, 500);
        assert.deepEqual(res.body, { success: false, message: 'Không thể xuất PDF sổ gia phả' });
        assert.equal(res.destroy.mock.callCount(), 0);
    }
    assert.deepEqual(mock.find(/STRAIGHT_JOIN children/).map(c => c.params), [[3], [3]]);
    assert.equal(mock.find(/SELECT clan_name/).length, 0);
});

test('khi đã gửi header thì đóng luồng lỗi, không ghi thêm JSON vào tệp', async t => {
    const { run, error } = setup(t, /FROM people p/);
    const res = await run(exportBookPdfManager, {}, true);
    assert.deepEqual(res.destroy.mock.calls.map(c => c.arguments), [[error]]);
    assert.equal(res.body, null);
});

test('thành viên chưa liên kết được kiểm quyền trước khi đọc bộ lọc sai', async t => {
    const { run, mock } = setup(t, /FROM people p/, null);
    const res = await run(exportBookPdfMember, { generation_from: 'x' });
    assert.equal(res.statusCode, 403);
    assert.equal(mock.find(/FROM people p/).length, 0);
});

test('GEDCOM thiếu dòng họ quản lý không dùng họ khác trong query', async t => {
    const { run, mock } = setup(t, /FROM people p/, null);
    const res = await run(exportGedcom);
    assert.equal(res.statusCode, 404);
    assert.equal(mock.find(/FROM people p|FROM families|FROM clans/).length, 0);
});

test('GEDCOM đọc tiểu sử lỗi không phát tệp thiếu hoặc thông báo DB', async t => {
    const { run, mock } = setup(t, /SELECT id, hometown, bio/);
    const res = await run(exportGedcom);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Không thể xuất file GEDCOM' });
    assert.deepEqual(mock.find(/SELECT id, hometown, bio/).map(c => c.params), [[3]]);
    assert.equal(mock.find(/SELECT clan_name/).length, 0);
});
