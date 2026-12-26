const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const events = require('../src/modules/manager/event.repository');
const service = require('../src/modules/manager/managerEvent.service');

const data = { title: 'Họp họ', startDate: '2026-12-25', endDate: '2026-12-26' };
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
