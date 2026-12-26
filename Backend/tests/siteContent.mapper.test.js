const test = require('node:test');
const assert = require('node:assert/strict');
const { mapSectionPublic, mapSectionAdmin, mapItemPublic } = require('../src/modules/site-content/siteContent.mapper');

const section = {
    id: 3, section_key: 'news', title_vi: 'Tin tức', sort_order: 2, is_visible: '1', items_custom: 1, updated_by: 4,
};
const item = {
    id: 7, section_id: 3, is_visible: 1, title_vi: 'Tin mới', title_en: 'Latest', body_vi: 'Họ Đỗ', content_vi: 'Chi tiết',
};

test('mục bị ẩn chỉ trả khóa, thứ tự và trạng thái', () => {
    assert.deepEqual(mapSectionPublic({ ...section, is_visible: '0' }, [item], 'vi'), {
        section_key: 'news', sort_order: 2, visible: false,
    });
});

test('thiếu dịch ở cấp mục để trống, mục con dự phòng từng trường bằng tiếng Việt', () => {
    const result = mapSectionPublic(section, [item, { ...item, id: 8, is_visible: 0 }], 'en');
    assert.equal(result.title, '');
    assert.equal(result.items.length, 1);
    assert.equal(result.items[0].title, 'Latest');
    assert.equal(result.items[0].body, 'Họ Đỗ');
    assert.equal('updated_by' in result, false);
});

test('danh sách công khai chỉ báo có nội dung, không trả bài dài', () => {
    const result = mapItemPublic(item, 'en');
    assert.equal(result.has_content, true);
    assert.equal('content_vi' in result, false);
    assert.equal('content' in result, false);
    assert.equal(mapItemPublic({ ...item, content_vi: null }, 'vi').has_content, false);
});

test('tắt danh sách tùy chỉnh không làm lộ mục cũ, quản trị vẫn thấy cả mục ẩn', () => {
    const row = { ...section, items_custom: '0' };
    const items = [item, { ...item, id: 8, is_visible: '0' }];
    assert.deepEqual(mapSectionPublic(row, items, 'vi').items, []);
    const admin = mapSectionAdmin(row, items);
    assert.equal(admin.items_custom, false);
    assert.equal(admin.updated_by, 4);
    assert.deepEqual(admin.items.map(({ id, is_visible }) => [id, is_visible]), [[7, true], [8, false]]);
    assert.deepEqual([admin.items[1].content_vi, admin.items[1].content_en], ['Chi tiết', '']);
});
