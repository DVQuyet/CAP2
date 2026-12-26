const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { previewGedcom } = require('../src/modules/genealogy/gedcomPreview.service');
const { commitGedcom } = require('../src/modules/genealogy/gedcomCommit.service');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');

const file = Buffer.from(buildGedcom({ people: [{ id: 1, display_name: 'Đinh Văn Ba', bio: 'Ghi chú' },
    { id: 2, display_name: 'Lê Hoa' }], families: [{ id: 1, father_id: 1 }],
    children: [{ family_id: 1, person_id: 2 }] }));

function fixture(people = [], fail = '') {
    let id = 20, digest, prior;
    const usage = { people: people.length };
    const fake = createMockDb((sql, params) => {
        if (sql.includes('FROM subscriptions')) return [[{ status: 'free', person_limit: 10, account_limit: 10, plan_name: 'Free' }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: usage.people, current_accounts: 0 }]];
        if (sql.includes('FROM accounts WHERE id')) return [[{ id: 1, role_id: 1, status: 'active' }]];
        if (sql.includes('FROM clans WHERE')) return [[{ id: 8 }]];
        if (fail && sql.startsWith(fail)) throw new Error('lỗi thử');
        if (sql.includes('FROM people p')) return [structuredClone(people)];
        if (sql.startsWith('SELECT file_sha256')) return [prior ? [prior] : []];
        if (sql.startsWith('INSERT INTO gedcom_imports')) digest = params[3];
        if (sql.startsWith('UPDATE gedcom_imports')) prior = { file_sha256: digest, result_json: params[0] };
        if (sql.startsWith('INSERT')) return [{ insertId: ++id }];
        return [[]];
    });
    async function body() {
        const { preview_hash } = await previewGedcom(file, 8);
        fake.calls.length = 0;
        return { preview_hash, idempotency_key: 'test-key' };
    }
    return { fake, body, usage };
}

const problem = (code, status) => err => err.problem?.code === code && err.status === status;

test('Xuất rồi nhập, đếm liên kết và phát lại đúng kết quả theo khóa', async () => {
    const { fake, body } = fixture();
    const request = await body();
    const result = await commitGedcom(file, 8, 1, request);
    assert.deepEqual(result.created, { people: 2, families: 1, children: 1 });
    assert.deepEqual(await commitGedcom(file, 8, 1, request), { ...result, replayed: true });
    assert.equal(fake.find(/^INSERT INTO children/).length, 1);
    await assert.rejects(commitGedcom(Buffer.from('other'), 8, 1, request), problem('IDEMPOTENCY_CONFLICT', 409));
});

test('Thiếu quyết định, đích ngoài họ và phiên bản dữ liệu cũ', async () => {
    const people = [{ id: 4, display_name: 'Đinh Văn Ba' }];
    const { body } = fixture(people);
    const request = await body();
    await assert.rejects(commitGedcom(file, 8, 1, request), err =>
        problem('DECISION_REQUIRED', 400)(err) && err.problem.importRefs.includes('@I1@'));
    request.decisions = JSON.stringify([{ importRef: '@I1@', action: 'merge', targetPersonId: 44 }]);
    await assert.rejects(commitGedcom(file, 8, 1, request), problem('INVALID_MERGE_TARGET', 400));
    people[0].display_name = 'Tên mới';
    await assert.rejects(commitGedcom(file, 8, 1, request), problem('PREVIEW_STALE', 409));
});

test('Gộp chỉ điền trường trống và báo xung đột, bỏ liên kết tới con skip', async () => {
    const { fake, body } = fixture([{ id: 4, display_name: 'Tên cũ', bio: null }]);
    const request = await body();
    request.decisions = JSON.stringify([{ importRef: '@I1@', action: 'merge', targetPersonId: 4 },
        { importRef: '@I2@', action: 'skip' }]);
    const result = await commitGedcom(file, 8, 1, request);
    assert.deepEqual(result.created, { people: 0, families: 1, children: 0 });
    assert.equal(result.merged, 1);
    assert.equal(result.skipped, 1);
    const [update] = fake.find(/^UPDATE people/);
    assert.equal(update.params[0].bio, 'Ghi chú');
    assert.equal(update.params[0].display_name, undefined);
    assert.deepEqual(result.conflicts.find(c => c.field === 'display_name'), {
        importRef: '@I1@', targetPersonId: 4, field: 'display_name', existing: 'Tên cũ', incoming: 'Đinh Văn Ba',
    });
});

