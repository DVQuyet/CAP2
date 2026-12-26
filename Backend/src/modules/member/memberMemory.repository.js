const db = require("../../config/db");
const { withRelationTransaction } = require("../genealogy/relationCommand.service");
const { NOT_ARCHIVED_SQL } = require("../genealogy/hiddenPeople.service");

// Ưu tiên tài khoản liên kết trực tiếp. Chọn một ID trước khi lấy email của tài khoản đó.
async function findClanReaders(clanId) {
  const [rows] = await db.query(
    `SELECT r.person_id, r.display_name, r.generation, r.clan_id, r.account_id, chosen.email
     FROM (
       SELECT p.id AS person_id, p.display_name, p.generation, p.clan_id,
              COALESCE(MAX(a.id), MAX(ac.account_id)) AS account_id
       FROM people p
       LEFT JOIN accounts a ON a.person_id = p.id
       LEFT JOIN account_clans ac ON ac.person_id = p.id AND ac.status = 'active'
       WHERE p.clan_id = ? AND ${NOT_ARCHIVED_SQL}
         AND COALESCE(CAST(p.is_living AS CHAR), '1') <> '0'
       GROUP BY p.id, p.display_name, p.generation, p.clan_id
     ) r
     LEFT JOIN accounts chosen ON chosen.id = r.account_id
     ORDER BY r.display_name ASC, r.person_id ASC
     LIMIT 500`,
    [clanId]
  );
  return rows;
}

// Kỷ niệm và danh sách người được đọc ghi cùng nhau: thiếu danh sách thì kỷ niệm "chọn người" không ai mở được.
// beforeWrite(connection): kiểm chạy trong cùng transaction với lệnh ghi (vd hạn mức riêng tư); ném lỗi thì không ghi gì.
function createMemory(memory, readers, beforeWrite = null) {
  return withRelationTransaction(null, async (connection) => {
    if (beforeWrite) await beforeWrite(connection);
    const columns = Object.keys(memory);
    const approvedAt = memory.status === "approved" ? "CURRENT_TIMESTAMP" : "NULL";
    const [created] = await connection.query(
      `INSERT INTO family_memories (${columns.join(", ")}, approved_at)
       VALUES (${columns.map(() => "?").join(", ")}, ${approvedAt})`,
      Object.values(memory)
    );
    if (readers.length) {
      await connection.query(
        `INSERT IGNORE INTO family_memory_readers (memory_id, clan_id, reader_account_id, reader_person_id)
         VALUES ${readers.map(() => "(?, ?, ?, ?)").join(", ")}`,
        readers.flatMap((reader) => [created.insertId, memory.clan_id, reader.account_id, reader.person_id])
      );
    }
    return created.insertId;
  });
}

// Rời chế độ "chọn người đọc" thì bỏ luôn danh sách cũ, để lần sau chọn lại không vô tình mở cho người đã bị rút quyền.
function updateMemory(memoryId, sets, values, { clearReaders, beforeWrite = null }) {
  return withRelationTransaction(null, async (connection) => {
    if (beforeWrite) await beforeWrite(connection);
    await connection.query(
      `UPDATE family_memories SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [...values, memoryId]
    );
    if (clearReaders) await connection.query("DELETE FROM family_memory_readers WHERE memory_id = ?", [memoryId]);
  });
}

// Tệp đính kèm của kỷ niệm riêng tư: mỗi kỷ niệm một tệp. Tệp chỉ có URL (không nằm trong media_files) tính 1 tệp, 0 byte.
const PRIVATE_ATTACHMENT_SQL = `FROM family_memories fm
     LEFT JOIN media_files mf ON mf.id = fm.media_id
     WHERE fm.visibility = 'private' AND (fm.media_id IS NOT NULL OR COALESCE(fm.media_url, '') <> '')`;

// Khóa dòng tài khoản tới hết transaction: các yêu cầu ghi kỷ niệm riêng tư của cùng một tài khoản xếp hàng.
const lockAccount = (connection, accountId) => connection.query('SELECT id FROM accounts WHERE id = ? FOR UPDATE', [accountId]);

async function privateAttachmentUsage(accountId, executor = db) {
  const [[row]] = await executor.query(
    `SELECT COUNT(*) AS files, COALESCE(SUM(mf.file_size_bytes), 0) AS bytes ${PRIVATE_ATTACHMENT_SQL} AND fm.author_account_id = ?`,
    [accountId]
  );
  return { files: Number(row?.files || 0), bytes: Number(row?.bytes || 0) };
}

// Chỉ số đếm theo từng tài khoản trong một họ; không lấy tiêu đề, nội dung hay tên tệp.
async function privateAttachmentUsageByClan(clanId) {
  const [rows] = await db.query(
    `SELECT fm.author_account_id AS account_id, MAX(fm.author_person_id) AS person_id, MAX(p.display_name) AS display_name,
            COUNT(*) AS files, COALESCE(SUM(mf.file_size_bytes), 0) AS bytes
     ${PRIVATE_ATTACHMENT_SQL.replace('WHERE', 'LEFT JOIN people p ON p.id = fm.author_person_id WHERE')} AND fm.clan_id = ?
     GROUP BY fm.author_account_id
     ORDER BY bytes DESC, files DESC, account_id ASC`,
    [clanId]
  );
  return rows;
}

async function mediaFileSize(mediaId, executor = db) {
  const [[row]] = await executor.query('SELECT file_size_bytes FROM media_files WHERE id = ? LIMIT 1', [mediaId]);
  return Number(row?.file_size_bytes || 0);
}

module.exports = {
  createMemory, updateMemory, findClanReaders,
  privateAttachmentUsage, privateAttachmentUsageByClan, mediaFileSize, lockAccount,
};
