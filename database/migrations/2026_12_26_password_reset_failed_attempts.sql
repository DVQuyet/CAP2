-- DB cũ tạo password_reset_tokens trước khi có bộ đếm sai mã thì thiếu cột này, đặt lại mật khẩu lỗi khi bật DISABLE_RUNTIME_DDL.
-- database/schema/init.sql đã tạo bảng trước bước này. Chạy lại nhiều lần không đổi gì.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'password_reset_tokens' AND COLUMN_NAME = 'failed_attempts');
SET @ddl := IF(@has = 0, 'ALTER TABLE password_reset_tokens ADD COLUMN failed_attempts INT NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