test('Vượt giới hạn số người của gói: chặn khi ghi, đếm sau khi khóa dòng họ; gộp hoặc bỏ qua bớt thì nhập được', async () => {
    const { fake, body, usage } = fixture([{ id: 4, display_name: 'Đinh Văn Ba', bio: null }]);
    const request = { ...await body(), decisions: JSON.stringify(['@I1@', '@I2@'].map(importRef => ({ importRef, action: 'create' }))) };
    usage.people = 9;
    await assert.rejects(commitGedcom(file, 8, 1, request), err =>
        problem('PERSON_LIMIT_REACHED', 409)(err) && /vượt 1 người/.test(err.problem.message));
    assert.equal(fake.find(/^INSERT INTO people/).length, 0);
    assert.equal(fake.find(/^ROLLBACK$/).length, 1);
    const at = re => fake.calls.findIndex(call => re.test(call.sql));
    assert.ok(at(/READ COMMITTED/) >= 0 && at(/READ COMMITTED/) < at(/^BEGIN$/));
    assert.ok(at(/FROM clans WHERE id = \? .*FOR UPDATE/) < at(/COUNT\(/));

    request.decisions = JSON.stringify([{ importRef: '@I1@', action: 'merge', targetPersonId: 4 }, { importRef: '@I2@', action: 'create' }]);
    assert.equal((await commitGedcom(file, 8, 1, request)).created.people, 1);
});

test('Lỗi ghi liên kết sau khi tạo người và gia đình rollback toàn bộ', async () => {
    const { fake, body } = fixture([], 'INSERT INTO children');
    await assert.rejects(commitGedcom(file, 8, 1, await body()), /lỗi thử/);
    assert.equal(fake.find(/^ROLLBACK$/).length, 1);
    assert.equal(fake.find(/^COMMIT$/).length, 0);
});

test('Không tạo vòng tổ tiên sau khi ánh xạ hai importRef về một người', async () => {
    const { fake, body } = fixture([{ id: 4, display_name: 'Một người' }]);
    const request = await body();
    request.decisions = JSON.stringify(['@I1@','@I2@'].map(importRef => ({ importRef, action: 'merge', targetPersonId: 4 })));
    await assert.rejects(commitGedcom(file, 8, 1, request), problem('ANCESTRY_CYCLE', 400));
    assert.equal(fake.find(/^ROLLBACK$/).length, 1);
});

test('HTTP multipart trả kết quả ghi và phát lại khi gửi đủ bốn trường', async t => {
    const express = require('express');
    const jwt = require('jsonwebtoken');
    const { once } = require('node:events');
    const router = require('../src/modules/manager/manager.routes');
    const app = express();
    app.use('/api/manager', router);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    await once(server, 'listening');
    const { body } = fixture();
    const request = await body();
    process.env.JWT_SECRET = 'test-gedcom-import-only';
    const token = jwt.sign({ id: 1 }, process.env.JWT_SECRET);
    async function post() {
        const form = new FormData();
        form.append('file', new Blob([file]), 'tree.ged');
        for (const [key, value] of Object.entries({ ...request, decisions: '[]', clan_id: '8' })) form.append(key, value);
        return fetch('http://127.0.0.1:' + server.address().port + '/api/manager/tree/import.gedcom/commit', {
            method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form,
        });
    }
    const response = await post();
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).created, { people: 2, families: 1, children: 1 });
    assert.equal((await (await post()).json()).replayed, true);
});
