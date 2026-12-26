const test = require('node:test');
const assert = require('node:assert/strict');
const {
    buildDisplayNameFromParts, buildProfilePayload, parseNullableId, parseChildrenIds,
} = require('../src/modules/member/memberAccount.helpers');

test('ghép tên có dấu và bỏ phần trống, không đưa null vào tên', () => {
    assert.equal(buildDisplayNameFromParts(' Đỗ ', ' Thị ', ' Ánh '), 'Đỗ Thị Ánh');
    assert.equal(buildDisplayNameFromParts('Đinh', null, 'Hòa'), 'Đinh Hòa');
    assert.equal(buildDisplayNameFromParts(null, ' ', undefined), '');
});

test('id tùy chọn phân biệt thiếu dữ liệu với mã dạng chuỗi', () => {
    assert.equal(parseNullableId(' 12 '), 12);
    for (const value of [null, ' ', 'sai', undefined, Infinity]) assert.equal(parseNullableId(value), null);
});

test('danh sách con dạng mảng và chuỗi giữ thứ tự lần đầu sau khi bỏ trùng', () => {
    assert.deepEqual(parseChildrenIds('5, 3, 05, lỗi'), [5, 3]);
    assert.deepEqual(parseChildrenIds(['5', 3, '03', 'lỗi']), [5, 3]);
    assert.deepEqual(parseChildrenIds(null), []);
});

// Đường của quản lý (normalizeChildRelationItems) đã bỏ ô trống; đường hồ sơ thành viên thì sinh id 0 và PUT /profile trả 400.
test('ô trống giữa các mã con không được sinh id 0', {
    todo: 'parseChildrenIds chuyển chuỗi rỗng thành số 0',
}, () => {
    assert.deepEqual(parseChildrenIds('5, ,3'), [5, 3]);
    assert.deepEqual(parseChildrenIds(''), []);
});

test('hồ sơ lấy quan hệ được cấp, tách nội dung chờ duyệt và không trả mật khẩu', () => {
    const context = {
        account_id: 4, account_email: 'a@example.test', password: 'private', profile_completed: '1',
        bio: 'Đã duyệt', pending_bio: 'Bản mới', spouse_id: 99,
    };
    const profile = buildProfilePayload(context, { family_id: 8, spouse_id: null, children_ids: [7] });
    assert.deepEqual([profile.email, profile.profile_completed], ['a@example.test', 1]);
    assert.deepEqual([profile.spouse_id, profile.children_ids], [null, [7]]);
    assert.deepEqual([profile.bio, profile.pending_bio], ['Đã duyệt', 'Bản mới']);
    assert.equal('password' in profile, false);
});
