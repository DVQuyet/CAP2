-- Kho lưu trữ: mỗi tài khoản (hoặc người chưa có tài khoản, lưu bằng -person_id) chỉ có một dòng.
-- init.sql tạo bảng không có khóa duy nhất nên "INSERT ... ON DUPLICATE KEY UPDATE" không bao giờ gộp: bấm xóa hai lần
-- sinh hai dòng, phục hồi một dòng thì người đó vẫn bị ẩn và tài khoản vẫn bị khóa.
-- 1) Giữ dòng mới nhất của mỗi tài khoản. 2) Tạo khóa duy nhất nếu chưa có (bảng do ensureArchivedMembersTable tạo đã có).
DELETE FROM archived_members
WHERE account_id IS NOT NULL
  AND id NOT IN (
    SELECT keep_id FROM (SELECT MAX(id) AS keep_id FROM archived_members GROUP BY account_id) AS newest
  );

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'archived_members' AND INDEX_NAME = 'uk_archived_account');
SET @ddl := IF(@has = 0, 'CREATE UNIQUE INDEX uk_archived_account ON archived_members (account_id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
