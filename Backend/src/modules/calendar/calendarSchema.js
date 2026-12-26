const db = require('../../config/db');

// Kiểm và bổ sung schema của lịch. Các ALTER/CREATE lúc chạy chuyển nguyên từ calendar.controller.js.
let schemaReady = false;
let managerEventSchemaReady = false;
let personLinkSupport = null;
let personLinkCheckedAt = 0;

const ensureManagerEventsForCalendarSchema = async () => {
  if (managerEventSchemaReady) return;

  const [columns] = await db.query('SHOW COLUMNS FROM events');
  const names = new Set(columns.map((column) => column.Field));

  if (!names.has('start_date')) {
    await db.query('ALTER TABLE events ADD COLUMN start_date DATE NULL AFTER title');
  }

  if (!names.has('end_date')) {
    await db.query('ALTER TABLE events ADD COLUMN end_date DATE NULL AFTER start_date');
  }

  if (!names.has('status')) {
    await db.query("ALTER TABLE events ADD COLUMN status ENUM('upcoming','ongoing','ended') NOT NULL DEFAULT 'upcoming' AFTER end_date");
  }

  await db.query(`
    UPDATE events
    SET
      start_date = COALESCE(start_date, event_date),
      end_date = COALESCE(end_date, start_date, event_date)
    WHERE event_date IS NOT NULL
      AND (start_date IS NULL OR end_date IS NULL)
  `);

  try {
    await db.query('CREATE INDEX idx_events_clan_range ON events (clan_id, start_date, end_date)');
  } catch (error) {
    if (error?.code !== 'ER_DUP_KEYNAME') throw error;
  }

  managerEventSchemaReady = true;
};

const ensureCalendarSchema = async () => {
  if (schemaReady) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS calendar_events (
      id INT PRIMARY KEY AUTO_INCREMENT,
      clan_id INT NULL,
      creator_account_id INT NOT NULL,
      title VARCHAR(255) NOT NULL,
      event_date DATE NOT NULL,
      event_time VARCHAR(10) NULL,
      type VARCHAR(30) NOT NULL DEFAULT 'personal',
      note TEXT NULL,
      visibility ENUM('personal','global') NOT NULL DEFAULT 'global',
      reminder_days INT NOT NULL DEFAULT 0,
      reminder_sent_at DATETIME NULL,
      email_sent_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_calendar_events_clan_date (clan_id, event_date),
      KEY idx_calendar_events_visibility (clan_id, visibility, event_date),
      KEY idx_calendar_events_reminder (reminder_sent_at, event_date),
      KEY idx_calendar_events_creator (creator_account_id),
      CONSTRAINT fk_calendar_events_creator FOREIGN KEY (creator_account_id) REFERENCES accounts(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  const [columns] = await db.query(
    "SHOW COLUMNS FROM calendar_events LIKE 'visibility'"
  );

  if (!columns.length) {
    await db.query(
      "ALTER TABLE calendar_events ADD COLUMN visibility ENUM('personal','global') NOT NULL DEFAULT 'global' AFTER note"
    );
  }

  try {
    await db.query(
      'CREATE INDEX idx_calendar_events_visibility ON calendar_events (clan_id, visibility, event_date)'
    );
  } catch (error) {
    if (error?.code !== 'ER_DUP_KEYNAME') throw error;
  }

  // Sự kiện gắn với một người (giỗ, sinh nhật) và lặp hằng năm: thêm 2 cột nullable/mặc định 0, chỉ thêm khi chưa có.
  const [personColumns] = await db.query("SHOW COLUMNS FROM calendar_events LIKE 'person_id'");
  if (!personColumns.length) {
    await db.query('ALTER TABLE calendar_events ADD COLUMN person_id INT NULL AFTER note');
  }
  const [repeatColumns] = await db.query("SHOW COLUMNS FROM calendar_events LIKE 'repeat_yearly'");
  if (!repeatColumns.length) {
    await db.query('ALTER TABLE calendar_events ADD COLUMN repeat_yearly TINYINT(1) NOT NULL DEFAULT 0 AFTER person_id');
  }
  personLinkSupport = null;

  schemaReady = true;
};

// Cột person_id/repeat_yearly có thể chưa tồn tại (production chưa chạy migration, DISABLE_RUNTIME_DDL bỏ qua ALTER):
// kiểm tra bằng SHOW COLUMNS, nhớ kết quả "có" mãi, kết quả "chưa có" chỉ nhớ 60 giây để migration xong là dùng được.
const hasPersonLinkColumns = async () => {
  if (personLinkSupport === true) return true;
  if (personLinkSupport === false && Date.now() - personLinkCheckedAt < 60000) return false;
  try {
    const [rows] = await db.query("SHOW COLUMNS FROM calendar_events WHERE Field IN ('person_id', 'repeat_yearly')");
    personLinkSupport = Array.isArray(rows) && rows.length >= 2;
  } catch (error) {
    personLinkSupport = false;
  }
  personLinkCheckedAt = Date.now();
  return personLinkSupport;
};

// calendar.controller gọi lúc nạp: nạp lại module (test) thì dò lại cột từ đầu.
const forgetPersonLinkSupport = () => {
  personLinkSupport = null;
};

module.exports = { ensureManagerEventsForCalendarSchema, ensureCalendarSchema, hasPersonLinkColumns, forgetPersonLinkSupport };
