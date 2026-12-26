const { contributionCounts, campaignTotals } = require('./fund.repository');

function campaignTarget(campaign, count) {
    return campaign.target_goal > 0 ? campaign.target_goal : count * campaign.amount_per_member;
}

async function internalCalculateContributionUnit(clanId, definition) {
    const counts = await contributionCounts(clanId, new Set([definition]));
    return counts[definition] ?? 0;
}

async function campaignFigures(clanId, campaigns, includeExpenses = false) {
    if (!campaigns.length) return [];
    const ids = campaigns.map(c => c.id);
    const definitions = new Set(campaigns.map(c => c.contribution_unit_definition));
    const counts = await contributionCounts(clanId, definitions);
    const income = await campaignTotals(clanId, ids);
    const expenses = includeExpenses ? await campaignTotals(clanId, ids, true) : null;

    return campaigns.map(campaign => {
        const count = counts[campaign.contribution_unit_definition] ?? 0;
        const target = campaignTarget(campaign, count);
        const collected = income.get(campaign.id) || 0;
        if (includeExpenses) {
            const spent = expenses.get(campaign.id) || 0;
            return {
                ...campaign, collected_amount: collected, spent_amount: spent,
                balance: collected - spent, final_target: target, target_amount: target,
            };
        }
        const { target_goal, ...fields } = campaign;
        return {
            ...fields, contribution_unit_count: count, collected, target: Number(target),
            completion: target > 0 ? (collected / target) * 100 : 0,
        };
    });
}

module.exports = { campaignTarget, internalCalculateContributionUnit, campaignFigures };
