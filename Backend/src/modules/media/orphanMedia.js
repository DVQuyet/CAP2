// Tìm tệp tải lên rồi bỏ dở: dòng media_files không còn dữ liệu nào trỏ tới. Chỉ dùng cho scripts/media-orphans.js chạy tay,
// không gọi từ tác vụ nền. Thà giữ thừa còn hơn xóa nhầm: quét mọi bảng trong DB (không chỉ SOURCES), lỗi đọc thì dừng.
const crypto = require('node:crypto');
const db = require('../../config/db');
const { SOURCES } = require('../../shared/utils/mediaReferences');
const { withRelationTransaction } = require('../genealogy/relationCommand.service');

const MIN_DAYS = 7;
const BATCH = 100;
const quote = (name) => `\`${String(name).replace(/`/g, '``')}\``;

function requireDays(days) {
    if (!Number.isInteger(days) || days < MIN_DAYS) throw new Error(`Số ngày phải là số nguyên từ ${MIN_DAYS} trở lên.`);
    return days;
}

// Cột id trỏ tới tệp (…media_id và các cột đã khai trong SOURCES) và mọi cột chữ/JSON có thể chứa URL /api/media/<id>.
async function referenceColumns(connection) {
    const [columns] = await connection.query(
        `SELECT c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.DATA_TYPE AS data_type
         FROM INFORMATION_SCHEMA.COLUMNS c
         JOIN INFORMATION_SCHEMA.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
         WHERE c.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE' AND c.TABLE_NAME <> 'media_files'`
    );
    const declared = new Set(SOURCES.flatMap((source) => source.ids.map((id) => `${source.table}.${id}`)));
    const ids = columns.filter((c) => /int$/i.test(c.data_type)
        && (/(^|_)media_id$/i.test(c.column_name) || declared.has(`${c.table_name}.${c.column_name}`)));
    const texts = columns.filter((c) => /char|text|json/i.test(c.data_type));
    if (!ids.length || !texts.length) throw new Error('Không đọc được danh sách cột trong DB; dừng để tránh coi nhầm mọi tệp là mồ côi.');
    return { ids, texts };
}

async function referencedIds(connection = db) {
    const { ids, texts } = await referenceColumns(connection);
    const used = new Set();
    for (const { table_name: table, column_name: column } of ids) {
        const [rows] = await connection.query(`SELECT DISTINCT ${quote(column)} AS value FROM ${quote(table)} WHERE ${quote(column)} IS NOT NULL`);
        rows.forEach((row) => used.add(Number(row.value)));
    }
    for (const { table_name: table, column_name: column } of texts) {
        const [rows] = await connection.query(`SELECT ${quote(column)} AS value FROM ${quote(table)} WHERE CAST(${quote(column)} AS CHAR) LIKE '%api/media/%'`);
        for (const row of rows) {
            const text = typeof row.value === 'string' ? row.value : JSON.stringify(row.value);
            for (const match of text.matchAll(/api\/media\/(\d+)/g)) used.add(Number(match[1]));
        }
    }
    return used;
}

// Tệp cũ hơn `days` ngày mà không dữ liệu nào dùng. Chỉ đọc.
async function findOrphans(days) {
    requireDays(days);
    const [files] = await db.query(
        `SELECT id, clan_id, owner_account_id, usage_type, mime_type, file_size_bytes, created_at
         FROM media_files WHERE created_at < NOW() - INTERVAL ? DAY ORDER BY id`, [days]
    );
    const used = await referencedIds(); // đọc sau danh sách tệp: dữ liệu vừa lưu cũng được tính là đang dùng
    return files.filter((file) => !used.has(Number(file.id)));
}

// Mã xác nhận của đúng danh sách tệp trong báo cáo: "<số tệp>-<12 ký tự băm của các id>".
function confirmCode(files) {
    const ids = files.map((file) => Number(file.id)).sort((a, b) => a - b).join(',');
    return `${files.length}-${crypto.createHash('sha256').update(ids).digest('hex').slice(0, 12)}`;
}

// Khóa các dòng tệp rồi mới quét lại nơi dùng: ai lưu bài hay ảnh đại diện trỏ tới tệp đang khóa phải chờ (khóa ngoại),
// ai lưu xong trước đó thì lần quét này thấy. Cột không có khóa ngoại (URL trong chữ) vẫn còn khe hở bằng thời gian quét.
async function deleteUnused(ids) {
    return withRelationTransaction(null, async (connection) => {
        await connection.query('SELECT id FROM media_files WHERE id IN (?) FOR UPDATE', [ids]);
        const used = await referencedIds(connection);
        const unused = ids.filter((id) => !used.has(id));
        const [result] = unused.length ? await connection.query('DELETE FROM media_files WHERE id IN (?)', [unused]) : [{ affectedRows: 0 }];
        return { deleted: result.affectedRows, kept: ids.filter((id) => used.has(id)) };
    });
}

// code: mã xác nhận trong báo cáo người chạy đã xem. Danh sách đã đổi thì không xóa gì.
// Trả { deleted, kept }: kept là các tệp vừa được dùng trong lúc xóa nên giữ lại.
async function deleteOrphans(days, code) {
    const orphans = await findOrphans(days);
    if (confirmCode(orphans) !== code) {
        throw new Error(`Danh sách đã đổi (nay có ${orphans.length} tệp) hoặc mã xác nhận sai. Chưa xóa gì, hãy xem lại báo cáo.`);
    }
    const total = { deleted: 0, kept: [] };
    for (let i = 0; i < orphans.length; i += BATCH) {
        const { deleted, kept } = await deleteUnused(orphans.slice(i, i + BATCH).map((file) => Number(file.id)));
        total.deleted += deleted;
        total.kept.push(...kept);
    }
    return total;
}

module.exports = { MIN_DAYS, confirmCode, findOrphans, deleteOrphans };
