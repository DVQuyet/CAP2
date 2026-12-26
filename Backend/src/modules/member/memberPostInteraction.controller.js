const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { getAccountContext, canModifyClanContent } = require("./memberAccount.helpers");
const {
  normalizePostStats,
  ensurePostInteractionTables,
  postInteractionErrorResponse,
  getApprovedClanPost,
} = require("./memberPosts.helpers");

exports.getGeneralPosts = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id) {
      return res.status(400).json({ success: false, code: "NO_CLAN", message: "Tài khoản chưa thuộc dòng họ nào." });
    }

    const { limit: postsLimit, beforeId: postsBeforeId } = parsePageParams(req.query);
    const postsCursorSql = postsBeforeId
      ? 'AND (p.created_at, p.id) < (SELECT c.created_at, c.id FROM posts c WHERE c.id = ?)'
      : '';
    const [fetchedPosts] = await db.query(
      `SELECT p.id, p.author_id, p.description, p.content, p.image_url, p.image_media_id, p.created_at,
              COALESCE(NULLIF(TRIM(author.display_name), ''), 'Thành viên') as author_name,
              (SELECT COUNT(*) FROM post_likes pl WHERE pl.post_id = p.id) AS like_count,
              (SELECT COUNT(*) FROM post_comments pc WHERE pc.post_id = p.id) AS comment_count,
              EXISTS(
                SELECT 1
                FROM post_likes mine
                WHERE mine.post_id = p.id AND mine.person_id = ?
              ) AS liked_by_me
       FROM posts p
       JOIN accounts a ON p.author_id = a.id
       LEFT JOIN people author ON a.person_id = author.id
       WHERE p.clan_id = ? AND p.status = 'approved'
         ${postsCursorSql}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ?`,
      [context.person_id || 0, context.clan_id, ...(postsBeforeId ? [postsBeforeId] : []), postsLimit + 1]
    );
    const postsPage = finishPage(fetchedPosts, postsLimit);
    return res.json({
      success: true,
      posts: await Promise.all(postsPage.items.map(async ({ author_id, ...post }) => ({
        ...normalizePostStats(post), can_modify: await canModifyClanContent(req.user, author_id, context.clan_id, context),
      }))),
      has_more: postsPage.has_more,
      next_before_id: postsPage.next_before_id,
    });
  } catch (error) {
    console.error("getGeneralPosts error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy danh sách bài viết." });
  }
};

exports.getPostComments = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id) {
      return res.status(400).json({ success: false, code: "NO_CLAN", message: "Tài khoản chưa thuộc dòng họ nào." });
    }

    const post = await getApprovedClanPost(req.params.id, context.clan_id);
    if (!post) {
      return res.status(404).json({ success: false, message: "Không tìm thấy bài viết." });
    }

    const [comments] = await db.query(
      `SELECT pc.id, pc.post_id, pc.person_id, pc.parent_id, pc.content, pc.created_at,
              COALESCE(author.display_name, 'Thành viên') AS author_name
       FROM post_comments pc
       JOIN people author ON pc.person_id = author.id
       WHERE pc.post_id = ?
       ORDER BY COALESCE(pc.parent_id, pc.id), pc.created_at ASC`,
      [post.id]
    );

    return res.json({ success: true, comments });
  } catch (error) {
    console.error("getPostComments error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy bình luận bài viết." });
  }
};

exports.addPostComment = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id || !context.person_id) {
      return res.status(400).json({ success: false, message: "Tài khoản chưa liên kết hồ sơ thành viên." });
    }

    const post = await getApprovedClanPost(req.params.id, context.clan_id);
    if (!post) {
      return res.status(404).json({ success: false, message: "Không tìm thấy bài viết." });
    }

    const commentContent = req.body?.content !== undefined && req.body?.content !== null ? String(req.body.content).trim() : "";
    const parentId = req.body?.parent_id ? Number(req.body.parent_id) : null;
    if (!commentContent) {
      return res.status(400).json({ success: false, message: "Vui lòng nhập bình luận." });
    }
    if (commentContent.length > 5000) {
      return res.status(400).json({ success: false, message: "Bình luận quá dài (tối đa 5000 ký tự)." });
    }
    await ensurePostInteractionTables();

    if (parentId) {
      const [parentRows] = await db.query("SELECT id FROM post_comments WHERE id = ? AND post_id = ? LIMIT 1", [parentId, post.id]);
      if (!parentRows.length) {
        return res.status(400).json({ success: false, message: "Bình luận gốc không hợp lệ." });
      }
    }

    const [created] = await db.query(
      "INSERT INTO post_comments (post_id, person_id, parent_id, content) VALUES (?, ?, ?, ?)",
      [post.id, context.person_id, parentId || null, commentContent]
    );

    const [rows] = await db.query(
      `SELECT pc.id, pc.post_id, pc.person_id, pc.parent_id, pc.content, pc.created_at,
              COALESCE(author.display_name, 'Thành viên') AS author_name
       FROM post_comments pc
       JOIN people author ON pc.person_id = author.id
       WHERE pc.id = ?`,
      [created.insertId]
    );

    const io = req.app?.locals?.io;

if (io) {
  io.to(`clan_${context.clan_id}`).emit("post_feed_updated", {
    action: "comment_added",
    post_id: post.id,
    comment_id: created.insertId,
    clan_id: context.clan_id,
    actor_account_id: accountId,
    updated_at: new Date().toISOString(),
  });

}

    return res.status(201).json({ success: true, comment: rows[0] });
  } catch (error) {
    console.error("addPostComment error:", error);
    return postInteractionErrorResponse(res, error, "Lỗi thêm bình luận.");
  }
};

exports.togglePostLike = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id || !context.person_id) {
      return res.status(400).json({ success: false, message: "Tài khoản chưa liên kết hồ sơ thành viên." });
    }

    const post = await getApprovedClanPost(req.params.id, context.clan_id);
    if (!post) {
      return res.status(404).json({ success: false, message: "Không tìm thấy bài viết." });
    }

    await ensurePostInteractionTables();
    const [existing] = await db.query(
      "SELECT id FROM post_likes WHERE post_id = ? AND person_id = ? LIMIT 1",
      [post.id, context.person_id]
    );

    let liked = false;
    if (existing.length) {
      await db.query("DELETE FROM post_likes WHERE id = ?", [existing[0].id]);
    } else {
      // INSERT IGNORE: bấm thích hai lần liên tiếp không gây lỗi trùng khóa.
      await db.query("INSERT IGNORE INTO post_likes (post_id, person_id) VALUES (?, ?)", [post.id, context.person_id]);
      liked = true;
    }

    const [countRows] = await db.query("SELECT COUNT(*) AS like_count FROM post_likes WHERE post_id = ?", [post.id]);
    const likeCount = Number(countRows[0]?.like_count || 0);

const io = req.app?.locals?.io;

if (io) {
  io.to(`clan_${context.clan_id}`).emit("post_feed_updated", {
    action: "like_updated",
    post_id: post.id,
    clan_id: context.clan_id,
    actor_account_id: accountId,
    liked,
    like_count: likeCount,
    updated_at: new Date().toISOString(),
  });

}
return res.json({ success: true, liked, like_count: likeCount });
  } catch (error) {
    console.error("togglePostLike error:", error);
    return postInteractionErrorResponse(res, error, "Lỗi cập nhật lượt thích.");
  }
};
