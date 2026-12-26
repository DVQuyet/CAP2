// GET /api/member/clan-stats: số liệu gộp của dòng họ người đăng nhập (admin chọn ?clan_id=).
const { getClanStats } = require('./clanStats.service');

const showClanStats = async (req, res) => {
    try {
        const result = await getClanStats(req.user, req.query?.clan_id || null);
        if (!result) return res.status(404).json({ success: false, message: 'Không xác định được dòng họ để thống kê' });
        return res.json({ success: true, ...result });
    } catch (error) {
        console.error('clanStats error:', error);
        return res.status(500).json({ success: false, message: 'Không tải được thống kê dòng họ' });
    }
};

module.exports = { showClanStats };
