const db = require('../../config/db');
const { createCache } = require('../../platform/cache');
const chatbotAI = require('./chatbotAI');
const { ensureChatbotHiddenSchema } = require('./chatbotFeedbackService');
const { createChatbotMetadataFilter } = require('./chatbotHistoryMetadata');
const { chatbotHistoryScope } = require('./chatbotHistoryScope');
const { toPositiveId, queryOptional } = require('./chatbotUtils');
const { redactForStorage } = require('./contactText');
const memberSearch = require('./memberSearchService');

// Lưu câu trả lời gửi thẳng qua res (hỏi lại, không tìm thấy) để lịch sử và trí nhớ không bị đứt.
async function storeTurnAnswer(res, body) {
    const turn = res?.locals?.chatbotTurn;
    if (!turn) return null;
    return storeChatbotMessage({
        conversationId: turn.conversationId,
        clanId: turn.clanId,
        accountId: turn.accountId,
        currentMemberId: turn.currentMemberId,
        role: 'assistant',
        message: body.answer,
        intent: body.intent || null,
        confidence: body.confidence ?? null,
        metadata: { ...body, turn: { question: turn.message, rawQuestion: turn.rawMessage || turn.message, pending: turn.pending || null } },
    }, turn.user).catch(() => null);
}

async function storeChatbotMessage(payload, user) {
    if (!(await memberSearch.tableExists('chatbot_messages'))) return null;
    const columns = await getTableColumns('chatbot_messages');
    const insertColumns = [];
    const values = [];

    const add = (column, value) => {
        if (!columns.has(column)) return;
        insertColumns.push(column);
        values.push(value);
    };

    let conversationId = payload.conversationId || null;
    if (columns.has('conversation_id') && !conversationId && payload.accountId) {
        conversationId = await getOrCreateChatbotConversation(payload.accountId).catch(() => null);
    }

    add('conversation_id', conversationId);
    add('clan_id', payload.clanId || null);
    add('account_id', payload.accountId || null);
    add('current_member_id', payload.currentMemberId || null);
    if (columns.has('role')) add('role', payload.role);
    if (columns.has('sender')) add('sender', payload.role === 'assistant' ? 'bot' : payload.role);
    add('message', await redactForStorage(payload.message, { user, clanId: payload.clanId, viewerPersonId: payload.currentMemberId }));
    add('intent', payload.intent || null);
    add('confidence', payload.confidence ?? null);
    const filterMetadata = createChatbotMetadataFilter(user);
    add('metadata', payload.metadata ? JSON.stringify(await filterMetadata(payload.metadata)) : null);

    if (!insertColumns.includes('message')) return null;
    if (columns.has('conversation_id') && !conversationId) return null;
    if (columns.has('account_id') && !payload.accountId) return null;

    const [result] = await db.query(
        `INSERT INTO chatbot_messages (${insertColumns.join(', ')})
         VALUES (${insertColumns.map(() => '?').join(', ')})`,
        values
    );
    return result?.insertId || null;
}

const tableColumnsCache = createCache('chatbot.tableColumns', { max: 200 });
async function getTableColumns(tableName) {
    if (tableColumnsCache.has(tableName)) return tableColumnsCache.get(tableName);
    const [rows] = await db.query(
        `
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
        `,
        [tableName]
    );
    const columns = new Set(rows.map((row) => row.COLUMN_NAME));
    tableColumnsCache.set(tableName, columns);
    return columns;
}

async function getOrCreateChatbotConversation(accountId) {
    if (!(await memberSearch.tableExists('conversations'))) return null;
    const [existing] = await db.query(
        'SELECT id FROM conversations WHERE account_id = ? ORDER BY id DESC LIMIT 1',
        [accountId]
    );
    if (existing.length) return existing[0].id;
    const [created] = await db.query(
        'INSERT INTO conversations (account_id, title) VALUES (?, ?)',
        [accountId, 'AI Family Assistant']
    );
    return created.insertId;
}

// Chỉ dùng conversationId client gửi lên khi hội thoại đó thuộc tài khoản đang hỏi;
// nếu không, quay về hội thoại của chính tài khoản.
async function resolveOwnedConversationId(accountId, requestedConversationId) {
    if (!accountId) return null;
    const requestedId = toPositiveId(requestedConversationId);
    if (requestedId && await memberSearch.tableExists('conversations')) {
        const [rows] = await db.query(
            'SELECT id FROM conversations WHERE id = ? AND account_id = ? LIMIT 1',
            [requestedId, accountId]
        );
        if (rows.length) return rows[0].id;
    }
    return getOrCreateChatbotConversation(accountId).catch(() => null);
}

