const { emitTreeUpdated } = require('../socket/treeRealtime');

// Ghi xong mới gọi: tăng số phiên bản cây và báo socket cho từng dòng họ liên quan.
// Tìm dòng họ lỗi thì chỉ ghi log, vì dữ liệu đã lưu và phản hồi vẫn phải là thành công.
async function treeChanged(req, action, findClanIds) {
    try {
        const ids = [].concat(await findClanIds()).map(Number).filter(id => Number.isInteger(id) && id > 0);
        [...new Set(ids)].forEach(clanId => emitTreeUpdated(req, clanId, { action }));
    } catch (error) {
        console.error('treeChanged error:', error);
    }
}

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
}

module.exports = { treeChanged, send };
