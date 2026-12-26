const { rowsToWorkbookBuffer, readFirstSheetRows } = require('../../shared/utils/workbook');
const { sanitizeSpreadsheetRows } = require('../../shared/utils/spreadsheet');
const { getManagerClanId } = require('../manager/managerClan.service');
const { isAdmin } = require('../../config/permissions');
const { vietnamParts } = require('../../shared/utils/vietnamDate');
const { ensureEventCostRecipientColumns } = require('./fund.repository');
const { campaignFigures } = require('./campaign.service');
const { prepareImport } = require('./fundImport.service');
const { insertFundRows } = require('./fundImport.repository');
const reports = require('./fundReports.repository');

// Dòng họ của tài khoản: qua hồ sơ người, nếu chưa liên kết hồ sơ thì qua account_clans
// (tài khoản quản lý có thể chưa gắn với một người trong cây).
const getUserClanId = async (accountId) => getManagerClanId(accountId);

// Dòng họ được phép xem quỹ: admin xem theo ?clan_id, người khác chỉ xem dòng họ của mình.
// Trả về { clanId } hoặc { status, message } khi không hợp lệ.
const resolveReadableClanId = async (user, query) => {
    const requestedClanId = query.clan_id ? Number(query.clan_id) : null;
    if (isAdmin(user) && requestedClanId) return { clanId: requestedClanId };

    const ownClanId = user ? await getUserClanId(user.id) : null;
    if (!ownClanId) return { status: 400, message: 'Clan ID is required' };
    if (requestedClanId && Number(requestedClanId) !== Number(ownClanId)) {
        return { status: 403, message: 'Bạn không có quyền xem quỹ của dòng họ khác.' };
    }
    return { clanId: ownClanId };
};

async function getFundOverview(user, query) {
    const scope = await resolveReadableClanId(user, query);
    if (!scope.clanId) return { status: scope.status, message: scope.message };
    const clanId = scope.clanId;

    const { incomeResult, expenseResult } = await reports.overviewTotals(clanId);

    const totalIncome = Number(incomeResult[0].total_income) || 0;
    const totalExpense = Number(expenseResult[0].total_expense) || 0;

    return {
        success: true,
        overview: {
            total_income: totalIncome,
            total_expense: totalExpense,
            balance: totalIncome - totalExpense
        }
    };
}

// --- ADVANCED ANALYTICS ---

async function getFundStats(user, query) {
    const scope = await resolveReadableClanId(user, query);
    if (!scope.clanId) return { status: scope.status, message: scope.message };
    const clanId = scope.clanId;

    const { incomeByYear, expenseByYear } = await reports.yearlyTotals(clanId);

    const curYear = vietnamParts().year;
    const prevYear = curYear - 1;

    const { categoryStats, campaignStats } = await reports.categoryAndCampaignStats(clanId, curYear, prevYear);

    return {
        success: true,
        yearly: {
            income: incomeByYear,
            expense: expenseByYear
        },
        categories: categoryStats,
        campaigns: await campaignFigures(clanId, campaignStats)
    };
}

// --- EXCEL EXPORT/IMPORT ---

async function exportFundExcel(user, query) {
    const { campaign_id, year } = query;
    const clanId = await getUserClanId(user.id);

    await ensureEventCostRecipientColumns();

    const { income, expense } = await reports.exportRows(clanId, campaign_id, year);

    const buf = await rowsToWorkbookBuffer([
        { name: 'Thu Quỹ', rows: sanitizeSpreadsheetRows(income) },
        { name: 'Chi Quỹ', rows: sanitizeSpreadsheetRows(expense) },
    ]);

    const filename = campaign_id
        ? `Bao_Cao_Chien_Dich_${Number(campaign_id) || 0}.xlsx`
        : `Bao_Cao_Nam_${Number(year) || 'Tat_Ca'}.xlsx`;

    return { filename, buf };
}

async function importFundExcel(user, file) {
    if (!file) {
        return { status: 400, message: 'No file uploaded' };
    }

    const clanId = await getUserClanId(user.id);

    let data;
    try {
        data = await readFirstSheetRows(file.buffer);
    } catch (_) {
        return { status: 400, message: 'Không đọc được file. Vui lòng dùng file Excel định dạng .xlsx.' };
    }

    if (!clanId) {
        return { status: 403, message: 'Không xác định được dòng họ của tài khoản.' };
    }
    const rows = prepareImport(clanId, data);
    if (!rows) {
        return { status: 400, message: 'Dữ liệu thu chi trong file Excel không hợp lệ.' };
    }
    const inserted = await insertFundRows(rows);
    return {
        success: true,
        message: `Đã nhập thành công ${inserted} dòng dữ liệu`
    };
}

module.exports = {
    getUserClanId,
    resolveReadableClanId,
    getFundOverview,
    getFundStats,
    exportFundExcel,
    importFundExcel,
};
