const db = require('../../config/db');
const { isAdmin } = require('../../config/permissions');
const { canSeeSensitiveRelations } = require('../genealogy/treeVisibility');
const { filterHistoryRows, createChatbotMetadataFilter } = require('./chatbotHistoryMetadata');
const { chatbotHistoryScope } = require('./chatbotHistoryScope');
const { getTableColumns } = require('./chatbotHistoryStore');
const { sanitizeMessage } = require('./chatbotSecurity');
const { toPositiveId, queryOptional } = require('./chatbotUtils');
const { updateConversationMemory } = require('./conversationMemoryService');
const { hideRestrictedRows } = require('./hiddenRelations');
const { runWithKinOrder } = require('./kinshipBirthOrder');
const memberSearch = require('./memberSearchService');
const relationshipEngine = require('./relationshipEngine');
const { runWithRequestMemo } = require('./requestMemo');
const { runWithQuestion } = require('./text/nameMatch');
const { normalizeTypingDetailed } = require('./typingNormalizer');

async function canAccessClan(req, clanId, currentMemberId) {
    const accountId = toPositiveId(req.user?.id || req.user?.account_id);
    if (isAdmin(req.user)) return true;
    if (!accountId) return false;

    const [rows] = await db.query(
        `
        SELECT 1
        FROM account_clans ac
        WHERE ac.account_id = ?
          AND ac.clan_id = ?
          AND ac.status = 'active'
        LIMIT 1
        `,
        [accountId, clanId]
    );
    if (rows.length) return true;

    // Hồ sơ chính của tài khoản nằm trong họ là đủ quyền vào họ; góc nhìn (currentMemberId) đã do resolveViewerPersonId kiểm.
    const [personRows] = await db.query('SELECT p.id FROM accounts a JOIN people p ON p.id = a.person_id WHERE a.id = ? AND p.clan_id = ? LIMIT 1', [accountId, clanId]);
    return personRows.length > 0 && Boolean(currentMemberId);
}

async function loadChatbotContext({ clanId, currentMemberId, conversationId, message, user }) {
    const [clanInfo] = await queryOptional(
        'SELECT id, clan_name, history, hall_address FROM clans WHERE id = ? LIMIT 1',
        [clanId]
    );
    const [userProfile] = await queryOptional(
        `SELECT id, display_name, gender, generation, branch,
                birth_date, death_date, is_living, hometown, bio
         FROM people WHERE id = ? LIMIT 1`,
        [currentMemberId]
    );
    const recentMemories = await queryOptional(
        `SELECT title, content, created_at
         FROM family_memories
         WHERE clan_id = ? AND status = 'approved'
           AND visibility = 'clan'
         ORDER BY created_at DESC LIMIT 5`,
        [clanId]
    );
    let history = [];
    if (conversationId && await memberSearch.tableExists('chatbot_messages')) {
        const columns = await getTableColumns('chatbot_messages');
        const senderSelect = columns.has('role')
            ? "CASE WHEN role = 'assistant' THEN 'bot' ELSE role END AS sender"
            : columns.has('sender')
                ? 'sender'
                : "'user' AS sender";
        const { where, params } = chatbotHistoryScope(columns, {
            conversationId, clanId, currentMemberId, accountId: toPositiveId(user?.id || user?.account_id),
        });
        // metadata chỉ để biết câu cũ nhắc tới ai (quan hệ nay đã ẩn), không gửi cho LLM.
        const metadataSelect = columns.has('metadata') ? ', metadata' : '';
        history = (await filterHistoryRows(user, clanId, (await queryOptional(
            `SELECT ${senderSelect}, message, intent${metadataSelect} FROM chatbot_messages WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT 10`,
            params
        )).reverse(), currentMemberId)).map(({ metadata: _metadata, ...row }) => row);
    }

    return {
        clanInfo: clanInfo || {},
        userProfile: userProfile || {},
        recentMemories,
        history,
    };
}

// Trí nhớ hội thoại nằm trong RAM; khi server khởi động lại thì dựng lại từ lượt trả lời gần nhất trong DB.
async function restoreMemoryFromHistory(conversationId, memorySessionId, scope = {}) {
    if (!conversationId || !(await memberSearch.tableExists('chatbot_messages'))) return null;
    const columns = await getTableColumns('chatbot_messages');
    if (!columns.has('metadata')) return null;
    const { where, params } = chatbotHistoryScope(columns, { ...scope, conversationId });
    const rows = await queryOptional(`SELECT metadata FROM chatbot_messages WHERE ${where} ORDER BY id DESC LIMIT 4`, params);
    const filterMetadata = createChatbotMetadataFilter();
    const allowed = await hideRestrictedRows(scope.clanId, rows, relationshipEngine.currentTier() !== 'public', scope.currentMemberId);
    for (const row of allowed) {
        const meta = await filterMetadata(row.metadata);
        if (!meta?.turn) continue;
        return updateConversationMemory(memorySessionId, {
            lastQuestion: meta.turn.question || null,
            lastFocusText: meta.turn.focusText || null,
            lastSubject: meta.turn.subject || null,
            lastAnswerPeople: meta.turn.answerPeople || [],
            pendingClarification: meta.turn.pending || null,
        });
    }
    return null;
}

// Mọi tra cứu trong một yêu cầu dùng đồ thị theo quyền của người hỏi (quan hệ nhạy cảm chỉ quản lý thấy).
const withViewer = (handler) => (req, res) => runWithRequestMemo(() => relationshipEngine.runWithViewer(
    { canSeeSensitive: canSeeSensitiveRelations(req.user) }, () => handler(req, res)
));

// Giữ thứ bậc sinh trong câu ("chú út", "thím ba") suốt yêu cầu để lọc đúng người (kinshipBirthOrder).
const withKinOrder = (handler) => (req, res) => runWithKinOrder(
    normalizeTypingDetailed(sanitizeMessage(req.body?.message || '')).kinOrder,
    () => runWithQuestion(req.body?.message || '', () => handler(req, res))
);

module.exports = { canAccessClan, withViewer, withKinOrder, loadChatbotContext, restoreMemoryFromHistory };
