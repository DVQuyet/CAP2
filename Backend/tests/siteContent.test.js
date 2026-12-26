const test = require('node:test');
const assert = require('assert');
const { createLandingDb, withServer, sign, service } = require('./helpers.siteContent');

test('công khai: chưa có dữ liệu trả content null (dùng i18n mặc định)', async () => {
    createLandingDb();
    await withServer(async (call) => {
        const res = await call('GET', '/api/public/landing?lang=vi');
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.content, null);
    });
});

test('công khai: thiếu bảng (chưa migrate) vẫn trả null, không lỗi', async () => {
    createLandingDb({ missingTable: true });
    await withServer(async (call) => {
        const res = await call('GET', '/api/public/landing');
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.content, null);
    });
});

test('admin: thiếu bảng -> GET báo tableMissing, ghi trả 503', async () => {
    createLandingDb({ missingTable: true });
    await withServer(async (call) => {
        const list = await call('GET', '/api/admin/landing', { token: sign(1) });
        assert.strictEqual(list.status, 200);
        assert.strictEqual(list.body.tableMissing, true);
        const write = await call('PUT', '/api/admin/landing/sections/hero', { token: sign(1), body: { title_vi: 'x' } });
        assert.strictEqual(write.status, 503);
    });
});

test('chỉ admin: không token 401, manager/member 403', async () => {
    createLandingDb();
    await withServer(async (call) => {
        assert.strictEqual((await call('GET', '/api/admin/landing')).status, 401);
        for (const id of [2, 3]) {
            assert.strictEqual((await call('GET', '/api/admin/landing', { token: sign(id) })).status, 403);
            assert.strictEqual((await call('PUT', '/api/admin/landing/sections/hero', { token: sign(id), body: {} })).status, 403);
            assert.strictEqual((await call('POST', '/api/admin/landing/sections/stats/items', { token: sign(id), body: {} })).status, 403);
            assert.strictEqual((await call('DELETE', '/api/admin/landing/items/1', { token: sign(id) })).status, 403);
            assert.strictEqual((await call('POST', '/api/admin/landing/seed', { token: sign(id), body: {} })).status, 403);
        }
        assert.strictEqual((await call('GET', '/api/admin/landing', { token: sign(1) })).status, 200);
    });
});

test('validation: javascript:, độ dài, key lạ, id sai', async () => {
    createLandingDb();
    await withServer(async (call) => {
        const token = sign(1);
        const bad = async (method, path, body) => assert.strictEqual((await call(method, path, { token, body })).status, 400, `${method} ${path} ${JSON.stringify(body).slice(0, 60)}`);
        await bad('POST', '/api/admin/landing/sections/stats/items', { link_url: 'javascript:alert(1)' });
        await bad('POST', '/api/admin/landing/sections/stats/items', { link_url: '//evil.com/x' });
        await bad('POST', '/api/admin/landing/sections/stats/items', { image_url: 'data:text/html;base64,AAAA' });
        await bad('POST', '/api/admin/landing/sections/stats/items', { title_vi: 'a'.repeat(501) });
        await bad('POST', '/api/admin/landing/sections/stats/items', { icon: 'bad icon!' });
        await bad('PUT', '/api/admin/landing/sections/unknown', { title_vi: 'x' });
        await bad('PUT', '/api/admin/landing/sections/hero', { image_url: 'JavaScript:alert(1)' });
        await bad('PUT', '/api/admin/landing/items/abc', { title_vi: 'x' });
        await bad('PUT', '/api/admin/landing/sections/order', { keys: ['hero', 'nope'] });
        await bad('POST', '/api/admin/landing/seed', { sections: [] });
        const ok = await call('POST', '/api/admin/landing/sections/stats/items', { token, body: { link_url: '/clan-register', image_url: 'https://x.test/a.png', title_vi: 'ok' } });
        assert.strictEqual(ok.status, 201);
    });
});

