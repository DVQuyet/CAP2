process.env.JWT_SECRET = 'test-secret';
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const db = require('../src/config/db');
const mail = require('../src/shared/utils/email');
const { createInvitation, acceptInvitation } = require('../src/modules/invitations/invitation.controller');

function fixture(t) {
    const state = seedTwoClans(createSqliteDb());
    t.after(() => state.sqlite.close());
    state.sqlite.exec("UPDATE accounts SET status = 'pending', email = ' TK12@example.test ' WHERE id = 12");
    state.insert('subscriptions', { clan_id: 3, plan_id: 1, status: 'active' });
    t.mock.method(mail, 'isSmtpConfigured', () => false);
    const events = [];
    const invite = () => call(state, createInvitation, 20, { body: { email: 'tk12@example.test' } });
    const accept = (token, password = 'Matkhau4789!') => call(state, acceptInvitation, null, {
        body: { token, password, confirm_password: password }, events,
    });
    const statuses = () => state.all('SELECT status FROM invitations ORDER BY id').map(row => row.status);
    return { state, events, invite, accept, statuses };
}

const tokenOf = res => new URL(res.body.invite_link).searchParams.get('token');

// SQLite dùng một kết nối. Mô phỏng lượt thứ hai chờ khóa của lượt đầu ở SELECT FOR UPDATE,
// chỉ mở giao dịch SQLite thứ hai sau khi lượt đầu đã commit hoặc rollback.
async function overlapAccepts(t, failFirst, onWait = () => {}) {
    const first = await db.getConnection();
    const second = await db.getConnection();
    const waiting = Promise.withResolvers();
    const released = Promise.withResolvers();
    const begin = second.beginTransaction;
    const query = second.query;
    let lockSql;
    second.beginTransaction = async () => {
        second.query = async (sql, params) => {
            lockSql = sql;
            onWait();
            waiting.resolve();
            await released.promise;
            await begin();
            second.query = query;
            return query(sql, params);
        };
    };
    const commit = first.commit;
    first.commit = async () => {
        await waiting.promise;
        if (failFirst) throw new Error('fixture commit');
        await commit();
    };
    first.release = () => released.resolve();
    const queue = [first, second];
    t.mock.method(db, 'getConnection', async () => queue.shift(), { times: 2 });
    return () => assert.match(lockSql, /FROM invitations\s+WHERE token_hash = \?\s+LIMIT 1\s+FOR UPDATE/i);
}

function deadlock() {
    return Object.assign(new Error('fixture deadlock'), { code: 'ER_LOCK_DEADLOCK' });
}

// Cho lượt cạnh tranh ghi xong giữa lúc hoàn tác và lúc mở lại giao dịch.
function interruptRevocation(state, competingRequest) {
    const before = state.before;
    let interrupted = false;
    state.before = async sql => {
        if (!interrupted && /^UPDATE invitations SET status = CASE/.test(sql)) {
            interrupted = true;
            throw deadlock();
        }
        if (interrupted && /^SET TRANSACTION/.test(sql)) {
            state.before = before;
            await competingRequest();
        }
        await before?.(sql);
    };
}

module.exports = { fixture, tokenOf, overlapAccepts, deadlock, interruptRevocation };
