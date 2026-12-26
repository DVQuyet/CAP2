const fund = require('./fund.service');
const campaigns = require('./campaignManagement.service');
const transactions = require('./fundTransactions.service');
const { internalCalculateContributionUnit } = require('./campaign.service');
const { ensureEventCostRecipientColumns } = require('./fund.repository');

function send(res, result) {
    if (result.status) return res.status(result.status).json({ success: false, message: result.message });
    res.json(result);
}

exports.getCampaigns = async (req, res) => {
    try {
        const result = await campaigns.getCampaigns(req.user, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getCampaigns error:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

exports.getFundOverview = async (req, res) => {
    try {
        const result = await fund.getFundOverview(req.user, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getFundOverview error:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

exports.getTransactions = async (req, res) => {
    try {
        const result = await transactions.getTransactions(req.user, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getTransactions error:', error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};

exports.addIncome = async (req, res) => {
    try {
        const result = await transactions.addIncome(req.user, req.body);
        return send(res, result);
    } catch (error) {
        console.error('addIncome error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.addExpense = async (req, res) => {
    try {
        const result = await transactions.addExpense(req.user, req.body);
        return send(res, result);
    } catch (error) {
        console.error('addExpense error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.createCampaign = async (req, res) => {
    try {
        const result = await campaigns.createCampaign(req.user, req.body);
        if (result.status) return send(res, result);
        const { clanId, campaignName, campaignId } = result;

        // Trả kết quả ngay; thông báo cho thành viên gửi sau (một câu INSERT cho cả dòng họ),
        // lỗi thông báo không làm hỏng việc tạo đợt thu.
        res.json({
            success: true,
            campaignId
        });

        campaigns.notifyCampaignCreated(() => req.app.locals.io, clanId, campaignName).catch((notifyError) => {
            console.error('createCampaign notify error:', notifyError);
        });
    } catch (error) {
        console.error('createCampaign error:', error);
        res.status(500).json({
            success: false,
            message: error?.code === 'ER_NO_REFERENCED_ROW_2' ? 'Dữ liệu dòng họ hoặc mã QR không hợp lệ.' : 'Không tạo được đợt thu.'
        });
    }
};

exports.updateCampaign = async (req, res) => {
    try {
        const result = await campaigns.updateCampaign(req.user, req.params, req.body);
        return send(res, result);
    } catch (error) {
        console.error('updateCampaign error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.getCampaignDetails = async (req, res) => {
    try {
        const result = await campaigns.getCampaignDetails(req.user, req.params);
        return send(res, result);
    } catch (error) {
        console.error('getCampaignDetails error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.reportPayment = async (req, res) => {
    try {
        const result = await transactions.reportPayment(req.user, req.body, () => req.app.locals.io);
        return send(res, result);
    } catch (error) {
        console.error('reportPayment error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.approvePayment = async (req, res) => {
    try {
        const result = await transactions.approvePayment(req.user, req.body);
        return send(res, result);
    } catch (error) {
        console.error('approvePayment error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.getFundStats = async (req, res) => {
    try {
        const result = await fund.getFundStats(req.user, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getFundStats error:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

exports.exportFundExcel = async (req, res) => {
    try {
        const { filename, buf } = await fund.exportFundExcel(req.user, req.query);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.send(buf);
    } catch (error) {
        console.error('Excel export error:', error);
        res.status(500).json({
            success: false,
            message: 'Excel export failed'
        });
    }
};

exports.importFundExcel = async (req, res) => {
    try {
        const result = await fund.importFundExcel(req.user, req.file);
        return send(res, result);
    } catch (error) {
        console.error('Import error:', error);
        res.status(500).json({
            success: false,
            message: 'Import failed'
        });
    }
};

exports.internalCalculateContributionUnit = internalCalculateContributionUnit;
module.exports.resolveReadableClanId = async (req) => fund.resolveReadableClanId(req.user, req.query);

// Dùng bởi scripts/migrate.js để chạy trước các bước chỉnh schema.
module.exports.ensureEventCostRecipientColumns = ensureEventCostRecipientColumns;
