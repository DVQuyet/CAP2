-- Lịch: gom phần schema mà modules/calendar trước đây tự ALTER/CREATE lúc xử lý request (bỏ khỏi mã từ 26/12/2026).
-- Bảng calendar_events đủ cột do database/schema/02_modules.sql tạo; file này nâng DB cũ: calendar_events thiếu visibility /
-- person_id / repeat_yearly (migration 23/10 nằm trước mốc nên migrate bỏ qua), events thiếu start_date / end_date / status.
-- Mỗi bước tự kiểm information_schema rồi mới đổi, nên chạy lại hoặc chạy tiếp sau khi lỗi giữa file đều an toàn.

-- 1. calendar_events
SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND COLUMN_NAME = 'visibility');
SET @ddl := IF(@has = 0, 'ALTER TABLE calendar_events ADD COLUMN visibility ENUM(''personal'',''global'') NOT NULL DEFAULT ''global'' AFTER note', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND COLUMN_NAME = 'person_id');
SET @ddl := IF(@has = 0, 'ALTER TABLE calendar_events ADD COLUMN person_id INT NULL AFTER note', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND COLUMN_NAME = 'repeat_yearly');
SET @ddl := IF(@has = 0, 'ALTER TABLE calendar_events ADD COLUMN repeat_yearly TINYINT(1) NOT NULL DEFAULT 0 AFTER person_id', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND INDEX_NAME = 'idx_calendar_events_visibility');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_calendar_events_visibility ON calendar_events (clan_id, visibility, event_date)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. events (sự kiện dòng họ do quản lý tạo)
SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'start_date');
SET @ddl := IF(@has = 0, 'ALTER TABLE events ADD COLUMN start_date DATE NULL AFTER title', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'end_date');
SET @ddl := IF(@has = 0, 'ALTER TABLE events ADD COLUMN end_date DATE NULL AFTER start_date', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'status');
SET @ddl := IF(@has = 0, 'ALTER TABLE events ADD COLUMN status ENUM(''upcoming'',''ongoing'',''ended'') NOT NULL DEFAULT ''upcoming'' AFTER end_date', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND INDEX_NAME = 'idx_events_clan_range');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_events_clan_range ON events (clan_id, start_date, end_date)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Sự kiện cũ chỉ có event_date: điền ngày bắt đầu, kết thúc một lần. Mã đọc vẫn COALESCE về event_date nên dòng mới
--    thiếu hai cột này không sai; không cần cập nhật lại mỗi lần mở lịch.
UPDATE events
SET start_date = COALESCE(start_date, event_date),
    end_date = COALESCE(end_date, start_date, event_date)
WHERE event_date IS NOT NULL
  AND (start_date IS NULL OR end_date IS NULL);
