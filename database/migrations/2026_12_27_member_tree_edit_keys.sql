-- Khóa sửa cây tạm thời (quản lý cấp cho thành viên): phần schema mà Backend/src/shared/utils/treeEditPermissions.js
-- trước đây tự CREATE/ALTER lúc xử lý request (bỏ khỏi mã từ 26/12/2026).
-- Bảng đủ cột do database/schema/03_modules.sql tạo (migrate chạy file đó trước); file này để DB dựng từ trước có cùng kết quả:
--   1. chưa có bảng thì tạo, đúng định nghĩa trong 03_modules.sql;
--   2. bảng cũ thiếu cột raw_key thì thêm.
-- Không sửa, không xóa dòng nào. Mỗi bước tự kiểm trước khi đổi nên chạy lại nhiều lần an toàn.

-- 1. Bảng
CREATE TABLE IF NOT EXISTS `member_tree_edit_keys` (
  `id` int NOT NULL AUTO_INCREMENT,
  `member_account_id` int NOT NULL,
  `member_person_id` int NOT NULL,
  `clan_id` int NOT NULL,
  `raw_key` varchar(80) DEFAULT NULL,
  `key_hash` char(64) NOT NULL,
  `expires_at` datetime NOT NULL,
  `created_by_account_id` int NOT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_member_tree_edit_key_member` (`member_account_id`),
  KEY `idx_member_tree_edit_key_person` (`member_person_id`),
  KEY `idx_member_tree_edit_key_expires` (`expires_at`),
  CONSTRAINT `fk_member_tree_edit_key_account` FOREIGN KEY (`member_account_id`) REFERENCES `accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_member_tree_edit_key_person` FOREIGN KEY (`member_person_id`) REFERENCES `people` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 2. Cột raw_key cho bảng tạo từ bản mã cũ (trước khi có cột này)
SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_tree_edit_keys' AND COLUMN_NAME = 'raw_key');
SET @ddl := IF(@has = 0, 'ALTER TABLE member_tree_edit_keys ADD COLUMN raw_key VARCHAR(80) NULL AFTER clan_id', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
