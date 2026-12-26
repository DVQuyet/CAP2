// Quyền xem file theo dữ liệu đang dùng file, chạy SQL thật: file cũ trong /uploads, media thiếu dòng họ, kỷ niệm riêng tư, minh chứng quỹ.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startServer } = require('./helpers/server');
const { db, createTempClan, createTempPerson, createTempAccount, api, login, cleanupAll } = require('./helpers/fixtures');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const uploads = path.join(__dirname, '../uploads');
const hadUploads = fs.existsSync(uploads);
const files = [];
const ctx = { tokens: {} };
let server;

const get = async (url, who) => {
    const headers = who ? { Authorization: `Bearer ${ctx.tokens[who]}` } : {};
    return (await fetch(server.baseUrl + url, { headers })).status;
};
const expectAccess = async (url, rules) => {
    for (const [who, status] of Object.entries(rules)) {
        assert.equal(await get(url, who === 'anonymous' ? null : who), status, `${who} xem ${url}`);
    }
};
const insert = async (sql, params) => (await db.query(sql, params))[0].insertId;
const addMedia = (owner, clanId, usage) => insert(
    `INSERT INTO media_files (owner_account_id, clan_id, usage_type, original_filename, mime_type, file_size_bytes, image_data, access_key)
     VALUES (?, ?, ?, 'itest.png', 'image/png', ?, ?, 'k')`, [owner, clanId, usage, PNG.length, PNG]
);
function addFile(name) {
    fs.mkdirSync(uploads, { recursive: true });
    fs.writeFileSync(path.join(uploads, name), PNG);
    files.push(path.join(uploads, name));
}

test.before(async () => {
    server = await startServer({ env: { AUTH_ACCOUNT_CACHE_TTL_MS: '0' } });
    ctx.clanA = await createTempClan('A');
    ctx.clanB = await createTempClan('B');
    for (const [key, role, clanId] of [['author', 'member', ctx.clanA], ['member', 'member', ctx.clanA], ['reader', 'member', ctx.clanA],
        ['manager', 'manager', ctx.clanA], ['outsider', 'manager', ctx.clanB], ['admin', 'admin', null]]) {
        ctx[key] = await createTempAccount({ role, clanId });
        ctx.tokens[key] = await login(server.baseUrl, ctx[key].email, ctx[key].password);
    }
    ctx.person = await createTempPerson({ clanId: ctx.clanA, name: 'Avatar' });
});

test.after(async () => {
    if (server) await server.stop();
    files.forEach((file) => fs.rmSync(file, { force: true }));
    if (!hadUploads) fs.rmSync(uploads, { recursive: true, force: true });
    await cleanupAll();
    await db.end();
});

test('/uploads: ảnh cũ hiện với người cùng họ theo hồ sơ, bài viết, kỷ niệm đang dùng; người khác không xem được', async () => {
    const tag = `itest_${Date.now()}`;
    const names = [`${tag} cụ tổ.png`, `${tag}_100%.png`, `${tag}_c.png`, `${tag}_mo_coi.png`];
    names.forEach(addFile);
    const url = (name) => `/uploads/${encodeURIComponent(name)}`;
    await db.query('UPDATE people SET avatar_url = ? WHERE id = ?', [`https://ten-mien-cu.test${url(names[0])}`, ctx.person]);
    await insert("INSERT INTO posts (clan_id, author_id, description, content, image_url, status) VALUES (?, ?, 'ITEST', 'ITEST', ?, 'approved')",
        [ctx.clanA, ctx.author.personId, url(names[1])]);
    await insert("INSERT INTO family_memories (clan_id, author_account_id, title, media_url, visibility, status) VALUES (?, ?, 'ITEST', ?, 'clan', 'approved')",
        [ctx.clanA, ctx.author.id, `/uploads/${names[2]}`]);
    for (const name of names.slice(0, 3)) {
        await expectAccess(url(name), { member: 200, manager: 200, admin: 200, outsider: 404, anonymous: 404 });
    }
    await expectAccess(url(names[3]), { member: 404, manager: 404, admin: 200 });
    await expectAccess(url(`${tag}.png`), { member: 404 });
});

test('media không ghi dòng họ hoặc do admin tải lên hộ: người trong họ đang dùng vẫn xem được', async () => {
    const byAdmin = await addMedia(ctx.admin.id, null, 'avatar');
    await expectAccess(`/api/media/${byAdmin}`, { member: 404, manager: 404, outsider: 404, admin: 200 });
    await db.query('UPDATE people SET avatar_url = NULL, avatar_media_id = ? WHERE id = ?', [byAdmin, ctx.person]);
    await expectAccess(`/api/media/${byAdmin}`, { member: 200, manager: 200, outsider: 404, anonymous: 404 });
    // Hồ sơ chỉ lưu URL, không có id; id gần giống không được tính.
    const byUrl = await addMedia(ctx.admin.id, null, 'avatar');
    await db.query('UPDATE people SET avatar_url = ?, avatar_media_id = NULL WHERE id = ?', [`http://cu.test/api/media/${byUrl}0?k=k`, ctx.person]);
    await expectAccess(`/api/media/${byUrl}`, { member: 404 });
    await db.query('UPDATE people SET avatar_url = ? WHERE id = ?', [`http://cu.test/api/media/${byUrl}?k=k`, ctx.person]);
    await expectAccess(`/api/media/${byUrl}`, { member: 200, outsider: 404 });
});

