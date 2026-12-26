// GET /api/tree-revision: số phiên bản cây của dòng họ người gọi. Không đọc bảng cây, chỉ một truy vấn tìm dòng họ.
const { isAdmin } = require('../../config/permissions');
const { getManagerClanId, resolveManagedClanId } = require('../manager/managerClan.service');
const { getTreeRevision } = require('./treeRevision');

// Quản lý và thành viên chỉ hỏi được dòng họ của chính mình (bỏ qua clan_id gửi lên); admin chọn dòng họ như khi xem cây.
const getTreeRevisionForCaller = async (req, res) => {
    try {
        const clanId = isAdmin(req.user) ? await resolveManagedClanId(req) : await getManagerClanId(req.user.id);
        if (clanId == null) return res.status(404).json({ success: false, message: 'Không xác định được dòng họ' });
        res.set({ 'Cache-Control': 'no-store' });
        return res.json({ success: true, clan_id: Number(clanId), revision: getTreeRevision(clanId) });
    } catch (error) {
        console.error('getTreeRevision error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lấy phiên bản cây' });
    }
};

module.exports = { getTreeRevision: getTreeRevisionForCaller };
