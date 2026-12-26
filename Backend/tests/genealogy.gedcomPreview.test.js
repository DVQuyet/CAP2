const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');
const { createMockDb } = require('./helpers.mockDb');
const { MAX_BYTES } = require('../src/modules/genealogy/gedcomParser');
const router = require('../src/modules/manager/manager.routes');

test('HTTP multipart: quyền, giới hạn, UTF-8, ứng viên cùng họ và chỉ SELECT', async (t) => {
    process.env.JWT_SECRET = 'gedcom-preview-test-only';
    const usage = { people: 3 };
    const fake = createMockDb((sql, params) => {
        assert.match(sql, /^SELECT /);
        if (sql.includes('FROM accounts WHERE id')) return [[{ id: params[0], role_id: params[0], status: 'active' }]];
        if (sql.includes('FROM archived_members WHERE')) return [[]];
        if (sql.includes('SELECT p.clan_id FROM accounts')) return [[{ clan_id: 8 }]];
        if (sql.includes('FROM clans WHERE')) return [params[0] === 8 ? [{ id: 8 }] : []];
        if (sql.includes('FROM people p WHERE') || sql.includes('FROM families WHERE') || sql.includes('FROM children c')) return [[]];
        if (sql.includes('FROM subscriptions')) return [[{ status: 'free', person_limit: 20, account_limit: 10, plan_name: 'Free' }]];
        if (/COUNT\(/.test(sql)) return [[{ current_people: usage.people, current_accounts: 0 }]];
        assert.match(sql, /WHERE p.clan_id = \? AND am.id IS NULL/);
        assert.deepEqual(params, [8]);
        return [[{ id: 1, display_name: 'Đinh Văn Ba' }]];
    });
    const app = express();
    app.use('/api/manager', router);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/api/manager/tree/import.gedcom/preview';
    const valid = '0 HEAD\n0 @I1@ INDI\n1 NAME Văn Ba /Đinh/\n0 @I2@ INDI\n1 NAME Van Ba /Dinh/\n0 TRLR';
    async function post(id, file = valid, clan, query = '', commit = false) {
        const form = new FormData();
        form.append('file', new Blob([file]), 'tree.ged');
        if (clan) form.append('clan_id', clan);
        if (commit) {
            form.append('preview_hash', '0'.repeat(64));
            form.append('idempotency_key', 'test-key');
        }
        return fetch((commit ? url.replace('/preview', '/commit') : url) + query, { method: 'POST', body: form, headers: {
            Authorization: 'Bearer ' + jwt.sign({ id }, process.env.JWT_SECRET),
        } });
    }
    assert.equal((await post(3, valid, '8', '', true)).status, 403);
    assert.equal((await post(2, valid, '9', '', true)).status, 403);
    assert.equal((await post(3)).status, 403);
    assert.equal((await post(2, valid, '9')).status, 403);
    assert.equal((await post(2, valid, '8', '?clan_id=9')).status, 403);
    assert.equal((await post(1)).status, 400);
    assert.equal((await post(1, valid, '9')).status, 404);
    assert.equal((await post(2, Buffer.alloc(MAX_BYTES + 1))).status, 413);
    const bad = await post(2, Buffer.from([0xc3, 0x28]));
    assert.equal(bad.status, 400);
    const problem = await bad.json();
    assert.equal(problem.code, 'ENCODING');
    assert.equal(problem.line, 1);
    for (const response of [await post(1, valid, '8'), await post(2)]) {
        assert.equal(response.status, 200);
        const body = await response.json();
        assert.equal(body.clan_id, 8);
        assert.match(body.preview_hash, /^[0-9a-f]{64}$/);
        assert.equal(body.people.length, 2);
        assert.deepEqual(body.families, []);
        assert.deepEqual(body.warnings, []);
        const row = body.duplicates.find((d) => d.importRef === '@I1@');
        assert.ok(row.candidates.some((c) => c.id === 1));
        assert.ok(row.candidates.some((c) => c.importRef === '@I2@'));
        assert.deepEqual(body.plan_limit, { ok: true, code: null, incoming: 2, over_by: 0, plan_name: 'Free', person_limit: 20, current_people: 3 });
    }
    // Tệp hai người, gói chỉ còn một chỗ: vẫn xem trước được, báo rõ vượt một người và không đổi mã xem trước.
    const before = (await (await post(1, valid, '8')).json()).preview_hash;
    usage.people = 19;
    const full = await (await post(1, valid, '8')).json();
    assert.deepEqual([full.plan_limit.ok, full.plan_limit.over_by, full.plan_limit.code], [false, 1, 'PERSON_LIMIT_REACHED']);
    assert.match(full.warnings[0].message, /tối đa 20 người.*đang có 19 người.*vượt 1 người/);
    assert.equal(full.preview_hash, before);
    assert.ok(fake.calls.every(({ sql }) => sql.startsWith('SELECT ') || ['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)));
});