async function maybeGenerateConversationTitle(conversationId, scope = {}) {
    if (!conversationId || !(await memberSearch.tableExists('chatbot_messages'))) return;
    const [conversationRows] = await queryOptional('SELECT title FROM conversations WHERE id = ? LIMIT 1', [conversationId]);
    const currentTitle = String(conversationRows?.title || '').trim();
    if (currentTitle && currentTitle !== 'AI Family Assistant') return;

    const columns = await getTableColumns('chatbot_messages');
    const { where, params } = chatbotHistoryScope(columns, { ...scope, conversationId });
    const [countRow] = await queryOptional(`SELECT COUNT(*) AS total FROM chatbot_messages WHERE ${where}`, params);
    const total = Number(countRow?.total || 0);
    if (total < 2 || total > 4) return;

    const senderSelect = columns.has('role')
        ? "CASE WHEN role = 'assistant' THEN 'bot' ELSE role END AS sender"
        : columns.has('sender')
            ? 'sender'
            : "'user' AS sender";
    const rows = await queryOptional(`SELECT ${senderSelect}, message FROM chatbot_messages WHERE ${where} ORDER BY created_at ASC, id ASC LIMIT 2`, params);
    const messages = rows.map((row) => row.message).filter(Boolean);
    if (messages.length < 2) return;
    const result = await chatbotAI.generateConversationTitle({ messages });
    const title = String(result?.data?.title || '').trim().slice(0, 255);
    if (!result.success || !title) return;
    await queryOptional('UPDATE conversations SET title = ? WHERE id = ?', [title, conversationId]);
}

async function loadHistoryRows({ clanId, accountId, currentMemberId, limit, offset }) {
    const columns = await getTableColumns('chatbot_messages');
    const roleSelect = columns.has('role')
        ? 'm.role'
        : columns.has('sender')
            ? "CASE WHEN m.sender = 'bot' THEN 'assistant' ELSE m.sender END AS role"
            : "'assistant' AS role";
    const confidenceSelect = columns.has('confidence') ? 'm.confidence' : 'NULL AS confidence';
    const metadataSelect = columns.has('metadata') ? 'm.metadata' : 'NULL AS metadata';
    const where = [];
    const params = [];
    if (columns.has('clan_id')) {
        where.push('m.clan_id = ?');
        params.push(clanId);
    }
    // Lịch sử luôn gắn với tài khoản đang đăng nhập; current_member_id do client gửi
    // lên nên không đủ để phân quyền.
    if (columns.has('account_id') && accountId) {
        where.push('m.account_id = ?');
        params.push(accountId);
    } else {
        return null;
    }
    if (columns.has('current_member_id')) { // chưa gắn hồ sơ: chỉ tin của chính tài khoản đã lưu với current_member_id NULL
        where.push(currentMemberId ? 'm.current_member_id = ?' : 'm.current_member_id IS NULL');
        if (currentMemberId) params.push(currentMemberId);
    }
    // Tin đã "xóa lịch sử" (ẩn mềm) không trả về nữa.
    if (columns.has('hidden_at')) where.push('m.hidden_at IS NULL');

    // Đánh giá 👍/👎 của chính tài khoản này (1, -1 hoặc null).
    const hasFeedback = await memberSearch.tableExists('chatbot_feedback');
    const feedbackSelect = hasFeedback ? 'f.rating AS feedback_rating' : 'NULL AS feedback_rating';
    const feedbackJoin = hasFeedback
        ? 'LEFT JOIN chatbot_feedback f ON f.message_id = m.id AND f.account_id = ?'
        : '';
    const queryParams = hasFeedback ? [accountId, ...params, limit, offset] : [...params, limit, offset];

    const [rows] = await db.query(
        `
            SELECT m.id, ${roleSelect}, m.message, m.intent, ${confidenceSelect}, ${metadataSelect}, m.created_at, ${feedbackSelect}
            FROM chatbot_messages m
            ${feedbackJoin}
            WHERE ${where.join(' AND ')}
            ORDER BY m.id DESC
            LIMIT ? OFFSET ?
            `,
        queryParams
    );
    return { rows };
}

async function hideHistoryRows(accountId, clanId) {
    let cleared = 0;
    if (await memberSearch.tableExists('chatbot_messages')) {
        let columns = await getTableColumns('chatbot_messages');
        if (!columns.has('hidden_at')) {
            // Chưa chạy migration: tự thêm cột (idempotent) rồi nạp lại danh sách cột.
            await ensureChatbotHiddenSchema();
            tableColumnsCache.delete('chatbot_messages');
            columns = await getTableColumns('chatbot_messages');
        }
        if (!columns.has('hidden_at')) {
            // DISABLE_RUNTIME_DDL có thể đã chặn ALTER: báo lỗi rõ thay vì giả vờ đã xóa.
            return null;
        }
        if (columns.has('account_id') && columns.has('clan_id')) {
            const [result] = await db.query(
                'UPDATE chatbot_messages SET hidden_at = NOW() WHERE account_id = ? AND clan_id = ? AND hidden_at IS NULL',
                [accountId, clanId]
            );
            cleared = Number(result?.affectedRows || 0);
        }
    }
    return cleared;
}

module.exports = {
    getTableColumns,
    storeTurnAnswer,
    loadHistoryRows,
    hideHistoryRows,
    resolveOwnedConversationId,
    storeChatbotMessage,
    maybeGenerateConversationTitle,
};
