const test = require('node:test');
const assert = require('node:assert/strict');
const {
    inferMemoryMediaType, mapMemoryRow, normalizeMemoryReaders, normalizeMemoryVisibility,
} = require('../src/modules/member/memberMemory.helpers');

test('giữ URL có khóa và giờ Việt Nam, không trả cột trung gian hay giờ thô', () => {
    const row = {
        media_id: 5, media_url: '/api/media/5?k=abc', scheduled_publish_at: 'raw',
        scheduled_publish_vn: '2026-12-26T00:01:00+07:00', reader_count: '4',
        author_name: 'Đinh Hòa', author_email: 'a@example.test',
    };
    const memory = mapMemoryRow(row);
    assert.equal(memory.media_url, row.media_url);
    assert.equal(memory.scheduled_publish_at, row.scheduled_publish_vn);
    assert.equal('scheduled_publish_vn' in memory, false);
    assert.equal(memory.author_name, 'Đinh Hòa');
    assert.equal(memory.reader_count, 4);
    assert.equal(row.scheduled_publish_at, 'raw');
});

test('thiếu URL thì dựng theo id, thiếu cả id thì không tạo liên kết', () => {
    const media = mapMemoryRow({ media_id: 9, author_email: 'a@example.test' });
    assert.equal(media.media_url, '/api/media/9');
    assert.equal(media.author_name, 'a@example.test');
    const empty = mapMemoryRow({});
    assert.deepEqual([empty.media_url, empty.media_id, empty.reader_count, empty.scheduled_publish_at], [null, null, 0, null]);
});

test('loại người đọc trùng theo cặp, không gộp mã tài khoản và mã người cùng số', () => {
    const rows = [null, {}, { account_id: 3 }, { account_id: '3' }, { person_id: 3 }, { account_id: 3, person_id: 3 }];
    assert.deepEqual(normalizeMemoryReaders(rows), [
        { account_id: 3, person_id: null }, { account_id: null, person_id: 3 }, { account_id: 3, person_id: 3 },
    ]);
    assert.deepEqual(normalizeMemoryReaders(null), []);
});

test('chuẩn hóa phạm vi và phân loại MIME không phụ thuộc chữ hoa', () => {
    assert.equal(normalizeMemoryVisibility(' Selected '), 'selected');
    assert.equal(normalizeMemoryVisibility('PRIVATE'), 'private');
    assert.equal(normalizeMemoryVisibility(null), 'clan');
    assert.deepEqual(['IMAGE/JPEG', 'Video/mp4', 'audio/webm', null].map(inferMemoryMediaType),
        ['image', 'video', 'audio', 'text']);
});
