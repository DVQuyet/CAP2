// Ảnh đại diện chưa duyệt không hiện với người khác như thể đã duyệt. SQL thật trên SQLite trong bộ nhớ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createSqliteDb, seedTwoClans, call } = require('./helpers.sqliteDb');
const member = require('../src/modules/member/member.controller');
const manager = require('../src/modules/manager/manager.controller');

function setup() {
    const state = seedTwoClans(createSqliteDb());
    state.sqlite.exec(`UPDATE people SET avatar_url = '/api/media/1', avatar_media_id = 1, pending_avatar_url = '/api/media/2',
        pending_avatar_media_id = 2, moderation_status = 'pending' WHERE id = 112`);
    return state;
}
const avatarOf = (people) => {
    const person = people.find((row) => row.id === 112);
    return [person.avatar_url, person.avatar_media_id];
};

test('tổng quan: người khác thấy ảnh đã duyệt, không nhận trường ảnh chờ duyệt; chủ hồ sơ thấy ảnh vừa gửi', async () => {
    const other = await call(setup(), member.getDashboard, 13);
    assert.equal(other.statusCode, 200, JSON.stringify(other.body));
    assert.deepEqual(avatarOf(other.body.treeMembers), ['/api/media/1', 1]);
    assert.doesNotMatch(JSON.stringify(other.body), /media\/2/);

    const own = await call(setup(), member.getDashboard, 12);
    assert.deepEqual(avatarOf(own.body.treeMembers), ['/api/media/2', 2]);
});

test('cây của admin và quản lý hiện ảnh đã duyệt', async () => {
    setup();
    assert.deepEqual(avatarOf((await member.loadClanTreeForAdmin(3)).treeMembers), ['/api/media/1', 1]);
    const tree = await call(setup(), manager.getFamilyTree, 20);
    assert.equal(tree.statusCode, 200, JSON.stringify(tree.body));
    assert.deepEqual(avatarOf(tree.body.treeMembers), ['/api/media/1', 1]);
});
