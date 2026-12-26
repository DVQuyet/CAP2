const db = require("../../config/db");

let schemaReady = false;

const ensureFamilyMemoriesSchema = async () => {
  if (schemaReady) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS family_memories (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      clan_id BIGINT UNSIGNED NOT NULL,
      author_account_id BIGINT UNSIGNED NULL,
      author_person_id BIGINT UNSIGNED NULL,
      title VARCHAR(255) NOT NULL,
      content TEXT NULL,
      media_id BIGINT UNSIGNED NULL,
      media_url TEXT NULL,
      media_type VARCHAR(30) NOT NULL DEFAULT 'text',
      mime_type VARCHAR(120) NULL,
      original_filename VARCHAR(255) NULL,
      visibility ENUM('clan','selected','private') NOT NULL DEFAULT 'clan',
      scheduled_publish_at DATETIME NULL,
      status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
      rejection_reason TEXT NULL,
      approved_by_account_id BIGINT UNSIGNED NULL,
      approved_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_family_memories_clan_status (clan_id, status),
      KEY idx_family_memories_visibility (clan_id, visibility),
      KEY idx_family_memories_scheduled (clan_id, scheduled_publish_at),
      KEY idx_family_memories_author (author_account_id),
      KEY idx_family_memories_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [columns] = await db.query("SHOW COLUMNS FROM family_memories");
  const columnNames = new Set(columns.map((column) => column.Field));

  if (!columnNames.has("visibility")) {
    await db.query("ALTER TABLE family_memories ADD COLUMN visibility ENUM('clan','selected','private') NOT NULL DEFAULT 'clan' AFTER original_filename");
  }

  if (!columnNames.has("scheduled_publish_at")) {
    await db.query("ALTER TABLE family_memories ADD COLUMN scheduled_publish_at DATETIME NULL AFTER visibility");
  }

  await db.query(`
    CREATE TABLE IF NOT EXISTS family_memory_readers (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      memory_id BIGINT UNSIGNED NOT NULL,
      clan_id BIGINT UNSIGNED NOT NULL,
      reader_account_id BIGINT UNSIGNED NULL,
      reader_person_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_family_memory_reader_account (memory_id, reader_account_id),
      UNIQUE KEY uk_family_memory_reader_person (memory_id, reader_person_id),
      KEY idx_family_memory_readers_account (reader_account_id),
      KEY idx_family_memory_readers_person (reader_person_id),
      CONSTRAINT fk_family_memory_readers_memory FOREIGN KEY (memory_id) REFERENCES family_memories(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  schemaReady = true;
};

const inferMemoryMediaType = (mimeType) => {
  const mime = String(mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'text';
};

const mapMemoryRow = (row) => ({
  ...row,
  media_id: row.media_id || null,
  // URL lưu lúc upload đã kèm khóa truy cập (?k=); chỉ dựng từ id khi thiếu URL.
  media_url: row.media_url || (row.media_id ? `/api/media/${row.media_id}` : null),
  author_name: row.author_name || row.author_email || 'Thành viên dòng họ',
  visibility: row.visibility || 'clan',
  scheduled_publish_at: row.scheduled_publish_at || null,
  reader_count: Number(row.reader_count || 0),
});

const normalizeMemoryVisibility = (value) => {
  const normalized = String(value || '').trim().toLowerCase();
  return ['clan', 'selected', 'private'].includes(normalized) ? normalized : 'clan';
};

const parseMemorySchedule = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const normalized = raw.replace('T', ' ').slice(0, 19);
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6] || '00'}`;
};

const normalizeMemoryReaders = (value) => {
  const rows = Array.isArray(value) ? value : [];
  const seen = new Set();
  return rows
    .map((item) => ({
      account_id: Number(item?.account_id || 0) || null,
      person_id: Number(item?.person_id || 0) || null,
    }))
    .filter((item) => item.account_id || item.person_id)
    .filter((item) => {
      const key = `${item.account_id || 'a0'}:${item.person_id || 'p0'}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 100);
};

module.exports = {
  ensureFamilyMemoriesSchema,
  inferMemoryMediaType,
  mapMemoryRow,
  normalizeMemoryVisibility,
  parseMemorySchedule,
  normalizeMemoryReaders,
};
