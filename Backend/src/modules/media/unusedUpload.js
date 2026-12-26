// Bỏ tệp vừa tải lên mà yêu cầu dùng nó bị từ chối (vd hết hạn mức kỷ niệm riêng tư), để không nằm lại trong media_files.
// Thà giữ thừa còn hơn xóa nhầm: chỉ xóa tệp của đúng người gọi, mới tải trong RECENT_HOURS giờ và chưa dòng nào trong
// SOURCES dùng; gặp lỗi (kể cả khóa ngoại từ bảng khác) thì giữ lại, scripts/media-orphans.js dọn sau.
const { SOURCES } = require('../../shared/utils/mediaReferences');
const { withRelationTransaction } = require('../genealogy/relationCommand.service');

const RECENT_HOURS = 1;

async function isUsed(connection, mediaId) {
    for (const source of SOURCES) {
        // INSTR khớp cả id dài hơn (…/50 trong …/501): chỉ làm giữ thừa, không xóa nhầm.
        const matches = [...source.ids.map((column) => `r.${column} = ?`), ...source.urls.map((column) => `INSTR(r.${column}, ?) > 0`)];
        const params = [...source.ids.map(() => mediaId), ...source.urls.map(() => `/api/media/${mediaId}`)];
        try {
            const [rows] = await connection.query(`SELECT 1 AS used FROM ${source.table} r WHERE ${matches.join(' OR ')} LIMIT 1`, params);
            if (rows.length) return true;
        } catch (error) {
            // Bảng/cột chưa có ở bản cài cũ: bảng đó không thể đang dùng tệp.
            if (error.code !== 'ER_NO_SUCH_TABLE' && error.code !== 'ER_BAD_FIELD_ERROR') throw error;
        }
    }
    return false;
}

// Trả true nếu đã xóa. Khóa dòng tệp trước khi xét nơi dùng, như scripts/media-orphans.js.
async function discardUnusedUpload(accountId, mediaId) {
    if (!(Number(accountId) > 0) || !(Number(mediaId) > 0)) return false;
    try {
        return await withRelationTransaction(null, async (connection) => {
            const [rows] = await connection.query(
                `SELECT id FROM media_files
                 WHERE id = ? AND owner_account_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL ${RECENT_HOURS} HOUR) FOR UPDATE`,
                [mediaId, accountId]
            );
            if (!rows.length || await isUsed(connection, mediaId)) return false;
            const [result] = await connection.query('DELETE FROM media_files WHERE id = ? AND owner_account_id = ?', [mediaId, accountId]);
            return result.affectedRows > 0;
        });
    } catch (_) {
        return false;
    }
}

module.exports = { discardUnusedUpload, RECENT_HOURS };
