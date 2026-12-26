// Nhập GEDCOM chạm giới hạn gói: phản hồi 409 kèm khối billing (số đang có, số tối đa) như các chỗ chạm giới hạn khác.
process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const { previewGedcom } = require('../src/modules/genealogy/gedcomPreview.service');
const { commitGedcom } = require('../src/modules/genealogy/gedcomCommit.service');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');
const controller = require('../src/modules/genealogy/gedcomPreview.controller');
const { getTreeRevision } = require('../src/modules/genealogy/treeRevision');

const file = Buffer.from(buildGedcom({ people: [{ id: 1, display_name: 'Đinh Văn Ba' }, { id: 2, display_name: 'Lê Hoa' }],
    families: [{ id: 1, father_id: 1 }], children: [{ family_id: 1, person_id: 2 }] }));

function fixture() {
    let id = 20;
    const usage = { people: 0 };
    const fake = createMockDb((sql) => {
        if (sql.includes('FROM subscriptions')) return [[{ status: 'free', person_limit: 10, account_limit: 10, plan_name: 'Free' }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: usage.people, current_accounts: 0 }]];
        if (sql.includes('FROM accounts WHERE id')) return [[{ id: 1, role_id: 1, status: 'active' }]];
        if (sql.includes('FROM clans WHERE')) return [[{ id: 8 }]];
        if (sql.startsWith('INSERT')) return [{ insertId: ++id }];
        return [[]];
    });
    async function body() {
        const { preview_hash } = await previewGedcom(file, 8);
        return { preview_hash, idempotency_key: 'khoa-thu', clan_id: '8',
            decisions: JSON.stringify(['@I1@', '@I2@'].map(importRef => ({ importRef, action: 'create' }))) };
    }
    return { fake, usage, body };
}

test('commitGedcom vượt giới hạn: lỗi mang billing và số người vượt', async () => {
    const { usage, body } = fixture();
    const request = await body();
    usage.people = 9;
    await assert.rejects(commitGedcom(file, 8, 1, request), (error) => {
        assert.equal(error.status, 409);
        assert.equal(error.problem.code, 'PERSON_LIMIT_REACHED');
        assert.equal(error.problem.over_by, 1);
        assert.equal(error.problem.billing.plan_name, 'Free');
        assert.equal(Number(error.problem.billing.person_limit), 10);
        assert.equal(Number(error.problem.billing.current_people), 9);
        return true;
    });
});

test('POST nhập GEDCOM vượt giới hạn: 409 có billing, không ghi người và không tăng số phiên bản cây', async () => {
    const { fake, usage, body } = fixture();
    const request = await body();
    usage.people = 9;
    const before = getTreeRevision(8);
    const res = mockRes();
    await controller.commit({
        user: { id: 1, role_id: 1 }, body: request, query: {},
        file: { buffer: file, originalname: 'ho.ged' }, app: { locals: {} },
    }, res);
    assert.equal(res.statusCode, 409, JSON.stringify(res.body));
    assert.equal(res.body.code, 'PERSON_LIMIT_REACHED');
    assert.match(res.body.message, /vượt 1 người/);
    assert.equal(res.body.over_by, 1);
    assert.deepEqual(
        [res.body.billing.plan_name, Number(res.body.billing.person_limit), Number(res.body.billing.current_people)],
        ['Free', 10, 9]
    );
    assert.equal(fake.find(/^INSERT INTO people/).length, 0);
    assert.equal(getTreeRevision(8), before);
});
