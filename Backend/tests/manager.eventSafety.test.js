const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const events = require('../src/modules/manager/event.repository');
const service = require('../src/modules/manager/managerEvent.service');

const data = { title: 'Họp họ', startDate: '2026-12-25', endDate: '2026-12-26' };
for (const [name, run] of [
    ['danh sách', () => events.listEvents(7, {})],
    ['thống kê', () => events.countEvents(7)],
    ['thêm mới', () => events.insertEvent(7, data)],
    ['cập nhật', () => events.updateEvent(8, 7, data)],
]) {
    test('trạng thái sự kiện theo ngày Việt Nam khi ' + name, async () => {
        const mock = createMockDb(() => [[]]);
        await run();
        const [{ sql, params }] = mock.calls;
        assert.doesNotMatch(sql, /CURDATE\(\)/);
        assert.match(sql, /DATE\(UTC_TIMESTAMP\(\) \+ INTERVAL 7 HOUR\)/);
        assert.match(sql, /< .* THEN 'ended'.*<= .* THEN 'ongoing'/);
        assert.equal(sql.match(/\?/g)?.length, params.length);
    });
}

test('con trỏ phân trang chỉ tra trong họ được chọn và xếp ngày trống cuối cùng', async () => {
    const mock = createMockDb(() => [[]]);
    await events.listEvents(7, { paged: true, limit: 2, beforeId: 15 });
    const [{ sql, params }] = mock.calls;
    assert.match(sql, /ec\.clan_id = e\.clan_id/);
    for (const alias of ['e', 'ec']) {
        assert.ok(sql.includes('COALESCE(TO_DAYS(COALESCE(' + alias + '.start_date, ' + alias + '.event_date)), 0)'));
    }
    assert.deepEqual(params, [7, 15, 3]);
});

test('lỗi xếp thông báo sau khi thêm sự kiện không biến thao tác thành thất bại', async t => {
    const log = t.mock.method(console, 'error', () => {});
    const mock = createMockDb(sql => {
        if (/^INSERT INTO events/.test(sql)) return [{ insertId: 39 }];
    });
    const result = await service.createManagerEvent({ role_id: 1 }, { ...data, clan_id: 7 }, () => {
        assert.equal(mock.find(/^INSERT INTO events/).length, 1);
        throw Error('xếp thông báo');
    });
    assert.equal(result.body.event_id, 39);
    assert.equal(result.body.notifications.queued, false);
    assert.equal(log.mock.callCount(), 1);
});
