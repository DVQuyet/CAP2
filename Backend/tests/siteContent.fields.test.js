const test = require('node:test');
const assert = require('node:assert/strict');
const {
    pickSectionFields, pickItemFields, sanitizeUrl, assertItemRules, LandingValidationError,
} = require('../src/modules/site-content/siteContent.fields');

test('cập nhật từng phần giữ tiếng Việt, ngắt dòng, xóa HTML và bỏ cột ngoài danh sách', () => {
    const fields = pickSectionFields({
        title_vi: ' <b>Họ Đỗ</b><br/>Nhánh 2 ', body_en: null, updated_by: 99, is_visible: 'false', sort_order: '0',
    });
    assert.deepEqual(fields, { title_vi: 'Họ Đỗ\nNhánh 2', body_en: '', is_visible: 0, sort_order: 0 });
});

test('mục con chỉ giữ ký tự biểu tượng hợp lệ và bỏ thứ tự không hữu hạn', () => {
    const item = pickItemFields({
        icon: 'mail_!2' + 'a'.repeat(70), link_url: ' /tin ', sort_order: Infinity, section_id: 4, content_vi: '  Tin  ',
    });
    assert.deepEqual(item, { icon: 'mail_2' + 'a'.repeat(54), link_url: '/tin', content_vi: 'Tin' });
});

test('URL nội bộ và http được giữ, đường dẫn thiếu giao thức hoặc có khoảng trắng bị loại', () => {
    assert.equal(sanitizeUrl(' https://example.test/tin '), 'https://example.test/tin');
    assert.equal(sanitizeUrl('/tin?id=2'), '/tin?id=2');
    for (const url of [null, '//example.test', 'a/b', '/tin tuc']) assert.equal(sanitizeUrl(url), '');
});

test('chỉ tin tức được có nội dung dài ở cả hai ngôn ngữ', () => {
    for (const fields of [{ content_vi: 'Bản tin' }, { content_en: 'News' }]) {
        assert.doesNotThrow(() => assertItemRules('news', fields));
        assert.throws(() => assertItemRules('guide', fields), LandingValidationError);
    }
});

test('quy tắc biểu tượng và liên kết khác nhau giữa liên hệ và mạng xã hội', () => {
    assert.doesNotThrow(() => assertItemRules('footer_contact', { icon: 'call' }));
    assert.throws(() => assertItemRules('footer_social', { icon: 'call' }), LandingValidationError);
    assert.throws(() => assertItemRules('footer_social', { link_url: '/tin' }), LandingValidationError);
    assert.doesNotThrow(() => assertItemRules('footer_social', { icon: 'ZALO', link_url: 'https://example.test' }));
});