test('kỷ niệm riêng tư, chọn người đọc, chờ duyệt: ảnh theo đúng người đọc được kỷ niệm', async () => {
    const add = async (visibility, status) => {
        const media = await addMedia(ctx.author.id, ctx.clanA, 'other');
        const memory = await insert(
            "INSERT INTO family_memories (clan_id, author_account_id, title, media_id, visibility, status) VALUES (?, ?, 'ITEST', ?, ?, ?)",
            [ctx.clanA, ctx.author.id, media, visibility, status]
        );
        return { url: `/api/media/${media}`, memory };
    };
    const everyone = await add('clan', 'approved');
    await expectAccess(everyone.url, { author: 200, member: 200, manager: 200, outsider: 404 });
    // Quyết định 26/12: kỷ niệm riêng tư chỉ chủ đọc được, quản lý và admin cũng không mở được ảnh.
    await expectAccess((await add('private', 'approved')).url, { author: 200, member: 404, manager: 404, admin: 404, outsider: 404 });
    await expectAccess((await add('clan', 'pending')).url, { author: 200, member: 404, manager: 200, outsider: 404 });
    const selected = await add('selected', 'approved');
    await db.query('INSERT INTO family_memory_readers (memory_id, clan_id, reader_person_id) VALUES (?, ?, ?)', [selected.memory, ctx.clanA, ctx.reader.personId]);
    await expectAccess(selected.url, { author: 200, reader: 200, member: 404, manager: 200 });
});

test('ảnh của bài chờ duyệt hoặc bị từ chối: chỉ tác giả và quản lý; duyệt xong thì cả họ', async () => {
    for (const usage of ['post_image', 'other']) {
        const media = await addMedia(ctx.admin.id, ctx.clanA, usage); // không phải tác giả tải lên, để kiểm đúng luật của bài
        const url = `/api/media/${media}`;
        const post = await insert("INSERT INTO posts (clan_id, author_id, description, content, image_media_id, status) VALUES (?, ?, 'ITEST', 'ITEST', ?, 'pending')",
            [ctx.clanA, ctx.author.id, media]);
        const hidden = { author: 200, manager: 200, admin: 200, member: 404, outsider: 404, anonymous: 404 };
        await expectAccess(url, hidden);
        await db.query("UPDATE posts SET status = 'rejected' WHERE id = ?", [post]);
        await expectAccess(url, hidden);
        await db.query("UPDATE posts SET status = 'approved' WHERE id = ?", [post]);
        await expectAccess(url, { author: 200, member: 200, manager: 200, outsider: 404 });
        const unused = await addMedia(ctx.author.id, ctx.clanA, usage); // mới tải lên, chưa đăng bài
        await expectAccess(`/api/media/${unused}`, { author: 200, manager: 200, member: 404 });
    }
});

test('kỷ niệm đổi từ chọn người đọc sang riêng tư: danh sách người đọc cũ không còn tác dụng với tệp', async () => {
    const media = await addMedia(ctx.author.id, ctx.clanA, 'other');
    const url = `/api/media/${media}`;
    const memory = await insert("INSERT INTO family_memories (clan_id, author_account_id, title, media_id, visibility, status) VALUES (?, ?, 'ITEST', ?, 'selected', 'approved')",
        [ctx.clanA, ctx.author.id, media]);
    await db.query('INSERT INTO family_memory_readers (memory_id, clan_id, reader_person_id, reader_account_id) VALUES (?, ?, ?, ?)',
        [memory, ctx.clanA, ctx.reader.personId, ctx.reader.id]);
    await expectAccess(url, { author: 200, reader: 200, member: 404 });
    await db.query("UPDATE family_memories SET visibility = 'private' WHERE id = ?", [memory]);
    await expectAccess(url, { author: 200, reader: 404, member: 404 });
});

test('minh chứng đóng quỹ: chỉ người nộp và quản lý; mã QR của đợt quỹ: cả họ', async () => {
    const evidence = await addMedia(ctx.author.id, ctx.clanA, 'other');
    await insert("INSERT INTO event_contributions (clan_id, person_id, amount, contribution_date, method, status, evidence_media_id) VALUES (?, ?, 1000, '2026-12-01', 'cash', 'pending', ?)",
        [ctx.clanA, ctx.author.personId, evidence]);
    await expectAccess(`/api/media/${evidence}`, { author: 200, manager: 200, member: 404, outsider: 404 });
    const qr = await addMedia(ctx.manager.id, ctx.clanA, 'other');
    await expectAccess(`/api/media/${qr}`, { member: 404 });
    await insert("INSERT INTO fund_campaigns (clan_id, name, year, qr_code_media_id) VALUES (?, 'ITEST', 2026, ?)", [ctx.clanA, qr]);
    await expectAccess(`/api/media/${qr}`, { member: 200, outsider: 404 });
});

test('không tự mở được file họ khác bằng cách gắn vào dữ liệu của mình', async () => {
    const secret = await addMedia(ctx.author.id, ctx.clanA, 'avatar');
    const token = ctx.tokens.outsider;
    const own = await createTempPerson({ clanId: ctx.clanB, name: 'Own' });
    for (const [method, url, body] of [
        ['POST', '/api/member/content/profile', { bio: 'ITEST', avatar_media_id: secret }],
        ['POST', '/api/member/content/profile', { bio: 'ITEST', avatar_url: `/api/media/${secret}` }],
        ['PUT', `/api/tree/person/${own}`, { avatar_media_id: secret }],
    ]) {
        const result = await api(server.baseUrl, method, url, { token, body });
        assert.equal(result.status, 403, `${url} ${JSON.stringify(result.data)}`);
        assert.equal(result.data.code, 'MEDIA_FORBIDDEN');
    }
    await expectAccess(`/api/media/${secret}`, { outsider: 404, member: 200 });
});
