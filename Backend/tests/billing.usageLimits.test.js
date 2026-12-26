const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { ensureCanAddPerson, ensureCanAddAccount, getClanBillingStatus } = require('../src/modules/billing/billing.service');

function usage(subscription, people = 0, accounts = 0) {
    return createMockDb(async (sql, params) => {
        assert.deepEqual(params, [7]);
        if (sql.includes('current_people')) return [[{ current_people: String(people) }]];
        if (sql.includes('current_accounts')) return [[{ current_accounts: String(accounts) }]];
        assert.match(sql, /FROM subscriptions/);
        return [subscription ? [subscription] : []];
    });
}

const plan = { status: 'active', person_limit: '10', account_limit: '3', expires_at: null };

test('không có gói thì từ chối và không cần đếm người', async () => {
    const db = usage(null);
    const result = await ensureCanAddPerson(7);
    assert.deepEqual([result.ok, result.status, result.code], [false, 403, 'NO_SUBSCRIPTION']);
    assert.equal(db.calls.length, 1);
});

test('đúng giới hạn người vẫn có thể thêm tài khoản nếu còn chỗ', async () => {
    usage(plan, 10, 2);
    const status = await getClanBillingStatus(7);
    assert.equal(status.is_person_limit_reached, true);
    assert.equal(status.is_account_limit_reached, false);
    assert.equal((await ensureCanAddPerson(7)).code, 'PERSON_LIMIT_REACHED');
    assert.equal((await ensureCanAddAccount(7)).ok, true);
});

test('vượt số tài khoản không khóa việc thêm người vào cây', async () => {
    usage(plan, 9, 4);
    assert.equal((await ensureCanAddPerson(7)).ok, true);
    assert.equal((await ensureCanAddAccount(7)).code, 'ACCOUNT_LIMIT_REACHED');
});

test('đúng thời điểm hết hạn ưu tiên báo hết hạn trước khi xét giới hạn', async (t) => {
    const expires_at = '2026-12-26T00:00:00+07:00';
    t.mock.method(Date, 'now', () => Date.parse(expires_at));
    usage({ ...plan, expires_at }, 10, 3);
    for (const check of [ensureCanAddPerson, ensureCanAddAccount]) {
        assert.equal((await check(7)).code, 'SUBSCRIPTION_EXPIRED');
    }
});

test('gói miễn phí bỏ qua thời điểm cũ nhưng vẫn áp dụng giới hạn', async () => {
    usage({ ...plan, status: 'free', expires_at: '2000-01-01T00:00:00Z' }, 1, 3);
    assert.equal((await ensureCanAddPerson(7)).ok, true);
    assert.equal((await ensureCanAddAccount(7)).code, 'ACCOUNT_LIMIT_REACHED');
});
