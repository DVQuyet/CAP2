// Tệp tải lên bỏ dở: chỉ báo cáo theo mặc định, xóa phải xác nhận đúng DB và đúng số tệp, nghi ngờ thì giữ.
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
let mock, files, schema, extra;

test.beforeEach(() => {
    files = [1, 2, 3, 4, 5, 6].map((id) => ({ id, clan_id: null, owner_account_id: 9, usage_type: 'other', mime_type: 'image/png', file_size_bytes: 1048576 }));
    schema = columns;
    extra = [];
    mock = createMockDb((sql, params) => {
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
    for (const args of [[], ['--database', 'cap2_gia'], ['--database', 'khac', '--confirm', '2'], ['--database', 'cap2_gia', '--confirm', '3']]) {
        await assert.rejects(main(['--delete', ...args], () => {}), /Chưa xóa gì/);
    }
    extra = [{ value: 6 }]; // vừa có người lưu dữ liệu dùng tệp 6
    await assert.rejects(deleteOrphans(30, 2), /Danh sách đã đổi/);
    assert.equal(deletes().length, 0);
    extra = [];
    await main(['--delete', '--database', 'cap2_gia', '--confirm', '2'], () => {});
    assert.deepEqual(deletes().map((call) => call.params), [[[5, 6]]]);
});
