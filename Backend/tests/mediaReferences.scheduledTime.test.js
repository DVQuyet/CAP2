// Tệp đính kèm kỷ niệm hẹn giờ: mở được đúng lúc bài hiện trên bảng tin (giờ Việt Nam), không trễ 7 giờ vì DB chạy UTC.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { createMockDb } = require('./helpers.mockDb');
const { isReferencedFor } = require('../src/shared/utils/mediaReferences');

const sqlTime = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

// utcNow: đồng hồ của DB (UTC). Không khai NOW(): câu nào còn so với NOW() sẽ lỗi ngay.
function setup(t, utcNow) {
    const sqlite = new DatabaseSync(':memory:');
    t.after(() => sqlite.close());
    sqlite.function('UTC_TIMESTAMP', () => utcNow);
    sqlite.function('ADD_HOURS', (time, hours) => sqlTime(Date.parse(`${time.replace(' ', 'T')}Z`) + hours * 3600000));
    sqlite.exec(`CREATE TABLE family_memories (id INTEGER PRIMARY KEY, clan_id, author_account_id, status, visibility,
            scheduled_publish_at, media_id, media_url);
        CREATE TABLE family_memory_readers (memory_id, reader_account_id, reader_person_id);
        INSERT INTO family_memories (id, clan_id, author_account_id, status, visibility, scheduled_publish_at, media_id) VALUES
        (1, 3, 10, 'approved', 'clan', '2026-12-26 08:00:00', 501),
        (2, 3, 10, 'approved', 'selected', '2026-12-26 08:00:00', 502);
        INSERT INTO family_memory_readers VALUES (2, 20, NULL)`);
    createMockDb((sql, params) => {
        if (!/FROM family_memories r/.test(sql)) return [[]];
        const flat = [];
        let index = 0;
        const text = sql
            .replace(/DATE_ADD\((.+?), INTERVAL (\d+) HOUR\)/g, 'ADD_HOURS($1, $2)')
            .replace(/\?/g, () => {
                const list = [params[index++]].flat();
                flat.push(...list);
                return list.map(() => '?').join(', ');
            });
        return [sqlite.prepare(text).all(...flat)];
    });
}

const reader = { accountId: 20, personId: 7, clanIds: [3], manager: false };
const author = { ...reader, accountId: 10 };

test('07:59 giờ Việt Nam (00:59 UTC): người đọc chưa mở được tệp của kỷ niệm hẹn 08:00, tác giả thì được', async (t) => {
    setup(t, '2026-12-26 00:59:00');
    assert.equal(await isReferencedFor({ mediaId: 501 }, reader), false);
    assert.equal(await isReferencedFor({ mediaId: 502 }, reader), false);
    assert.equal(await isReferencedFor({ mediaId: 501 }, author), true);
});

test('08:00 giờ Việt Nam (01:00 UTC): mở được ngay, không phải chờ tới 15:00', async (t) => {
    setup(t, '2026-12-26 01:00:00');
    assert.equal(await isReferencedFor({ mediaId: 501 }, reader), true);
    assert.equal(await isReferencedFor({ mediaId: 502 }, reader), true);
    assert.equal(await isReferencedFor({ mediaId: 502 }, { ...reader, accountId: 21 }), false);
});
