// Trang quản trị lọc "hôm nay / tuần / tháng" và dựng biểu đồ 12 tháng theo giờ Việt Nam, không theo ngày của DB (UTC).
require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const db = require('../src/config/db');
const clanRepo = require('../src/modules/admin/adminClan.repository');
const dashboardRepo = require('../src/modules/admin/adminDashboard.repository');
const { dashboardStats } = require('../src/modules/admin/adminDashboard.service');

const unix = (utc) => Date.parse(utc) / 1000;
// 18:30 UTC ngày 31/12/2026 là 01:30 ngày 01/01/2027 ở Việt Nam (UTC+7).
const NEW_YEAR = new Date('2026-12-31T18:30:00Z');

function mockDb(t, handler = () => [[]]) {
    const { query, getConnection } = db;
    t.after(() => Object.assign(db, { query, getConnection }));
    return createMockDb(handler);
}

test('danh sách dòng họ: day/week/month lọc từ mốc 0h giờ Việt Nam, truyền bằng tham số', async (t) => {
    const expected = {
        day: unix('2026-12-31T17:00:00Z'), // 0h ngày 01/01/2027 giờ Việt Nam
        week: unix('2026-12-24T17:00:00Z'), // 0h ngày 25/12/2026
        month: unix('2026-12-31T17:00:00Z'), // 0h ngày 01/01/2027
        DAY: unix('2026-12-31T17:00:00Z'),
    };
    for (const [period, start] of Object.entries(expected)) {
        const mock = mockDb(t);
        await clanRepo.listClans(period, NEW_YEAR);
        const [{ sql, params }] = mock.calls;
        assert.doesNotMatch(sql, /CURDATE|NOW\(\)|1=1/, period);
        for (const alias of ['p', 'po', 'mt']) assert.ok(sql.includes(`${alias}.created_at >= FROM_UNIXTIME(?)`), `${period} ${alias}`);
        assert.equal(sql.split('?').length - 1, 3, period);
        assert.deepEqual(params, [start, start, start], period);
    }
});

test('danh sách dòng họ: nửa đêm giờ Việt Nam là ranh giới của "hôm nay" và "tháng này"', async (t) => {
    const startOf = async (period, now) => {
        const mock = mockDb(t);
        await clanRepo.listClans(period, new Date(now));
        return mock.calls[0].params[0];
    };
    // 16:59 UTC ngày 30/11 còn là 23:59 ngày 30/11 ở Việt Nam; 17:30 UTC đã là 00:30 ngày 01/12.
    assert.equal(await startOf('day', '2026-11-30T16:59:59Z'), unix('2026-11-29T17:00:00Z'));
    assert.equal(await startOf('day', '2026-11-30T17:30:00Z'), unix('2026-11-30T17:00:00Z'));
    assert.equal(await startOf('month', '2026-11-30T16:59:59Z'), unix('2026-10-31T17:00:00Z'));
    assert.equal(await startOf('month', '2026-11-30T17:30:00Z'), unix('2026-11-30T17:00:00Z'));
    assert.equal(await startOf('week', '2026-11-30T17:30:00Z'), unix('2026-11-23T17:00:00Z'));
});

test('danh sách dòng họ: period "all", bỏ trống hoặc lạ thì không lọc và không có tham số', async (t) => {
    for (const period of ['all', undefined, null, '', 'year']) {
        const mock = mockDb(t);
        await clanRepo.listClans(period, NEW_YEAR);
        const [{ sql, params }] = mock.calls;
        assert.equal(sql.split('1=1').length - 1, 3, String(period));
        assert.doesNotMatch(sql, /\?|CURDATE|FROM_UNIXTIME/, String(period));
        assert.deepEqual(params, []);
    }
});

test('biểu đồ 12 tháng: mốc đầu là đầu tháng của 11 tháng trước theo giờ Việt Nam', async (t) => {
    const mock = mockDb(t);
    await dashboardRepo.activity(NEW_YEAR);
    const monthly = mock.find(/month_key/);
    assert.equal(monthly.length, 2);
    for (const { sql, params } of monthly) {
        assert.doesNotMatch(sql, /CURDATE/);
        assert.match(sql, /created_at >= FROM_UNIXTIME\(\?\) GROUP BY month_key/);
        assert.deepEqual(params, [unix('2026-01-31T17:00:00Z')]); // 0h ngày 01/02/2026 giờ Việt Nam
    }
    const before = mockDb(t);
    await dashboardRepo.activity(new Date('2026-12-31T16:59:59Z')); // còn là 31/12/2026 ở Việt Nam
    assert.deepEqual(before.find(/month_key/)[0].params, [unix('2025-12-31T17:00:00Z')]);
});

test('nhãn 12 tháng theo giờ Việt Nam: 18:30 UTC ngày 31/12/2026 thì tháng cuối là 01/2027', async (t) => {
    mockDb(t, (sql) => {
        if (/INFORMATION_SCHEMA\.TABLES/.test(sql)) return [[]];
        if (/total_accounts/.test(sql)) return [[{ total_accounts: 3, total_members: 0, total_clans: 1, total_events: 0, total_media: 0 }]];
        if (/FROM accounts a WHERE a\.created_at/.test(sql)) return [[{ month_key: '2027-01', total: 2 }, { month_key: '2026-02', total: '1' }]];
        return [[]];
    });
    const result = await dashboardStats(NEW_YEAR);
    assert.equal(result.monthly_accounts.length, 12);
    assert.deepEqual(result.monthly_accounts[0], { month_key: '2026-02', label: '02/2026', total: 1 });
    assert.deepEqual(result.monthly_accounts.at(-1), { month_key: '2027-01', label: '01/2027', total: 2 });
    assert.deepEqual(result.monthly_accounts.map((item) => item.month_key).slice(9), ['2026-11', '2026-12', '2027-01']);
    assert.deepEqual(result.monthly_clans.at(-1), { month_key: '2027-01', label: '01/2027', total: 0 });
    assert.deepEqual(Object.keys(result), ['success', 'stats', 'plan_distribution', 'top_clans_by_members', 'upgrade_alerts', 'monthly_accounts', 'monthly_clans']);

    const earlier = await dashboardStats(new Date('2026-12-31T16:59:59Z'));
    assert.equal(earlier.monthly_accounts.at(-1).label, '12/2026');
    assert.equal(earlier.monthly_accounts[0].label, '01/2026');
});
