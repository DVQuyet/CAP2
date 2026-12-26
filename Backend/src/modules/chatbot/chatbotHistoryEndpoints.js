const { canAccessClan } = require('./chatbotContext');
const { saveFeedback } = require('./chatbotFeedbackService');
const { filterHistoryRows } = require('./chatbotHistoryMetadata');
const { loadHistoryRows, hideHistoryRows } = require('./chatbotHistoryStore');
const { toPositiveId } = require('./chatbotUtils');
const { clearUserConversationMemory } = require('./conversationMemoryService');
const memberSearch = require('./memberSearchService');
const { resolveViewerPersonId } = require('./viewerPerson');

// POST /api/chatbot/messages/:id/feedback  body { rating: 1 | -1, comment? }
exports.feedback = async (req, res) => {
    try {
        const accountId = toPositiveId(req.user?.id || req.user?.account_id);
        const result = await saveFeedback({
            messageId: req.params.id,
            accountId,
            body: req.body,
            // Kiểm tra quyền hiện tại với dòng họ (cùng logic với ask/history).
            canAccessClan: async (clanId) => canAccessClan(req, clanId, await resolveViewerPersonId(accountId, req.user?.person_id, clanId, req.query?.currentMemberId || req.query?.current_member_id)),
        });
        return res.status(result.status).json(result.body);
    } catch (error) {
        console.error('chatbot feedback error:', error);
        return res.status(500).json({ success: false, message: 'Không thể lưu đánh giá' });
    }
};

exports.history = async (req, res) => {
    try {
        if (!(await memberSearch.tableExists('chatbot_messages'))) {
            return res.json({ success: true, messages: [], pagination: { limit: 50, offset: 0 } });
        }
        const clanId = toPositiveId(req.query.clanId || req.query.clan_id || req.user?.clan_id);
        const accountId = toPositiveId(req.user?.id || req.user?.account_id);
        const currentMemberId = await resolveViewerPersonId(accountId, req.user?.person_id, clanId, req.query.currentMemberId || req.query.current_member_id);
        const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
        const offset = Math.max(Number(req.query.offset || 0), 0);
        if (!clanId) return res.status(400).json({ success: false, message: 'clanId là bắt buộc' });
        if (!(await canAccessClan(req, clanId, currentMemberId))) return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dòng họ này' });

        const result = await loadHistoryRows({ clanId, accountId, currentMemberId, limit, offset });
        if (result === null) return res.json({ success: true, messages: [], pagination: { limit, offset } });

        const filtered = await filterHistoryRows(req.user, clanId, result.rows.reverse(), currentMemberId);
        return res.json({
            success: true,
            messages: filtered.map(({ feedback_rating: feedbackRating, ...row }) => ({
                ...row,
                feedbackRating: row.role === 'assistant' && (Number(feedbackRating) === 1 || Number(feedbackRating) === -1)
                    ? Number(feedbackRating)
                    : null,
            })),
            pagination: { limit, offset },
        });
    } catch (error) {
        console.error('chatbot history error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải lịch sử chatbot' });
    }
};

// DELETE /api/chatbot/history?clanId=...  Ẩn mềm (hidden_at) tin nhắn của CHÍNH tài khoản trong dòng họ đó.
// Không xóa hẳn vì chatbot_messages còn phục vụ báo cáo câu chưa hiểu (chatbot-unknown-report) và đánh giá 👍/👎.
exports.clearHistory = async (req, res) => {
    try {
        const clanId = toPositiveId(req.query.clanId || req.query.clan_id || req.user?.clan_id);
        const accountId = toPositiveId(req.user?.id || req.user?.account_id);
        const currentMemberId = await resolveViewerPersonId(accountId, req.user?.person_id, clanId, req.query.currentMemberId || req.query.current_member_id);
        if (!accountId) return res.status(401).json({ success: false, message: 'Chưa đăng nhập' });
        if (!clanId) return res.status(400).json({ success: false, message: 'clanId là bắt buộc' });
        if (!(await canAccessClan(req, clanId, currentMemberId))) {
            return res.status(403).json({ success: false, message: 'Bạn không có quyền truy cập dòng họ này' });
        }

        const cleared = await hideHistoryRows(accountId, clanId);
        if (cleared === null) {
            return res.status(500).json({ success: false, message: 'Chưa có cột hidden_at, cần chạy migration 2026_10_22_chatbot_messages_hidden_at.sql' });
        }
        // Trí nhớ hội thoại (RAM) cũng reset để câu hỏi nối tiếp không dùng ngữ cảnh cũ.
        clearUserConversationMemory(accountId, clanId);
        return res.json({ success: true, cleared });
    } catch (error) {
        console.error('chatbot clear history error:', error);
        return res.status(500).json({ success: false, message: 'Không thể xóa lịch sử chatbot' });
    }
};
