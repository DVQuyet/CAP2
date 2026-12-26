// Dấu của nội dung chờ duyệt: danh sách chờ duyệt trả kèm review_version, lúc duyệt gửi lại để chắc rằng nội dung
// được duyệt đúng là nội dung người duyệt đã xem (người gửi có thể vừa sửa).
const crypto = require('crypto');

const REVIEWED_FIELDS = {
    people: ['pending_bio', 'pending_avatar_url', 'pending_avatar_media_id'],
    posts: ['description', 'content', 'image_url', 'image_media_id'],
    family_memories: ['title', 'content', 'media_id', 'media_url', 'visibility', 'scheduled_publish_at'],
};

function reviewVersion(table, row) {
    const values = REVIEWED_FIELDS[table].map((field) => row[field] ?? null);
    return crypto.createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}

const withReviewVersion = (table) => (row) => ({ ...row, review_version: reviewVersion(table, row) });

module.exports = { REVIEWED_FIELDS, reviewVersion, withReviewVersion };
