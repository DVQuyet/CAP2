// Báo cây đã đổi và trả số phiên bản trước/sau của lần ghi này để đưa vào phản hồi HTTP.
// Máy vừa lưu đọc hai số này là biết số mới do chính mình tạo ra, khỏi tải lại cây thêm một lần.
const { emitTreeUpdated } = require('../../socket/treeRealtime');
const { getTreeRevision } = require('./treeRevision');

function announceTreeChange(req, clanId, payload) {
    const previous_revision = getTreeRevision(clanId);
    emitTreeUpdated(req, clanId, payload);
    return { revision: getTreeRevision(clanId), previous_revision };
}

module.exports = { announceTreeChange };
