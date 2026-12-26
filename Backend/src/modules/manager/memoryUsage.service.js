// Quản lý không đọc được kỷ niệm riêng tư của thành viên; ở đây chỉ trả mức dùng (số tệp, số byte) để biết ai sắp đầy.
const { isManager } = require('../../config/permissions');
const { parseOptionalPositiveInt } = require('./common.service');
const { getManagerClanId } = require('./managerClan.service');
const { success, failure } = require('./managerOperation.service');
const { privateAttachmentUsageByClan } = require('../member/memberMemory.repository');
const { readQuota, publicLimits } = require('../member/privateMemoryQuota.service');

async function getPrivateMemoryUsage(user, query) {
    let clanId;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (!clanId) return failure(404, 'Không xác định được dòng họ của manager');
    } else {
        clanId = parseOptionalPositiveInt(query?.clan_id);
        if (!clanId) return failure(400, 'Vui lòng chọn dòng họ (clan_id).');
    }

    const rows = await privateAttachmentUsageByClan(clanId);
    return success({
        success: true,
        limits: publicLimits(readQuota()),
        members: rows.map((row) => ({
            account_id: Number(row.account_id),
            person_id: row.person_id == null ? null : Number(row.person_id),
            display_name: row.display_name || null,
            files: Number(row.files || 0),
            bytes: Number(row.bytes || 0),
        })),
    });
}

module.exports = { getPrivateMemoryUsage };
