-- Chỉ bổ sung cấu trúc. Các cột cần cho chỉ mục được kiểm tra trước vì registry chạy sau migration.

-- Gia đình theo cha hoặc mẹ.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'families' AND INDEX_NAME = 'idx_families_father_clan');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_families_father_clan ON families (father_id, clan_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'families' AND INDEX_NAME = 'idx_families_mother_clan');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_families_mother_clan ON families (mother_id, clan_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Thông báo. ensureNotificationSchema chỉ tạo chỉ mục chưa đọc khi chính nó thêm cột.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND COLUMN_NAME = 'receiver_account_id');
SET @ddl := IF(@has = 0, 'ALTER TABLE notifications ADD COLUMN receiver_account_id INT NULL AFTER receiver_person_id', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'notifications' AND INDEX_NAME = 'idx_notify_account_unread');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_notify_account_unread ON notifications (receiver_account_id, is_read)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Báo cáo thu, chi theo dòng họ, trạng thái và khoảng thời gian.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_contributions' AND INDEX_NAME = 'idx_contrib_clan_status_date');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_contrib_clan_status_date ON event_contributions (clan_id, status, contribution_date)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_costs' AND INDEX_NAME = 'idx_costs_clan_status_created');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_costs_clan_status_created ON event_costs (clan_id, status, created_at)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Tham chiếu tệp theo ID. Không giả định bảng chiến dịch cũ đã có cột mã QR.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_contributions' AND INDEX_NAME = 'idx_contrib_evidence_clan');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_contrib_evidence_clan ON event_contributions (evidence_media_id, clan_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'event_costs' AND INDEX_NAME = 'idx_costs_evidence_clan');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_costs_evidence_clan ON event_costs (evidence_media_id, clan_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fund_campaigns' AND INDEX_NAME = 'idx_campaign_qr_clan');
SET @cols := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fund_campaigns' AND COLUMN_NAME IN ('qr_code_media_id', 'clan_id'));
SET @needed := IF(@has = 0 AND @cols = 2, 1, 0);
SET @ddl := IF(@needed = 1, 'CREATE INDEX idx_campaign_qr_clan ON fund_campaigns (qr_code_media_id, clan_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Lịch sử chat. Thêm hidden_at như ensureChatbotHiddenSchema. Bỏ qua chỉ mục nếu bảng cũ chưa đủ cột.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'chatbot_messages' AND COLUMN_NAME = 'hidden_at');
SET @ddl := IF(@has = 0, 'ALTER TABLE chatbot_messages ADD COLUMN hidden_at TIMESTAMP NULL DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'chatbot_messages' AND INDEX_NAME = 'idx_chatbot_account_history');
SET @cols := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'chatbot_messages' AND COLUMN_NAME IN ('account_id', 'clan_id', 'hidden_at', 'current_member_id', 'id'));
SET @needed := IF(@has = 0 AND @cols = 5, 1, 0);
SET @ddl := IF(@needed = 1, 'CREATE INDEX idx_chatbot_account_history ON chatbot_messages (account_id, clan_id, hidden_at, current_member_id, id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
