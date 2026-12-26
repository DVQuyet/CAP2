const db = require("../../config/db");

const normalizePostStats = (post) => ({
  ...post,
  like_count: Number(post.like_count || 0),
  comment_count: Number(post.comment_count || 0),
  liked_by_me: post.liked_by_me === true || post.liked_by_me === 1 || post.liked_by_me === "1",
});

// Bảng post_likes, post_comments do database/schema/init.sql tạo (npm run migrate luôn nạp file này).
// Lỗi dữ liệu thường gặp khi thích/bình luận -> thông báo dễ hiểu thay vì 500 chung chung.
const postInteractionErrorResponse = (res, error, fallbackMessage) => {
  if (error?.code === "ER_NO_REFERENCED_ROW_2" || error?.code === "ER_NO_REFERENCED_ROW") {
    return res.status(409).json({
      success: false,
      code: "PROFILE_OR_POST_MISSING",
      message: "Hồ sơ thành viên của tài khoản hoặc bài viết không còn tồn tại. Hãy liên hệ quản lý để liên kết lại hồ sơ.",
    });
  }
  return res.status(500).json({ success: false, message: fallbackMessage });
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
  postInteractionErrorResponse,
  getApprovedClanPost,
};
