-- Bài viết: hai chỉ mục cho hai câu đọc thường dùng, trước đây phải quét cả bảng posts (docs/SOAT_CSDL_2026_12_26.md mục 4.4).
--   idx_posts_author_created (author_id, created_at): "Bài của tôi", lọc author_id rồi xếp created_at mới nhất trước
--     (Backend/src/modules/member/memberPost.controller.js).
--   idx_posts_clan_status_created (clan_id, status, created_at, id): bảng tin của dòng họ, lọc clan_id + status = 'approved',
--     xếp created_at, id mới nhất trước (Backend/src/modules/member/memberPostInteraction.controller.js).
-- Chỉ thêm chỉ mục: không sửa, không xóa dòng nào, không bỏ chỉ mục cũ. Mỗi chỉ mục tự kiểm information_schema rồi mới tạo,
-- nên chạy lại an toàn. Tạo chỉ mục phải đọc hết bảng posts: nên chạy lúc vắng người dùng.

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = 'idx_posts_author_created');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_posts_author_created ON posts (author_id, created_at)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_NAME = 'idx_posts_clan_status_created');
SET @ddl := IF(@has = 0, 'CREATE INDEX idx_posts_clan_status_created ON posts (clan_id, status, created_at, id)', 'SELECT 1');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
