// Q-6: ma trận quyền ở cổng route. Mỗi route (ghi lẫn đọc, kể cả route trả dữ liệu người) được gọi bằng 5 loại người dùng
// (chưa đăng nhập, member họ A, manager họ A, manager họ B, admin) trên DB giả; kỳ vọng lấy từ bảng quyền
// (config/permissions.js) qua khai báo của từng route (config/routePermissions.js). Controller không chạy:
// chỉ middleware đứng trước handler (verifyToken, checkRole, schema, giới hạn tốc độ) được thử.
// Thêm route mà quên khai quyền thì test đỏ. Phạm vi dòng họ (manager B không sửa được họ A) do service kiểm,
// được thử ở tests-integration; ở cổng route manager A và B cho kết quả như nhau, test khẳng định điều đó.
const test = require('node:test');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { PERMISSIONS, roleOf } = require('../src/config/permissions');
const ROUTE_PERMISSIONS = require('../src/config/routePermissions');
const { installMockDb, probeRoute, USERS } = require('./helpers.routeProbe');
const { MOUNTS, listRoutes, serverMounts } = require('./helpers.routeTable');

installMockDb();
const routes = listRoutes();
const keyOf = (r) => `${r.method} ${r.path}`;
const passed = (status) => status !== 401 && status !== 403;

const declared = new Map();
for (const [group, list] of Object.entries(ROUTE_PERMISSIONS)) {
    for (const key of list) declared.set(key, [...(declared.get(key) || []), group]);
}

const roleOfUser = (name) => roleOf({ role_id: USERS[name].roleId });
const expectedPass = (group, name) => {
    if (group === 'public') return true;
    if (name === 'anonymous') return false;
    if (group === 'authenticated') return true;
    return PERMISSIONS[group].includes(roleOfUser(name));
};

test('mọi nhóm trong routePermissions là public, authenticated hoặc một nhóm route.* của bảng quyền', () => {
    for (const group of Object.keys(ROUTE_PERMISSIONS)) {
        assert.ok(group === 'public' || group === 'authenticated' || (group.startsWith('route.') && PERMISSIONS[group]), group);
    }
});

test('router mount trong server.js khớp danh sách mà ma trận quét (thêm router mới phải thêm vào MOUNTS)', () => {
    const inServer = [...new Set(serverMounts())].sort();
    const inTest = [...new Set(MOUNTS.map(([prefix]) => prefix))].sort();
    assert.deepStrictEqual(inTest, inServer);
});

test('server.js không có route riêng ngoài health và hai route upload, và route upload cần đăng nhập', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
    const inline = [...src.matchAll(/^app\.(get|post|put|patch|delete)\('(\/api[^']*)'([^\n]*)/gm)];
    assert.deepStrictEqual(inline.map((m) => m[2]).sort(), ['/api/health', '/api/upload', '/api/upload-memory-media']);
    for (const m of inline.filter((x) => x[2] !== '/api/health')) assert.match(m[3], /verifyToken/, m[2]);
});

test('mọi route đều khai quyền đúng một nhóm, và không còn khai cho route đã bỏ', () => {
    const actual = new Set(routes.map(keyOf));
    const missing = [...actual].filter((k) => !declared.has(k));
    const stale = [...declared.keys()].filter((k) => !actual.has(k));
    const dup = [...declared].filter(([, groups]) => groups.length > 1).map(([k]) => k);
    assert.deepStrictEqual(missing, [], 'route chưa khai trong config/routePermissions.js');
    assert.deepStrictEqual(stale, [], 'khai báo cho route không còn tồn tại');
    assert.deepStrictEqual(dup, [], 'route khai ở nhiều nhóm');
});

test('ma trận 5 loại người dùng × mọi route khớp bảng quyền', async () => {
    const wrong = [];
    for (const route of routes) {
        const group = (declared.get(keyOf(route)) || [])[0];
        if (!group) continue; // đã báo ở test trên
        const got = await probeRoute(route);
        for (const name of Object.keys(USERS)) {
            const want = expectedPass(group, name);
            if (passed(got[name]) !== want) wrong.push(`${keyOf(route)} [${group}] ${USERS[name].label}: ${got[name]}, mong ${want ? 'qua cổng' : '401/403'}`);
        }
        assert.strictEqual(got.managerA === 403, got.managerB === 403, `${keyOf(route)}: manager họ A và B khác nhau ở cổng`);
        if (group !== 'public') assert.strictEqual(got.anonymous, 401, `${keyOf(route)}: chưa đăng nhập phải nhận 401`);
        if (group.startsWith('route.')) {
            for (const name of ['memberA', 'managerA', 'managerB', 'admin']) {
                if (!expectedPass(group, name)) assert.strictEqual(got[name], 403, `${keyOf(route)} ${USERS[name].label}`);
            }
        }
    }
    assert.deepStrictEqual(wrong, []);
});
