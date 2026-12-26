// Người đã chuyển họ mà dòng account_clans cũ còn active (form cây chỉ đổi people.clan_id) không mở được tệp của họ cũ nữa.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans } = require('./helpers.sqliteDb');
const { canRead } = require('../src/shared/utils/mediaAccess');

const USER = { id: 70, role_id: 3 };
const avatarOf = (clanId, ownerId = 77) => ({ owner_account_id: ownerId, clan_id: clanId, usage_type: 'avatar' });

function setup({ moved }) {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`CREATE TABLE fund_campaigns (id INTEGER PRIMARY KEY, clan_id INT, qr_code_media_id INT);
        CREATE TABLE event_contributions (id INTEGER PRIMARY KEY, clan_id INT, person_id INT, evidence_media_id INT);
        CREATE TABLE event_costs (id INTEGER PRIMARY KEY, clan_id INT, evidence_media_id INT);
        UPDATE people SET avatar_media_id = 9 WHERE id = 177;
        UPDATE people SET avatar_media_id = 8 WHERE id = 113;`);
    if (moved) state.sqlite.exec('UPDATE people SET clan_id = 3 WHERE id = 170');
    return state;
}

test('đã chuyển họ: không xem được tệp của họ cũ, xem được tệp của họ mới và tệp mình tải lên', async () => {
    const state = setup({ moved: true });
    assert.equal(state.all("SELECT * FROM account_clans WHERE account_id = 70 AND clan_id = 7 AND status = 'active'").length, 1);
    assert.equal(await canRead(USER, { mediaId: 9 }, avatarOf(7)), false, 'tệp ghi họ cũ');
    assert.equal(await canRead(USER, { mediaId: 9 }, avatarOf(null)), false, 'tệp chỉ được người họ cũ dùng');
    assert.equal(await canRead({ ...USER, role_id: 2 }, { mediaId: 9 }, avatarOf(7)), false, 'quản lý đã chuyển họ');
    assert.equal(await canRead(USER, { mediaId: 8 }, avatarOf(3)), true);
    assert.equal(await canRead(USER, { mediaId: 8 }, avatarOf(null)), true);
    assert.equal(await canRead(USER, { mediaId: 9 }, avatarOf(7, 70)), true, 'tệp mình tải lên');
});

test('còn trong họ, hoặc tài khoản chỉ có liên kết dòng họ mà chưa gắn hồ sơ: vẫn xem được', async () => {
    const state = setup({ moved: false });
    assert.equal(await canRead(USER, { mediaId: 9 }, avatarOf(7)), true);
    state.sqlite.exec('UPDATE accounts SET person_id = NULL WHERE id = 70');
    assert.equal(await canRead(USER, { mediaId: 9 }, avatarOf(null)), true);
});
