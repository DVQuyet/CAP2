// Thống kê dòng họ: chọn dòng họ theo quyền, lọc người mà người xem được thấy, tính số liệu gộp, nhớ tạm ngắn hạn.
const { createCache } = require('../../platform/cache');
const { can } = require('../../config/permissions');
const { vietnamToday } = require('../../shared/utils/vietnamDate');
const { ensureArchivedMembersTable } = require('../manager/archive.service');
const { getManagerClanId, resolveManagedClanId } = require('../manager/managerClan.service');
const { ensureGenealogySchema } = require('./genealogySchema.service');
const { applyFamilyVisibility, canSeeSensitiveRelations } = require('./treeVisibility');
const { buildClanStats } = require('./clanStats.model');
const repository = require('./clanStats.repository');

// 30 giây: đủ để chuyển trang qua lại không đọc lại DB, mà sửa cây xong mở lại vẫn thấy số mới.
const cache = createCache('genealogy.clanStats', { max: 200, ttlMs: 30 * 1000 });

// Admin chọn dòng họ qua clan_id; không chọn thì dòng họ của mình, rồi tới dòng họ đầu tiên. Vai trò khác luôn dùng dòng họ của mình.
const resolveClanId = async (user, requestedClanId) => {
    if (!can(user, 'clan.chooseAny')) return getManagerClanId(user.id);
    // Mã không phải số thì coi như không tồn tại (0), không rơi về dòng họ đầu tiên.
    if (requestedClanId) return resolveManagedClanId({ user }, { clan_id: Number(requestedClanId) || 0 });
    return (await getManagerClanId(user.id)) ?? resolveManagedClanId({ user });
};

// Thành viên thường không được tính người chỉ xuất hiện qua quan hệ nhạy cảm (families.visibility = 'managers').
const loadVisiblePeople = async (clanId, user) => {
    if (canSeeSensitiveRelations(user)) return repository.findPeople(clanId);
    const [people, families] = await Promise.all([repository.findPeople(clanId), repository.findFamilies(clanId)]);
    if (!families.some((family) => family.visibility === 'managers')) return people;
    const children = await repository.findChildLinks(clanId);
    return applyFamilyVisibility({ people, families, children }, user).people;
};

const getClanStats = async (user, requestedClanId = null) => {
    const clanId = await resolveClanId(user, requestedClanId);
    if (clanId == null) return null;

    const key = `${clanId}:${canSeeSensitiveRelations(user) ? 'full' : 'member'}`;
    let result = cache.get(key);
    if (!result) {
        await ensureGenealogySchema();
        await ensureArchivedMembersTable();
        const [people, clanName] = await Promise.all([loadVisiblePeople(clanId, user), repository.findClanName(clanId)]);
        result = cache.set(key, { clan: { id: Number(clanId), name: clanName }, stats: buildClanStats(people, vietnamToday()) });
    }
    return { ...result, can_edit: can(user, 'tree.editAll') };
};

module.exports = { getClanStats };