test('CRUD + thứ tự + ẩn/hiện: công khai chỉ thấy mục hiển thị theo đúng thứ tự', async () => {
    const { state } = createLandingDb();
    await withServer(async (call) => {
        const token = sign(1);
        const a = (await call('POST', '/api/admin/landing/sections/stats/items', { token, body: { title_vi: 'Dòng họ', title_en: 'Clans', meta_vi: '1,200+', meta_en: '1,200+' } })).body.id;
        const b = (await call('POST', '/api/admin/landing/sections/stats/items', { token, body: { title_vi: 'Thành viên <b>x</b>', meta_vi: '500k+' } })).body.id;
        const c = (await call('POST', '/api/admin/landing/sections/stats/items', { token, body: { title_vi: 'Ẩn', is_visible: false } })).body.id;
        assert.ok(a && b && c);
        // Làm sạch HTML khi lưu.
        assert.strictEqual(state.items.find((i) => i.id === b).title_vi, 'Thành viên x');

        let pub = (await call('GET', '/api/public/landing?lang=vi')).body.content;
        assert.deepStrictEqual(pub.sections.stats.items.map((i) => i.title), ['Dòng họ', 'Thành viên x']);
        // Thiếu bản tiếng Anh -> lấy tiếng Việt.
        pub = (await call('GET', '/api/public/landing?lang=en')).body.content;
        assert.deepStrictEqual(pub.sections.stats.items.map((i) => i.title), ['Clans', 'Thành viên x']);

        // Đổi thứ tự: cache phải bị xóa.
        assert.strictEqual((await call('PUT', '/api/admin/landing/sections/stats/items/order', { token, body: { ids: [b, a, c, 999] } })).status, 200);
        pub = (await call('GET', '/api/public/landing?lang=vi')).body.content;
        assert.deepStrictEqual(pub.sections.stats.items.map((i) => i.id), [b, a]);

        // Hiện mục ẩn, sửa, xóa.
        assert.strictEqual((await call('PUT', `/api/admin/landing/items/${c}`, { token, body: { is_visible: true, title_vi: 'Hiện' } })).status, 200);
        pub = (await call('GET', '/api/public/landing?lang=vi')).body.content;
        assert.deepStrictEqual(pub.sections.stats.items.map((i) => i.title), ['Thành viên x', 'Dòng họ', 'Hiện']);
        assert.strictEqual((await call('DELETE', `/api/admin/landing/items/${a}`, { token })).status, 200);
        assert.strictEqual((await call('DELETE', `/api/admin/landing/items/${a}`, { token })).status, 404);
        pub = (await call('GET', '/api/public/landing?lang=vi')).body.content;
        assert.strictEqual(pub.sections.stats.items.length, 2);

        // Admin thấy cả mục ẩn.
        await call('PUT', `/api/admin/landing/items/${c}`, { token, body: { is_visible: false } });
        const adminList = (await call('GET', '/api/admin/landing', { token })).body;
        assert.strictEqual(adminList.sections[0].items.length, 2);
        assert.strictEqual(adminList.sections[0].items.some((i) => i.is_visible === false), true);
    });
});

test('mục ẩn không lộ nội dung; sắp xếp mục; khôi phục mặc định', async () => {
    const { state } = createLandingDb();
    await withServer(async (call) => {
        const token = sign(1);
        await call('PUT', '/api/admin/landing/sections/about', { token, body: { title_vi: 'Tiêu đề', quote_vi: 'Trích dẫn', image_url: '/uploads/a.png' } });
        await call('PUT', '/api/admin/landing/sections/hero', { token, body: { title_vi: 'Hero\nDòng 2', is_visible: false } });
        let pub = (await call('GET', '/api/public/landing')).body.content;
        assert.strictEqual(pub.sections.hero.visible, false);
        assert.strictEqual(pub.sections.hero.title, undefined);
        assert.strictEqual(pub.sections.about.title, 'Tiêu đề');
        assert.strictEqual(pub.sections.about.tag, '');
        assert.strictEqual(pub.sections.about.items_custom, false);

        assert.strictEqual((await call('PUT', '/api/admin/landing/sections/order', { token, body: { keys: ['about', 'hero'] } })).status, 200);
        pub = (await call('GET', '/api/public/landing')).body.content;
        assert.deepStrictEqual(pub.order, ['about', 'hero']);

        // Khôi phục mặc định xóa dòng mục + các mục con; hết dòng nào thì trả null.
        await call('POST', '/api/admin/landing/sections/about/items', { token, body: { title_vi: 'x' } });
        assert.strictEqual((await call('DELETE', '/api/admin/landing/sections/about', { token })).status, 200);
        assert.strictEqual(state.items.length, 0);
        assert.strictEqual((await call('DELETE', '/api/admin/landing/sections/hero', { token })).status, 200);
        assert.strictEqual((await call('GET', '/api/public/landing')).body.content, null);
    });
});

