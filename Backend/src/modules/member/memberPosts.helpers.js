const db = require("../../config/db");

const normalizePostStats = (post) => ({
  ...post,
  like_count: Number(post.like_count || 0),
  comment_count: Number(post.comment_count || 0),
  liked_by_me: post.liked_by_me === true || post.liked_by_me === 1 || post.liked_by_me === "1",
});

// Bảng thích/bình luận có thể chưa được tạo trên một số database (chỉ chạy migration bài viết cũ).
let postInteractionTablesReady = false;
const ensurePostInteractionTables = async () => {
  if (postInteractionTablesReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS post_likes (
      id INT NOT NULL AUTO_INCREMENT,
      post_id INT NOT NULL,
      person_id INT NOT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY UK_post_person (post_id, person_id),
      KEY FK_PostLikes_Person (person_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS post_comments (
      id INT NOT NULL AUTO_INCREMENT,
      post_id INT NOT NULL,
      person_id INT NOT NULL,
      parent_id INT DEFAULT NULL,
      content TEXT COLLATE utf8mb4_unicode_ci NOT NULL,
      created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_comment_post (post_id),
      KEY FK_Comments_Person (person_id),
      KEY FK_Comments_Parent (parent_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  postInteractionTablesReady = true;
};

// Lỗi dữ liệu thường gặp khi thích/bình luận -> thông báo dễ hiểu thay vì 500 chung chung.
const postInteractionErrorResponse = (res, error, fallbackMessage) => {
  if (error?.code === "ER_NO_REFERENCED_ROW_2" || error?.code === "ER_NO_REFERENCED_ROW") {
    return res.status(409).json({
      success: false,
      code: "PROFILE_OR_POST_MISSING",
      message: "Hồ sơ thành viên của tài khoản hoặc bài viết không còn tồn tại. Hãy liên hệ quản lý để liên kết lại hồ sơ.",
    });
  }
  if (error?.code === "ER_BAD_FIELD_ERROR" || error?.code === "ER_NO_SUCH_TABLE") {
    postInteractionTablesReady = false;
  }
  return res.status(500).json({ success: false, code: error?.code || null, message: fallbackMessage });
};

const getApprovedClanPost = async (postId, clanId) => {
  const numericPostId = Number(postId);
  if (!Number.isInteger(numericPostId) || numericPostId <= 0 || !clanId) return null;

  const [rows] = await db.query(
    "SELECT id, clan_id FROM posts WHERE id = ? AND clan_id = ? AND status = 'approved' LIMIT 1",
    [numericPostId, clanId]
  );
  return rows[0] || null;
};

module.exports = {
  normalizePostStats,
  ensurePostInteractionTables,
  postInteractionErrorResponse,
  getApprovedClanPost,
};
