const { isAdmin } = require('../../config/permissions');
const { validateObject, v } = require('../../shared/validation/validate');
const { getManagerClanId, resolveManagedClanId } = require('../manager/managerClan.service');

const selectedClan = { clan_id: v.id({ required: true, message: 'clan_id không hợp lệ' }) };

async function resolveRevisionClan(req) {
    if (!isAdmin(req.user)) return { clanId: await getManagerClanId(req.user.id) };

    // Chỉ dùng họ mặc định khi admin không truyền clan_id. Giá trị sai không được rơi về họ đầu tiên.
    if (req.query?.clan_id === undefined) return { clanId: await resolveManagedClanId(req) };
    const { values, errors } = validateObject(req.query, selectedClan);
    if (errors.length) return { error: errors[0].message };
    return { clanId: await resolveManagedClanId(req, values) };
}

module.exports = { resolveRevisionClan };
