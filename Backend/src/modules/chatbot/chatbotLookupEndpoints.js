const { isAdmin, isManager } = require('../../config/permissions');
const { withViewer, canAccessClan } = require('./chatbotContext');
const suggestionService = require('./chatbotSuggestionService');
const { toPositiveId } = require('./chatbotUtils');
const relationshipEngine = require('./relationshipEngine');
const explanationService = require('./relationshipExplanationService');
const { resolveViewerPersonId } = require('./viewerPerson');

exports.suggestions = withViewer(async (req, res) => { // withViewer: tên gợi ý theo tầng người xem được thấy
    try {
        const clanId = toPositiveId(req.query.clanId || req.query.clan_id || req.user?.clan_id);
        const currentMemberId = await resolveViewerPersonId(req.user?.id || req.user?.account_id, req.user?.person_id, clanId, req.query.currentMemberId || req.query.current_member_id);
        // Chỉ dùng tên người thật khi người hỏi có quyền với dòng họ; ngược lại trả các câu chung.
        const allowed = clanId && await canAccessClan(req, clanId, currentMemberId);
        const suggestions = await suggestionService.getSuggestions({
            clanId: allowed ? clanId : null,
            currentMemberId: allowed ? currentMemberId : null,
        });
        return res.json({ success: true, suggestions });
    } catch (error) {
        console.error('chatbot suggestions error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải gợi ý câu hỏi' });
    }
});

exports.getRelationshipById = withViewer(async (req, res) => {
    try {
        const clanId = toPositiveId(req.query.clanId || req.query.clan_id || req.user?.clan_id);
        const currentMemberId = await resolveViewerPersonId(req.user?.id || req.user?.account_id, req.user?.person_id, clanId, req.query.currentMemberId || req.query.current_member_id);
        const targetId = toPositiveId(req.params.id);
        if (!clanId || !currentMemberId || !targetId) {
            return res.status(400).json({ success: false, message: 'clanId, currentMemberId và id là bắt buộc' });
        }
        if (!(await canAccessClan(req, clanId, currentMemberId))) return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dòng họ này' });
        const relation = await relationshipEngine.findRelationship(currentMemberId, targetId, { clanId });
        if (!relation.found) return res.status(404).json({ success: false, message: 'Không tìm thấy đường quan hệ' });
        return res.json({
            success: true,
            relationship: {
                sourcePerson: { id: relation.sourcePerson.id, name: relation.sourceName },
                targetPerson: { id: relation.targetPerson.id, name: relation.targetName },
                relationshipPath: relation.relationshipPath,
                relationshipKey: relation.relationshipKey,
                relationshipLabel: relation.relationshipLabel,
                explanation: explanationService.explainRelationship(relation),
                evidence: relation.evidence,
                pathVisualizer: explanationService.buildPathVisualizer(relation),
                confidence: relation.confidence,
            },
        });
    } catch (error) {
        console.error('chatbot relationship error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tính quan hệ' });
    }
});

exports.getPath = withViewer(async (req, res) => {
    try {
        const clanId = toPositiveId(req.query.clanId || req.query.clan_id || req.user?.clan_id);
        const requestedSource = toPositiveId(req.query.sourceId || req.query.source_id || req.user?.person_id);
        // Q-8: manager/admin tra A–B tùy ý trong dòng họ; thành viên thường luôn đi từ hồ sơ của chính mình (Q-2).
        const sourceId = isAdmin(req.user) || isManager(req.user) ? requestedSource : await resolveViewerPersonId(req.user?.id || req.user?.account_id, req.user?.person_id, clanId, requestedSource);
        const targetId = toPositiveId(req.query.targetId || req.query.target_id);
        if (!clanId || !sourceId || !targetId) return res.status(400).json({ success: false, message: 'clanId, sourceId và targetId là bắt buộc' });
        if (!(await canAccessClan(req, clanId, sourceId))) return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dòng họ này' });
        const relation = await relationshipEngine.findRelationship(sourceId, targetId, { clanId });
        if (!relation.found) return res.status(404).json({ success: false, message: 'Không tìm thấy đường quan hệ' });
        return res.json({
            success: true,
            path: explanationService.buildPathVisualizer(relation),
            relationship: relation.relationshipLabel,
            evidence: relation.evidence,
        });
    } catch (error) {
        console.error('chatbot path error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải đường quan hệ' });
    }
});
