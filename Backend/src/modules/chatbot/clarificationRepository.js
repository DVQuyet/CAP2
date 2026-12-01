// Truy cập DB cho câu hỏi lại đang chờ và lựa chọn đã nhớ (bảng ở database/migrations/2026_12_01_*).
// Mọi hàm trả { available: false } khi bảng chưa có (chưa chạy migration) hoặc DB lỗi, để luồng chat dùng bộ nhớ tiến trình thay thế.
const PENDING_TTL_SECONDS = Number(process.env.CHATBOT_PENDING_TTL_SECONDS || 30 * 60);
const MAX_PAYLOAD_BYTES = 32 * 1024;

function createClarificationRepository(getDb = () => require('../../config/db')) {
    async function run(operation) {
        try {
            return { available: true, ...(await operation(getDb())) };
        } catch (error) {
            if (error?.code && !['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(error.code)) return { available: false, failed: true };
            return { available: false };
        }
    }

    const parse = (value) => {
        if (value && typeof value === 'object') return value;
        try { return JSON.parse(String(value)); } catch { return null; }
    };

    function savePending({ accountId, conversationId, payload }) {
        return run(async (db) => {
            const json = JSON.stringify(payload ?? null);
            if (Buffer.byteLength(json) > MAX_PAYLOAD_BYTES) return { saved: false };
            await db.query('DELETE FROM chatbot_pending_clarifications WHERE account_id = ? AND expires_at <= NOW()', [accountId]);
            await db.query(
                `INSERT INTO chatbot_pending_clarifications (account_id, conversation_id, payload, expires_at)
                 VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? SECOND))
                 ON DUPLICATE KEY UPDATE payload = VALUES(payload), expires_at = VALUES(expires_at)`,
                [accountId, conversationId, json, PENDING_TTL_SECONDS]
            );
            return { saved: true };
        });
    }

    function loadPending({ accountId, conversationId }) {
        return run(async (db) => {
            const [rows] = await db.query(
                'SELECT payload FROM chatbot_pending_clarifications WHERE account_id = ? AND conversation_id = ? AND expires_at > NOW() LIMIT 1',
                [accountId, conversationId]
            );
            return { payload: rows.length ? parse(rows[0].payload) : null };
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
