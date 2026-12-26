const { db } = require('./common.service');

let hasEnsuredArchivedMembersTable = false;

// held: kết nối người gọi đang giữ. Bảng có rồi (trường hợp thường gặp) thì chỉ SELECT trên chính kết nối đó, không mượn
// thêm từ pool (pool nhỏ, hết thì các yêu cầu chờ nhau); SELECT không tự commit transaction đang mở như CREATE TABLE.
const archivedTableExists = async(held) => {
    try {
        await held.query('SELECT 1 FROM archived_members LIMIT 0');
        return true;
    } catch (error) {
        if (error?.code === 'ER_NO_SUCH_TABLE') return false;
        throw error;
    }
};

const ensureArchivedMembersTable = async(held = null) => {
    if (hasEnsuredArchivedMembersTable) return;
    if (held && await archivedTableExists(held)) {
        hasEnsuredArchivedMembersTable = true;
        return;
    }
    await db.query(`
        CREATE TABLE IF NOT EXISTS archived_members (
            id INT PRIMARY KEY AUTO_INCREMENT,
            account_id INT NOT NULL,
            archived_by_account_id INT NOT NULL,
            clan_id INT NULL,
            archived_reason TEXT NULL,
            account_json JSON NOT NULL,
            person_json JSON NULL,
            archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_archived_account (account_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    hasEnsuredArchivedMembersTable = true;
};

module.exports = {
    hasEnsuredArchivedMembersTable,
    ensureArchivedMembersTable,
};
