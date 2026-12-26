// Mã đặt lại mật khẩu gồm 6 số, chỉ được thử vài lần: gửi nhiều yêu cầu cùng lúc không được thử nhiều hơn.
const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const auth = require('../src/modules/auth/auth.controller');

const MAX = 5;

function fixture() {
    const token = { account_id: 82, code_hash: bcrypt.hashSync('123456', 4), expires_at: new Date(Date.now() + 60000), failed_attempts: 0, account_email: 'an@example.org' };
    const state = { token };
    const mock = createMockDb((sql, params) => {
        if (/FROM password_reset_tokens prt/.test(sql)) return [state.token ? [{ ...state.token }] : []];
        if (/^DELETE FROM password_reset_tokens/.test(sql)) state.token = null;
        if (/^UPDATE password_reset_tokens/.test(sql)) {
            if (!/failed_attempts = failed_attempts \+ 1/.test(sql)) { state.token.failed_attempts = params[0]; return [{ affectedRows: 1 }]; }
            if (!state.token || state.token.failed_attempts >= MAX) return [{ affectedRows: 0 }];
            state.token.failed_attempts += 1;
        }
        return [{ affectedRows: 1 }];
    });
    return { mock, state };
}

async function reset(code) {
    const res = mockRes();
    await auth.resetPasswordWithCode({ body: { email: 'an@example.org', code, new_password: 'Mat-Khau-Moi#2026' } }, res);
    return res;
}

test('hai mươi lần đoán sai gửi cùng lúc: chỉ năm lần được so mã', async (t) => {
    const compare = t.mock.method(bcrypt, 'compare');
    const { state } = fixture();
    const realHash = state.token.code_hash;
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => reset(String(200000 + i))));
    assert.ok(results.every((res) => res.statusCode === 400));
    assert.equal(compare.mock.calls.filter((call) => call.arguments[1] === realHash).length, MAX);
});

test('đoán lần lượt: sau năm lần sai thì mã đúng cũng không dùng được', async () => {
    const { mock } = fixture();
    for (let i = 1; i <= MAX; i++) await reset(`20000${i}`);
    const late = await reset('123456');
    assert.equal(late.statusCode, 400);
    assert.match(late.body.message, /yêu cầu mã mới/);
    assert.equal(mock.find(/^UPDATE accounts/).length, 0);
});

test('mã đúng ở lần thử cuối vẫn đặt lại được mật khẩu', async () => {
    const { state } = fixture();
    state.token.failed_attempts = MAX - 1;
    assert.equal((await reset('123456')).statusCode, 200);
    assert.equal(state.token, null, 'mã bị xóa sau khi dùng');
});

test('email không có mã, mã sai, hết lượt thử và mã hết hạn trả lời y hệt nhau, đều tốn một lần so mã', async (t) => {
    const compare = t.mock.method(bcrypt, 'compare');
    const cases = [
        (state) => { state.token = null; },
        () => {},
        (state) => { state.token.failed_attempts = MAX; },
        (state) => { state.token.expires_at = new Date(Date.now() - 1000); },
    ];
    const answers = [];
    for (const change of cases) {
        change(fixture().state);
        const res = await reset('200001');
        answers.push([res.statusCode, res.body]);
    }
    for (const answer of answers) assert.deepEqual(answer, answers[0]);
    assert.equal(answers[0][0], 400);
    assert.equal(compare.mock.callCount(), cases.length);
});
