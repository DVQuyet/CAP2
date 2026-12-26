const ai = require('./ai.service');
const fundController = require('../fund/fund.controller');
const calendar = require('../calendar/calendar.controller');
const { assertCanManagePersonId } = require('../manager/managerClan.service');
const { assertTreeMutationPermission } = require('../../shared/utils/treeEditPermissions');

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
}

exports.generateEventFormAI = async (req, res) => {
    try {
        return send(res, await ai.generateEventFormAI(req.user, req.body));
    } catch (error) {
        console.error('generateEventFormAI error:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể xử lý yêu cầu AI lập kế hoạch',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
    }
};

exports.generateBiographyDraft = async (req, res) => {
    const draft = ai.prepareBiographyDraft(req.params.id, req.body);
    let errorText = null;
    try {
        const result = await ai.draftBiography(req.user, draft, {
            checkPerson: personId => assertCanManagePersonId(req, personId),
            checkTreeEdit: options => assertTreeMutationPermission(req, options),
        });
        return send(res, result);
    } catch (error) {
        errorText = error.message;
        console.error('generateBiographyDraft error:', error);
        return res.status(500).json({ success: false, message: 'Không thể soạn bản nháp lúc này. Vui lòng thử lại.' });
    } finally {
        ai.auditBiographyDraft(req.user, draft, errorText);
    }
};

exports.generatePostDraftAI = async (req, res) => {
    try {
        const result = await ai.generatePostDraftAI(req.user, req.body, () => calendar.resolveClanId(req));
        return send(res, result);
    } catch (error) {
        console.error('generatePostDraftAI error:', error);
        return res.status(500).json({
            success: false,
            message: 'Không thể tạo bản nháp bài đăng',
            error: process.env.NODE_ENV === 'development' ? error.message : undefined,
        });
    }
};

exports.generateFundSummaryAI = async (req, res) => {
    try {
        const body = req.body || {};
        const result = await ai.generateFundSummaryAI(body, () => fundController.resolveReadableClanId({
            user: req.user,
            query: { clan_id: body.clan_id ?? req.query?.clan_id },
        }));
        return send(res, result);
    } catch (error) {
        console.error('generateFundSummaryAI error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tạo tóm tắt quỹ' });
    }
};

exports.extractGenealogyAI = async (req, res) => {
    try {
        return send(res, await ai.extractGenealogyAI(req.user, req.body));
    } catch (error) {
        console.error('extractGenealogyAI error:', error);
        return res.json(ai.genealogyFailure());
    }
};
