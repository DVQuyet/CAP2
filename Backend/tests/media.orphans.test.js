// Tệp tải lên bỏ dở: chỉ báo cáo theo mặc định, xóa phải xác nhận đúng DB và đúng danh sách tệp, nghi ngờ thì giữ.
require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { findOrphans, deleteOrphans } = require('../src/modules/media/orphanMedia');
const { main } = require('../scripts/media-orphans');

const columns = [
    ['people', 'avatar_media_id', 'bigint'], ['people', 'avatar_url', 'varchar'], ['people', 'clan_id', 'int'],
    ['archived_members', 'data', 'json'], ['fund_campaigns', 'qr_code_media_id', 'int'],
].map(([table_name, column_name, data_type]) => ({ table_name, column_name, data_type }));
let mock, files, schema, extra, onLock;

test.beforeEach(() => {
    files = [1, 2, 3, 4, 5, 6].map((id) => ({ id, clan_id: null, owner_account_id: 9, usage_type: 'other', mime_type: 'image/png', file_size_bytes: 1048576 }));
    schema = columns;
    extra = [];
    onLock = () => {};
    mock = createMockDb((sql, params) => {
        if (/^SET TRANSACTION/.test(sql)) return undefined;
        if (/FROM media_files WHERE id IN .* FOR UPDATE/.test(sql)) { onLock(params[0]); return [params[0].map((id) => ({ id }))]; }
        if (/DATABASE\(\) AS name/.test(sql)) return [[{ name: 'cap2_gia' }]];
        if (/INFORMATION_SCHEMA/.test(sql)) return [schema];
        if (/^DELETE/.test(sql)) return [{ affectedRows: params[0].length }];
        if (/FROM media_files/.test(sql)) return [files];
        if (/`avatar_media_id`/.test(sql)) return [[{ value: 1 }, ...extra]];
        if (/`qr_code_media_id`/.test(sql)) return [[{ value: '4' }]];
        if (/`avatar_url`/.test(sql)) return [[{ value: 'https://cu.test/api/media/2?k=a' }]];
        if (/`data`/.test(sql)) return [[{ value: { a: ['/api/media/3', '/api/media/50'] } }]];
        throw new Error('câu lệnh lạ: ' + sql);
    });
});
const deletes = () => mock.find(/^DELETE/);
const CONFIRM = (args = []) => ['--delete', '--database', 'cap2_gia', '--confirm', ...args];
const reportCode = async () => {
    const out = [];
    await main([], (text) => out.push(text));
    return /--confirm (\S+)/.exec(out.join('\n'))[1];
};

test('tệp được dùng qua id, URL hay JSON ở bất kỳ bảng nào đều không bị coi là bỏ dở', async () => {
    assert.deepEqual((await findOrphans(30)).map((file) => file.id), [5, 6]);
    assert.deepEqual(mock.find(/FROM media_files/)[0].params, [30]);
    assert.equal(mock.find(/`clan_id`/).length, 0);
});

test('không đọc được cấu trúc DB, số ngày quá ngắn: dừng', async () => {
    schema = [];
    await assert.rejects(findOrphans(30), /danh sách cột/);
    for (const days of [0, 6, 1.5, NaN]) await assert.rejects(findOrphans(days), /Số ngày/);
    await assert.rejects(main(['--days', '1'], () => {}), /Số ngày/);
});

test('mặc định chỉ báo cáo', async () => {
    const out = [];
    await main([], (text) => out.push(text));
    assert.match(out.join('\n'), /cap2_gia: 2 tệp cũ hơn 30 ngày .* 2\.0 MB[\s\S]*#5 [\s\S]*chưa xóa gì/);
    assert.equal(deletes().length, 0);
});

test('xóa: thiếu hoặc sai xác nhận thì không xóa; đúng thì chỉ xóa tệp bỏ dở', async () => {
    const code = await reportCode();
    for (const args of [[], ['--database', 'cap2_gia'], ['--database', 'khac', '--confirm', code], ['--database', 'cap2_gia', '--confirm', '2'], ['--database', 'cap2_gia', '--confirm', '2-000000000000']]) {
        await assert.rejects(main(['--delete', ...args], () => {}), /Chưa xóa gì/);
    }
    extra = [{ value: 6 }]; // vừa có người lưu dữ liệu dùng tệp 6
    await assert.rejects(deleteOrphans(30, code), /Danh sách đã đổi/);
    assert.equal(deletes().length, 0);
    extra = [];
    await main(CONFIRM([code]), () => {});
    assert.deepEqual(deletes().map((call) => call.params), [[[5, 6]]]);
});

test('danh sách đổi tệp nhưng giữ nguyên số lượng: mã xác nhận cũ không dùng được', async () => {
    const code = await reportCode();
    files = files.map((file) => (file.id === 6 ? { ...file, id: 60 } : file));
    await assert.rejects(main(CONFIRM([code]), () => {}), /Danh sách đã đổi/);
    assert.equal(deletes().length, 0);
});

test('tệp được dùng sau lần quét đầu, ngay trước khi xóa: giữ lại và báo ra', async () => {
    const code = await reportCode();
    onLock = () => { extra = [{ value: 6 }]; }; // bài viết dùng tệp 6 được lưu xong đúng lúc này
    const out = [];
    await main(CONFIRM([code]), (text) => out.push(text));
    assert.deepEqual(deletes().map((call) => call.params), [[[5]]]);
    assert.match(out.join('\n'), /Đã xóa 1 tệp[\s\S]*Giữ lại 1 tệp[^\n]*#6/);
    const order = mock.calls.map((call) => call.sql).filter((sql) => /^(BEGIN|COMMIT|DELETE)|FOR UPDATE/.test(sql)).map((sql) => sql.split(' ')[0]);
    assert.deepEqual(order, ['BEGIN', 'SELECT', 'DELETE', 'COMMIT']);
});

test('báo cáo nêu id của mọi tệp, kể cả khi dài', async () => {
    files = Array.from({ length: 120 }, (_, i) => ({ ...files[0], id: 100 + i }));
    const out = [];
    await main([], (text) => out.push(text));
    for (const id of [100, 149, 150, 219]) assert.match(out.join('\n'), new RegExp(`#${id}\\b`));
});
