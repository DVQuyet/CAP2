process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const fund = require('../src/modules/fund/fund.controller');

const member = { id: 9, role_id: 3 };
const manager = { id: 8, role_id: 2 };
const campaign = {
    id: 50, clan_id: 7, name: 'Quỹ', amount_per_member: '100.00',
    contribution_unit_definition: 'males_only', target_goal: '800.00',
};

function setup(campaigns = [campaign], personId = 100) {
    return createMockDb((sql) => {
        if (/SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/SELECT person_id FROM accounts/.test(sql)) return [[{ person_id: personId }]];
        if (/FROM fund_campaigns/.test(sql)) return [campaigns.map(c => ({ ...c }))];
        if (/FROM people WHERE/.test(sql)) {
            const males = /gender = 1\b/.test(sql) ? 3 : 0;
            return [[{ count: males, males_only: males, adults_all: 5, per_family: 2 }]];
        }
        if (/FROM families/.test(sql)) return [[{ count: 2 }]];
        if (/COUNT\(DISTINCT person_id\)/.test(sql)) return [[{ total: '200.00', paid_count: 1 }]];
        if (/GROUP BY campaign_id/.test(sql)) {
            return [[{ campaign_id: 50, total: sql.includes('event_costs') ? '20.00' : '200.00' }]];
        }
        if (/SUM\(amount\).*WHERE campaign_id/.test(sql)) return [[{ total: 200 }]];
    });
}

async function details(user, personId) {
    const mock = setup([campaign], personId);
    const res = mockRes();
    await fund.getCampaignDetails({ user, params: { id: '50' }, query: { show_all: '1' } }, res);
    assert.equal(res.statusCode, 200);
    return { query: mock.find(/FROM event_contributions ec/)[0], body: res.body };
}

test('chi tiết chỉ cho member xem khoản đã duyệt hoặc của mình, không lộ ghi chú quản lý và minh chứng', async () => {
    for (const personId of [100, null]) {
        const { query } = await details(member, personId);
        assert.match(query.sql, /ec\.clan_id = \? AND \(ec\.status = 'approved' OR ec\.person_id = \?\)/);
        assert.deepEqual(query.params, ['50', 7, personId]);
        assert.doesNotMatch(query.sql, /ec\.\*|manager_note|media_id|media_files/);
        assert.match(query.sql, /ec\.contribution_date/);
    }
});

test('chi tiết giữ minh chứng và ghi chú cho người duyệt, liệt kê cột rõ ràng', async () => {
    const { query } = await details(manager);
    assert.doesNotMatch(query.sql, /ec\.\*|ec\.status = 'approved'/);
    assert.match(query.sql, /ec\.manager_note/);
    assert.match(query.sql, /ec\.evidence_media_id/);
    assert.match(query.sql, /m\.id as media_id/i);
    assert.deepEqual(query.params, ['50', 7]);
});

test('suất chỉ nam dùng mã 1 và chỉ tính người còn sống trong họ', async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-14T18:30Z') });
    const mock = setup();
    assert.equal(await fund.internalCalculateContributionUnit(7, 'males_only'), 3);
    const query = mock.find(/FROM people WHERE/)[0];
    assert.match(query.sql, /is_living = 1/);
    assert.match(query.sql, /clan_id = \?/);
    assert.deepEqual(query.params, ['2026-10-15', 7]);
});
test('chỉ tiêu nhập tay được ưu tiên trong chi tiết và tỷ lệ hoàn thành', async () => {
    const { body } = await details(member, 100);
    assert.equal(body.stats.target_amount, 800);
    assert.equal(body.stats.completion_rate, 25);
    assert.equal(body.stats.contribution_unit_count, 3);
});

for (const method of ['getCampaigns', 'getFundStats']) {
    test(method + ' gộp thu chi đã duyệt, đếm suất một lần và áp dụng cùng chỉ tiêu', async () => {
        const campaigns = Array.from({ length: 12 }, (_, i) => ({
            ...campaign, id: 50 + i, target_goal: i ? '0.00' : campaign.target_goal,
            contribution_unit_definition: ['males_only', 'adults_all', 'per_family'][i % 3],
        }));
        const mock = setup(campaigns);
        const res = mockRes();
        await fund[method]({ user: member, query: {} }, res);
        assert.equal(res.statusCode, 200);
        const list = method === 'getCampaigns';
        const groups = mock.find(/GROUP BY campaign_id/);
        assert.equal(groups.length, list ? 2 : 1);
        for (const { sql, params } of groups) {
            assert.match(sql, /clan_id = \?/);
            assert.match(sql, /status = 'approved'/);
            assert.equal(params[0], 7);
        }
        assert.equal(mock.find(/FROM people WHERE/).length, 1);
        assert.equal(mock.find(/FROM families/).length, 1);
        assert.equal(mock.find(/WHERE campaign_id = \?/).length, 0);
        const rows = res.body.campaigns;
        assert.deepEqual(rows.slice(0, 4).map(c => Number(list ? c.target_amount : c.target)), [800, 500, 200, 300]);
        if (list) {
            assert.equal(rows[0].target_amount, campaign.target_goal);
            assert.equal(rows[0].balance, 180);
            assert.equal(rows[1].balance, 0);
        } else {
            assert.match(mock.find(/FROM fund_campaigns/)[0].sql, /target_goal/);
            assert.equal(rows[0].target, 800);
            assert.equal(rows[0].completion, 25);
            assert.equal(rows[1].collected, 0);
            assert.ok(!('target_goal' in rows[0]));
        }
    });
}

test('kiểm tra cột quỹ thử lại sau lỗi, dùng chung kết quả cho các request đồng thời và về sau', async () => {
    let fail = true;
    const mock = createMockDb((sql) => {
        if (/INFORMATION_SCHEMA/.test(sql)) {
            if (fail) throw new Error('metadata unavailable');
            const names = ['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id', 'target_goal'];
            return [names.map(COLUMN_NAME => ({ COLUMN_NAME }))];
        }
    });
    await assert.rejects(fund.ensureEventCostRecipientColumns(), /metadata unavailable/);
    fail = false;
    await Promise.all([fund.ensureEventCostRecipientColumns(), fund.ensureEventCostRecipientColumns()]);
    await fund.ensureEventCostRecipientColumns();
    assert.ok(mock.find(/INFORMATION_SCHEMA/).length <= 3);
    assert.equal(mock.find(/^ALTER/).length, 0);
});
