process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.AUTH_ACCOUNT_CACHE_TTL_MS = '0';

const test = require('node:test');
const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { createMockDb } = require('./helpers.mockDb');
const { invalidateAccountCache } = require('../src/middleware/authMiddleware');
const { publicRouter, adminRouter } = require('../src/modules/site-content/siteContent.routes');
const service = require('../src/modules/site-content/siteContent.service');

const sign = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '1h' });
const ROLES = { 1: 1, 2: 2, 3: 3 }; // account id -> role_id

// DB giả có trạng thái, đủ cho các câu SQL mà module trang chủ dùng.
function createLandingDb({ missingTable = false, noContentColumn = false } = {}) {
    const state = { sections: [], items: [], sectionSeq: 0, itemSeq: 0 };
    const missing = () => Object.assign(new Error("Table 'landing_sections' doesn't exist"), { code: 'ER_NO_SUCH_TABLE' });
    const mock = createMockDb(async (sql, params) => {
        if (/FROM accounts/.test(sql)) return [[{ id: params[0], role_id: ROLES[params[0]], status: 'active' }]];
        if (/FROM archived_members/.test(sql)) return [[]];
        if (/landing_/.test(sql) && missingTable) throw missing();
        let m;
        if (noContentColumn && /^(INSERT INTO|UPDATE|SELECT id, .*FROM) landing_items/.test(sql) && /content_(vi|en)/.test(sql)) {
            throw Object.assign(new Error("Unknown column 'content_vi' in 'field list'"), { code: 'ER_BAD_FIELD_ERROR' });
        }
        if (/^SELECT \* FROM landing_items WHERE id/.test(sql)) return [state.items.filter((i) => i.id === Number(params[0]))];
        if (/^SELECT section_key(, is_visible, items_custom)? FROM landing_sections WHERE id/.test(sql)) return [state.sections.filter((s) => s.id === params[0])];
        if (/^SELECT \* FROM landing_sections/.test(sql)) return [[...state.sections].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)];
        if ((m = /^SELECT (.*) FROM landing_items ORDER BY/.exec(sql))) {
            const rows = [...state.items].sort((a, b) => a.section_id - b.section_id || a.sort_order - b.sort_order || a.id - b.id);
            if (m[1] === '*') return [rows];
            const columns = m[1].split(', (')[0].split(', ');
            return [rows.map((row) => ({
                ...Object.fromEntries(columns.map((column) => [column, row[column] ?? null])),
                has_content: Number(Boolean(row.content_vi || row.content_en)),
            }))];
        }
        if (/^INSERT IGNORE INTO landing_sections/.test(sql)) {
            if (!state.sections.some((s) => s.section_key === params[0])) {
                state.sections.push({ id: ++state.sectionSeq, section_key: params[0], sort_order: params[1], is_visible: 1, items_custom: 0, updated_by: params[2] });
            }
            return [{}];
        }
        if (/^SELECT id FROM landing_sections WHERE section_key/.test(sql)) return [state.sections.filter((s) => s.section_key === params[0]).map((s) => ({ id: s.id }))];
        if (/^INSERT INTO landing_sections/.test(sql)) {
            const cols = /\(([^)]*)\) VALUES/.exec(sql)[1].split(',').map((c) => c.trim());
            const row = { id: ++state.sectionSeq, is_visible: 1 };
            cols.forEach((c, i) => { row[c] = params[i]; });
            state.sections.push(row);
            return [{ insertId: row.id }];
        }
        if ((m = /^UPDATE landing_sections SET (.*) WHERE id = \?$/.exec(sql))) {
            const row = state.sections.find((s) => s.id === params[params.length - 1]);
            const sets = m[1].split(',').map((x) => x.trim());
            let p = 0;
            for (const set of sets) {
                if (/= \?$/.test(set)) row[set.split(' ')[0]] = params[p++];
                else if (/items_custom = 1/.test(set)) row.items_custom = 1;
            }
            return [{}];
        }
        if (/^DELETE FROM landing_sections WHERE id/.test(sql)) { state.sections = state.sections.filter((s) => s.id !== params[0]); return [{}]; }
        if (/^DELETE FROM landing_items WHERE section_id/.test(sql)) { state.items = state.items.filter((i) => i.section_id !== params[0]); return [{}]; }
        if (/^DELETE FROM landing_items WHERE id/.test(sql)) { state.items = state.items.filter((i) => i.id !== params[0]); return [{}]; }
        if (/^SELECT COALESCE\(MAX\(sort_order\)/.test(sql)) return [[{ max_order: Math.max(0, ...state.items.filter((i) => i.section_id === params[0]).map((i) => i.sort_order)) }]];
        if (/^SELECT id, section_id FROM landing_items WHERE id/.test(sql)) return [state.items.filter((i) => i.id === Number(params[0])).map((i) => ({ id: i.id, section_id: i.section_id }))];
        if (/^SELECT id FROM landing_items WHERE section_id/.test(sql)) return [state.items.filter((i) => i.section_id === params[0]).map((i) => ({ id: i.id }))];
        if (/^INSERT INTO landing_items/.test(sql)) {
            const cols = /\(([^)]*)\) VALUES/.exec(sql)[1].split(',').map((c) => c.trim());
            const row = { id: ++state.itemSeq, is_visible: 1 };
            cols.forEach((c, i) => { row[c] = params[i]; });
            state.items.push(row);
            return [{ insertId: row.id }];
        }
        if (/^UPDATE landing_items SET sort_order = \? WHERE id = \? AND section_id/.test(sql)) {
            state.items.find((i) => i.id === params[1]).sort_order = params[0];
            return [{}];
        }
        if ((m = /^UPDATE landing_items SET (.*) WHERE id = \?$/.exec(sql))) {
            const row = state.items.find((i) => i.id === Number(params[params.length - 1]));
            m[1].split(',').map((x) => x.trim().split(' ')[0]).forEach((c, i) => { row[c] = params[i]; });
            return [{}];
        }
        throw new Error(`SQL chưa được giả lập: ${sql}`);
    });
    return { state, mock };
}

async function withServer(fn) {
    const app = express();
    app.use(express.json());
    app.use('/api/public', publicRouter);
    app.use('/api/admin/landing', adminRouter);
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = async (method, path, { token, body } = {}) => {
        const res = await fetch(base + path, {
            method,
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, body: await res.json().catch(() => null) };
    };
    try { await fn(call); } finally { await new Promise((resolve) => server.close(resolve)); }
}

test.beforeEach(() => { invalidateAccountCache(); service.invalidateLandingCache(); });

module.exports = { createLandingDb, withServer, sign, service };
