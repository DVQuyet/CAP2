// Schema bài viết và bình luận.
const { validate, v } = require('../validate');
const { TEXT_BYTES, nullableId } = require('./fields');

// ---- Bài viết / bình luận ----
const postComment = validate({
    params: { id: v.id({ label: 'id bài viết' }) },
    body: {
        content: v.string({ max: 5000, label: 'bình luận', message: 'Bình luận quá dài (tối đa 5000 ký tự).' }),
        parent_id: nullableId('bình luận gốc'),
    },
});
const postCreate = validate({
    body: {
        description: v.string({ max: 255, label: 'mô tả' }),
        content: v.string({ max: 50000, maxBytes: TEXT_BYTES, label: 'nội dung' }),
        image_url: v.string({ max: 2048, label: 'URL ảnh' }),
    },
});
const postUpdate = validate({
    params: { id: v.id({ label: 'id bài viết' }) },
    body: {
        description: v.string({ max: 255, label: 'mô tả' }),
        content: v.string({ max: 50000, maxBytes: TEXT_BYTES, label: 'nội dung' }),
    },
});

module.exports = {
    postComment, postCreate, postUpdate,
};
