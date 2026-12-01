// Truy cập DB cho câu hỏi lại đang chờ và lựa chọn đã nhớ (bảng ở database/migrations/2026_12_01_*).
// Mọi hàm trả { available: false } khi bảng chưa có (chưa chạy migration) hoặc DB lỗi, để luồng chat dùng bộ nhớ tiến trình thay thế.
const PENDING_TTL_SECONDS = Number(process.env.CHATBOT_PENDING_TTL_SECONDS || 30 * 60);
const { encodePending, readPending } = require('./pendingPayload');

// Chỉ mã thuộc nhóm DB/kết nối mới coi là lỗi DB; lỗi lập trình (không mã hoặc ERR_* của Node) được ném lại.
const NETWORK_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EHOSTUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNABORTED']);
const isDbError = code => typeof code === 'string' && (/^(ER_|PROTOCOL_)/.test(code) || NETWORK_CODES.has(code));

function createClarificationRepository(getDb = () => require('../../config/db')) {
    async function run(operation) {
        try {
            return { available: true, ...(await operation(getDb())) };
        } catch (error) {
            if (!isDbError(error?.code)) throw error;
            if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error.code)) return { available: false };
            console.warn('[chatbot] Lỗi DB khi lưu hoặc đọc hỏi lại:', error.code);
            return { available: false, failed: true };
        }
    }

    function savePending({ accountId, conversationId, payload }) {
        return run(async (db) => {
            const { json, saved } = encodePending(payload);
            await db.query('DELETE FROM chatbot_pending_clarifications WHERE account_id = ? AND expires_at <= NOW()', [accountId]);
            await db.query(
                `INSERT INTO chatbot_pending_clarifications (account_id, conversation_id, payload, expires_at)
                 VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))
                 ON DUPLICATE KEY UPDATE payload = VALUES(payload), expires_at = VALUES(expires_at)`,
                [accountId, conversationId, json, PENDING_TTL_SECONDS]
            );
            return { available: saved, saved };
        });
    }

    function loadPending({ accountId, conversationId }) {
        return run(async (db) => {
            const [rows] = await db.query(
                'SELECT payload FROM chatbot_pending_clarifications WHERE account_id = ? AND conversation_id = ? AND expires_at > NOW() LIMIT 1',
                [accountId, conversationId]
            );
            return readPending(rows[0]?.payload);
        });
    }

    function clearPending({ accountId, conversationId }) {
        return run(async (db) => {
            await db.query('DELETE FROM chatbot_pending_clarifications WHERE account_id = ? AND conversation_id = ?', [accountId, conversationId]);
            return {};
        });
    }

    function getPreference({ accountId, key }) {
        return run(async (db) => {
            const [rows] = await db.query('SELECT pref_value FROM chatbot_preferences WHERE account_id = ? AND pref_key = ? LIMIT 1', [accountId, key]);
            return { value: rows.length ? String(rows[0].pref_value) : null };
        });
    }

    function setPreference({ accountId, key, value }) {
        return run(async (db) => {
            await db.query(
                'INSERT INTO chatbot_preferences (account_id, pref_key, pref_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE pref_value = VALUES(pref_value)',
                [accountId, key, String(value).slice(0, 255)]
            );
            return {};
        });
    }

    return { savePending, loadPending, clearPending, getPreference, setPreference };
}

module.exports = { createClarificationRepository, defaultRepository: createClarificationRepository() };
