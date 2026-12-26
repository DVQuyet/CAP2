-- Lịch: sự kiện chung của cả họ do thành viên thường tạo phải được trưởng họ duyệt (quyết định của chủ dự án 26/12/2026).
-- approval_status mặc định 'approved' nên mọi lịch đang có được coi là đã duyệt; lịch chờ duyệt/bị từ chối lưu với
-- visibility = 'personal' (chỉ người tạo thấy), duyệt xong mới đổi thành 'global'.
-- Mỗi bước tự kiểm information_schema rồi mới đổi, nên chạy lại an toàn.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND COLUMN_NAME = 'approval_status');
SET @ddl := IF(@has = 0, 'ALTER TABLE calendar_events ADD COLUMN approval_status ENUM(''approved'',''pending'',''rejected'') NOT NULL DEFAULT ''approved'' AFTER visibility', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND COLUMN_NAME = 'rejection_reason');
SET @ddl := IF(@has = 0, 'ALTER TABLE calendar_events ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER approval_status', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'calendar_events' AND INDEX_NAME = 'idx_calendar_events_approval');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_calendar_events_approval ON calendar_events (clan_id, approval_status)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