test('cache công khai: đọc lần hai không chạm DB, ghi của admin xóa cache', async () => {
    const { mock } = createLandingDb();
    await withServer(async (call) => {
        await call('GET', '/api/public/landing');
        const reads = () => mock.find(/^SELECT \* FROM landing_sections/).length;
        const before = reads();
        await call('GET', '/api/public/landing');
        assert.strictEqual(reads(), before);
        await call('PUT', '/api/admin/landing/sections/hero', { token: sign(1), body: { title_vi: 'Mới' } });
        const pub = (await call('GET', '/api/public/landing')).body.content;
        assert.strictEqual(pub.sections.hero.title, 'Mới');
        assert.strictEqual(reads(), before + 1);
    });
});

test('seed: tạo mục chưa có, bỏ qua mục đã có, overwrite thay thế', async () => {
    const { state } = createLandingDb();
    await withServer(async (call) => {
        const token = sign(1);
        const payload = (title) => ({
            sections: [
                { section_key: 'features', title_vi: title, title_en: 'T', items: [{ title_vi: 'A', icon: 'bolt' }, { title_vi: 'B' }] },
                { section_key: 'about', title_vi: 'Giới thiệu' },
            ],
        });
        let res = await call('POST', '/api/admin/landing/seed', { token, body: payload('Một') });
        assert.deepStrictEqual(res.body.seeded, ['features', 'about']);
        assert.strictEqual(state.items.length, 2);
        assert.strictEqual(state.sections.find((s) => s.section_key === 'features').items_custom, 1);
        assert.strictEqual(state.sections.find((s) => s.section_key === 'about').items_custom, 0);

        res = await call('POST', '/api/admin/landing/seed', { token, body: payload('Hai') });
        assert.deepStrictEqual(res.body.skipped, ['features', 'about']);
        assert.strictEqual(state.sections.find((s) => s.section_key === 'features').title_vi, 'Một');

        res = await call('POST', '/api/admin/landing/seed', { token, body: { ...payload('Ba'), overwrite: true } });
        assert.deepStrictEqual(res.body.seeded, ['features', 'about']);
        assert.strictEqual(state.sections.find((s) => s.section_key === 'features').title_vi, 'Ba');
        assert.strictEqual(state.items.length, 2);

        // Seed có link nguy hiểm bị từ chối.
        res = await call('POST', '/api/admin/landing/seed', { token, body: { sections: [{ section_key: 'hero', items: [{ link_url: 'javascript:1' }] }] } });
        assert.strictEqual(res.status, 400);
    });
});

test('sanitizePlainText / isSafeUrl', () => {
    assert.strictEqual(service.sanitizePlainText('Gìn giữ<br />cội nguồn'), 'Gìn giữ\ncội nguồn');
    assert.strictEqual(service.sanitizePlainText('<script>alert(1)</script>Xin chào'), 'alert(1)Xin chào');
    assert.strictEqual(service.sanitizePlainText('a < b và c > d'), 'a < b và c > d');
    assert.strictEqual(service.isSafeUrl('/tin-tuc'), true);
    assert.strictEqual(service.isSafeUrl('https://a.test/x?y=1'), true);
    for (const bad of ['javascript:alert(1)', '//evil.com', 'ftp://x', 'data:text/html,x', ' vbscript:x']) assert.strictEqual(service.isSafeUrl(bad), false, bad);
});
