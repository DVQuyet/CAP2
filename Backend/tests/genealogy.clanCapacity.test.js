// Thêm người/tài khoản từ cây: giới hạn gói phải đếm sau khi khóa dòng họ, trong transaction ghi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const tree = require('../src/modules/genealogy/tree.controller');

const person = { id: 5, clan_id: 3, display_name: 'Đinh An', surname: 'Đinh', first_name: 'An', gender: 1, generation: 2, is_living: 1 };
const login = { account_email: 'moi@example.test', account_password: 'Matkhau4789!' };

function fixture(usage = {}) {
    return createMockDb((sql) => {
        if (/^SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 3 }]];
        if (/COUNT\(\*\) AS current_people/.test(sql)) return [[{ current_people: usage.people || 0 }]];
        if (/AS current_accounts/.test(sql)) return [[{ current_accounts: usage.accounts || 0 }]];
        if (/FROM subscriptions/.test(sql)) return [[{ status: 'free', person_limit: 20, account_limit: 10, plan_name: 'Thử' }]];
        if (/FROM clans WHERE/.test(sql)) return [[{ id: 3 }]];
        if (/FROM accounts WHERE/.test(sql)) return [[]];
        if (/FROM people/.test(sql)) return [[person]];
        if (/^INSERT/.test(sql)) return [{ insertId: 50 }];
        return [[]];
    });
}

async function call(handler, body) {
    const res = mockRes();
    await handler({
        params: { id: '5' }, body, query: {}, headers: {},
        user: { id: 1, role_id: 2, role_name: 'manager' }, app: { locals: {} },
    }, res);
    return res;
}

const CASES = [
    ['thêm người kèm tài khoản', tree.createPerson, { surname: 'Đinh', first_name: 'Mới', is_living: 1, ...login }, 201, 2],
    ['tạo tài khoản cho người có sẵn', tree.updateTreePerson, { role_id: 3, ...login }, 200, 1],
];

for (const [name, handler, body, status, checks] of CASES) {
    test(`${name}: đếm giới hạn sau khi khóa dòng họ`, async () => {
        const mock = fixture();
        const res = await call(handler, body);
        assert.equal(res.statusCode, status, JSON.stringify(res.body));
        const at = (re) => mock.calls.findIndex((entry) => re.test(entry.sql));
        const limits = mock.find(/FROM subscriptions/);
        assert.equal(limits.length, checks);
        assert.ok(at(/^BEGIN$/) >= 0 && at(/^BEGIN$/) < at(/FROM clans WHERE id = \? .*FOR UPDATE/));
        assert.ok(at(/FROM clans WHERE id = \? .*FOR UPDATE/) < mock.calls.indexOf(limits[0]));
        assert.ok(mock.calls.indexOf(limits.at(-1)) < at(/^INSERT INTO accounts/));
    });

    test(`${name}: gói hết chỗ tài khoản thì 403, không ghi gì`, async () => {
        const mock = fixture({ accounts: 10 });
        const res = await call(handler, body);
        assert.equal(res.statusCode, 403, JSON.stringify(res.body));
        assert.equal(res.body.code, 'ACCOUNT_LIMIT_REACHED');
        assert.equal(mock.find(/^(INSERT|UPDATE|COMMIT)/).length, 0);
    });
}
