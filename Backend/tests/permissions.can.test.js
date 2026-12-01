// Q-5: bảng quyền ở config/permissions.js — can(user, action) và các hàm vai trò.
const test = require('node:test');
const assert = require('assert');
const {
    PERMISSIONS, ADMIN, MANAGER, MEMBER, can, isAdmin, isManager, isMember, isRoleId, roleNameOfId, roleOf, rolesFor,
} = require('../src/config/permissions');

const admin = { role_id: 1 };
const manager = { role_id: 2 };
const member = { role_id: 3 };

test('can: mỗi hành động chỉ cho đúng các vai trò khai trong bảng', () => {
    for (const [action, roles] of Object.entries(PERMISSIONS)) {
        assert.strictEqual(can(admin, action), roles.includes(ADMIN), `admin / ${action}`);
        assert.strictEqual(can(manager, action), roles.includes(MANAGER), `manager / ${action}`);
        assert.strictEqual(can(member, action), roles.includes(MEMBER), `member / ${action}`);
    }
});

test('can: không có người dùng hoặc vai trò lạ thì từ chối', () => {
    for (const user of [null, undefined, {}, { role_id: 9 }, { role_id: 'abc' }, { role_name: 'root' }]) {
        assert.strictEqual(can(user, 'clan.manage'), false);
        assert.strictEqual(isAdmin(user), false);
        assert.strictEqual(isManager(user), false);
        assert.strictEqual(isMember(user), false);
    }
});

test('can: hành động chưa khai trong bảng là lỗi, không âm thầm từ chối', () => {
    assert.throws(() => can(admin, 'khong.co'), /chưa khai/);
    assert.throws(() => rolesFor('khong.co'), /chưa khai/);
});

test('roleOf: ưu tiên role_id, role_id là chuỗi số vẫn đúng, thiếu thì đọc role_name hoặc role', () => {
    assert.strictEqual(roleOf({ role_id: '2' }), MANAGER);
    assert.strictEqual(roleOf({ role_id: 3, role_name: 'admin' }), MEMBER);
    assert.strictEqual(roleOf({ role_name: 'Admin' }), ADMIN);
    assert.strictEqual(roleOf({ role: 'manager' }), MANAGER);
});

test('isRoleId / roleNameOfId: so vai trò của tài khoản khác lấy từ DB', () => {
    assert.strictEqual(isRoleId(3, MEMBER), true);
    assert.strictEqual(isRoleId('1', ADMIN), true);
    assert.strictEqual(isRoleId(null, MEMBER), false);
    assert.strictEqual(isRoleId(NaN, MEMBER), false);
    assert.strictEqual(roleNameOfId(''), null);
    assert.strictEqual(roleNameOfId(7), null);
});

test('member không có quyền sửa cây tự do, xem liên hệ hay quan hệ nhạy cảm', () => {
    for (const action of ['tree.editAll', 'tree.viewSensitive', 'people.viewContacts', 'content.autoApprove', 'clan.manage']) {
        assert.strictEqual(can(member, action), false, action);
        assert.strictEqual(can(manager, action), true, action);
    }
    assert.strictEqual(can(manager, 'system.admin'), false);
    assert.strictEqual(can(admin, 'system.admin'), true);
});

test('không còn phép so role_id với số ngoài config/', () => {
    const fs = require('fs');
    const path = require('path');
    const roots = [path.join(__dirname, '..', 'src'), path.join(__dirname, '..', '..', 'voice', 'backend')];
    const bad = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) { if (entry.name !== 'config') walk(full); continue; }
            if (!entry.name.endsWith('.js')) continue;
            fs.readFileSync(full, 'utf8').split(/\r?\n/).forEach((line, i) => {
                if (/role_?[iI]d\)?\s*[!=]==?\s*[0-9]/.test(line) || /\[1, ?2\]\.includes/.test(line)) bad.push(`${full}:${i + 1}`);
            });
        }
    };
    roots.forEach(walk);
    assert.deepStrictEqual(bad, []);
});
