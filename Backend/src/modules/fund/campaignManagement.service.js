const { can, isAdmin } = require('../../config/permissions');
const { campaignTransactions } = require('./fund.repository');
const { campaignTarget, campaignFigures, internalCalculateContributionUnit } = require('./campaign.service');
const { getUserClanId, resolveReadableClanId } = require('./fund.service');
const repository = require('./campaign.repository');

// --- CAMPAIGN MANAGEMENT ---

async function getCampaigns(user, query) {
    const scope = await resolveReadableClanId(user, query);
    if (!scope.clanId) return { status: scope.status, message: scope.message };
    const clanId = scope.clanId;

    const [campaigns] = await repository.listCampaigns(clanId);

    return { success: true, campaigns: await campaignFigures(clanId, campaigns, true) };
}

const notifyCampaignCreated = async (getIo, clanId, campaignName) => {
    const [rows] = await repository.listCampaignMembers(clanId);
    if (!rows.length) return;
    // Thành viên không vào được trang quỹ của quản lý.
    const members = rows.map((row) => ({ ...row, link_url: can(row, 'clan.manage') ? '/manager/fund' : '/user/fund' }));
    const title = 'Đợt thu mới';
    const message = `Mở đợt thu: ${campaignName}`;
    const [inserted] = await repository.insertCampaignNotifications(members, title, message);
    const io = getIo();
    if (!io) return;
    members.forEach((member, index) => {
        io.to(`account_${member.id}`).emit('new_notification', {
            id: inserted.insertId + index,
            type: 'new_campaign',
            title,
            message,
            link_url: member.link_url,
            is_read: 0,
            created_at: new Date().toISOString(),
        });
    });
};

async function createCampaign(user, body) {
    const {
        name,
        description,
        target_goal,
        year,
        amount_per_member,
        deadline,
        contribution_unit_definition,
        bank_name,
        bank_account,
        bank_owner,
        qr_code_media_id
    } = body;

    const clanId = await getUserClanId(user.id);

    if (!clanId) {
        return { status: 403, message: 'Không xác định được dòng họ của tài khoản.' };
    }

    const campaignName = String(name || '').trim();
    const campaignYear = Number(year);
    if (!campaignName) {
        return { status: 400, message: 'Vui lòng nhập tên đợt thu.' };
    }
    if (!Number.isInteger(campaignYear) || campaignYear < 1900 || campaignYear > 2200) {
        return { status: 400, message: 'Năm của đợt thu không hợp lệ.' };
    }
    if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(String(deadline))) {
        return { status: 400, message: 'Hạn chốt không hợp lệ (dd/mm/yyyy).' };
    }
    if (Number(amount_per_member) < 0 || Number(target_goal) < 0) {
        return { status: 400, message: 'Số tiền không được âm.' };
    }

    const [result] = await repository.insertCampaign({
        clanId, name, description, target_goal, year, amount_per_member, deadline,
        contribution_unit_definition, bank_name, bank_account, bank_owner, qr_code_media_id
    });

    return {
        clanId,
        campaignName,
        campaignId: result.insertId
    };
}

async function updateCampaign(user, params, body) {
    const { id } = params;
    const {
        status,
        amount_per_member,
        name,
        deadline
    } = body;

    const clanId = await getUserClanId(user.id);

    if (!clanId) {
        return { status: 403, message: 'Unauthorized' };
    }

    const [result] = await repository.updateCampaign({ status, amount_per_member, name, deadline, id, clanId });
    if (!result.affectedRows) {
        return { status: 404, message: 'Campaign not found' };
    }

    return {
        success: true,
        message: 'Đã cập nhật đợt thu'
    };
}

async function getCampaignDetails(user, params) {
    const { id } = params;

    const [campaignRows] = await repository.findCampaign(id);

    if (!campaignRows.length) {
        return { status: 404, message: 'Campaign not found' };
    }

    const campaign = campaignRows[0];

    if (!isAdmin(user)) {
        const ownClanId = await getUserClanId(user.id);
        if (Number(ownClanId) !== Number(campaign.clan_id)) {
            return { status: 403, message: 'Bạn không có quyền xem chiến dịch của dòng họ khác.' };
        }
    }

    const transactions = await campaignTransactions(id, campaign.clan_id, can(user, 'clan.manage'), user.id);
    const contributionUnitCount = await internalCalculateContributionUnit(
        campaign.clan_id, campaign.contribution_unit_definition
    );

    const [collectedRows] = await repository.campaignCollected(id, campaign.clan_id);

    const targetAmount = Number(campaignTarget(campaign, contributionUnitCount));
    const collectedAmount = collectedRows[0].total || 0;
    const paidCount = collectedRows[0].paid_count || 0;

    return {
        success: true,
        campaign,
        transactions,
        stats: {
            contribution_unit_count: contributionUnitCount,
            paid_count: paidCount,
            target_amount: targetAmount,
            collected_amount: collectedAmount,
            completion_rate: targetAmount > 0 ? (collectedAmount / targetAmount) * 100 : 0,
            participation_rate: contributionUnitCount > 0 ? (paidCount / contributionUnitCount) * 100 : 0
        }
    };
}

module.exports = { getCampaigns, notifyCampaignCreated, createCampaign, updateCampaign, getCampaignDetails };
