const db = require("../../config/db");
const { normalizeMediaId, extractMediaIdFromUrl } = require("../../shared/utils/media");
const { can, isAdmin } = require("../../config/permissions");
const { getAccountContext, canModifyClanContent } = require("./memberAccount.helpers");
const { notifyManagersAboutPendingApproval } = require("./memberRealtime.helpers");

exports.submitMaterial = async (req, res) => {
  try {
    const accountId = req.user.id;
    const { description, content, image_url, image_media_id } = req.body;

    const context = await getAccountContext(accountId);
    if (!context || !context.clan_id) {
       return res.status(400).json({ success: false, message: "Tài khoản chưa đủ điều kiện đóng góp tư liệu" });
    }

    const postDescription = description !== undefined && description !== null ? String(description).trim() : "";
    const textContent = content !== undefined && content !== null ? String(content).trim() : "";
    const imgUrl = image_url !== undefined && image_url !== null ? String(image_url).trim() : null;
    const imgMediaId = normalizeMediaId(image_media_id) || extractMediaIdFromUrl(imgUrl);

    if (!postDescription && !textContent && !imgUrl && !imgMediaId) {
        return res.status(400).json({ success: false, message: "Vui lòng nhập mô tả, nội dung hoặc URL ảnh" });
    }

    const roleId = Number(req.user?.role_id || context.role_id);
    const postStatus = can({ role_id: roleId }, 'content.autoApprove') ? "approved" : "pending";

    const [created] = await db.query(
      "INSERT INTO posts (clan_id, author_id, description, content, image_url, image_media_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [context.clan_id, accountId, postDescription, textContent, imgUrl, imgMediaId, postStatus]
    );
    
    if (postStatus === "approved") {
      const io = req.app?.locals?.io;

      if (io) {
        io.to(`clan_${context.clan_id}`).emit("post_feed_updated", {
          action: "post_created",
          post_id: created.insertId,
          clan_id: context.clan_id,
          actor_account_id: accountId,
          updated_at: new Date().toISOString(),
        });

      }
    } else {
      await notifyManagersAboutPendingApproval(req, {
        clanId: context.clan_id,
        relatedType: "post",
        relatedId: created.insertId,
        title: "Có bài viết chờ duyệt",
        message: `${context.display_name || "Một thành viên"} vừa gửi bài viết mới cần duyệt.`,
      });
}

    return res.json({
      success: true,
      post_id: created.insertId,
      status: postStatus,
      message:
        postStatus === "approved"
          ? "Đã đăng bài viết thành công."
          : "Đã gửi tư liệu, vui lòng đợi quản lý phê duyệt.",
    });
  } catch(error) {
    console.error("submitMaterial error:", error);
    return res.status(500).json({ success: false, message: "Lỗi gửi tư liệu" });
  }
};

exports.getMySubmissions = async (req, res) => {
  try {
    const accountId = req.user.id;
    const context = await getAccountContext(accountId);
    
    // Bài đã gửi ở họ cũ không theo người chuyển họ; admin không gắn với họ nào nên thấy hết.
    const everyClan = isAdmin(req.user);
    const [posts] = await db.query(
      `SELECT description, content, image_url, image_media_id, status, rejection_reason, created_at FROM posts
       WHERE author_id = ?${everyClan ? "" : " AND clan_id = ?"} ORDER BY created_at DESC`,
      everyClan ? [accountId] : [accountId, context.clan_id ?? null]
    );

    const profileStatus = {
      moderation_status: context.moderation_status,
      moderation_reason: context.moderation_reason,
      pending_bio: context.pending_bio,
      pending_avatar_url: context.pending_avatar_url,
      pending_avatar_media_id: context.pending_avatar_media_id
    };

    return res.json({ success: true, posts, profile: profileStatus });
  } catch (error) {
    console.error("getMySubmissions error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy trạng thái đóng góp." });
  }
};

// ─── XÓA / SỬA BÀI ĐĂNG ─────────────────────────────────────────────────────

exports.deletePost = async (req, res) => {
  try {
    const postId = Number(req.params.id);
    if (!Number.isFinite(postId) || postId <= 0) {
      return res.status(400).json({ success: false, message: 'ID bài đăng không hợp lệ.' });
    }

    const [rows] = await db.query('SELECT id, author_id, clan_id FROM posts WHERE id = ? LIMIT 1', [postId]);
    const post = rows[0];
    if (!post) return res.status(404).json({ success: false, message: 'Không tìm thấy bài đăng.' });

    if (!await canModifyClanContent(req.user, post.author_id, post.clan_id)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa bài đăng này.' });
    }

    await db.query('DELETE FROM posts WHERE id = ?', [postId]);

    const io = req.app?.locals?.io;
    if (io) {
      io.to(`clan_${post.clan_id}`).emit('post_feed_updated', {
        action: 'post_deleted',
        post_id: postId,
        clan_id: post.clan_id,
      });
    }

    return res.json({ success: true, message: 'Đã xóa bài đăng.' });
  } catch (error) {
    console.error('deletePost error:', error);
    return res.status(500).json({ success: false, message: 'Không thể xóa bài đăng.' });
  }
};

// Người không được tự duyệt sửa nội dung thì bài về lại hàng chờ, nếu không sẽ lách được bước duyệt.
const needsReview = (user, post, { description, content }) =>
  !can(user, 'content.autoApprove') && (
    (description !== undefined && description !== String(post.description || '').trim())
    || (content !== undefined && content !== String(post.content || '').trim())
  );

const notifyPostEdited = async (req, post) => {
  const context = await getAccountContext(req.user.id);
  await notifyManagersAboutPendingApproval(req, {
    clanId: post.clan_id,
    relatedType: 'post',
    relatedId: post.id,
    title: 'Có bài viết chờ duyệt',
    message: `${context?.display_name || 'Một thành viên'} vừa sửa bài viết, cần duyệt lại.`,
  });
};

exports.updatePost = async (req, res) => {
  try {
    const postId = Number(req.params.id);
    if (!Number.isFinite(postId) || postId <= 0) {
      return res.status(400).json({ success: false, message: 'ID bài đăng không hợp lệ.' });
    }

    const [rows] = await db.query('SELECT id, author_id, clan_id, description, content, status FROM posts WHERE id = ? LIMIT 1', [postId]);
    const post = rows[0];
    if (!post) return res.status(404).json({ success: false, message: 'Không tìm thấy bài đăng.' });

    if (!await canModifyClanContent(req.user, post.author_id, post.clan_id)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa bài đăng này.' });
    }

    const description = req.body?.description !== undefined ? String(req.body.description || '').trim() : undefined;
    const content = req.body?.content !== undefined ? String(req.body.content || '').trim() : undefined;

    const sets = [];
    const values = [];
    if (description !== undefined) { sets.push('description = ?'); values.push(description); }
    if (content !== undefined) { sets.push('content = ?'); values.push(content); } // cột content NOT NULL, bài chỉ có ảnh lưu chuỗi rỗng

    if (sets.length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu cập nhật.' });
    }

    const backToPending = needsReview(req.user, post, { description, content });
    if (backToPending) sets.push("status = 'pending'", 'rejection_reason = NULL');

    values.push(postId);
    await db.query(`UPDATE posts SET ${sets.join(', ')} WHERE id = ?`, values);

    const io = req.app?.locals?.io;
    if (io) {
      io.to(`clan_${post.clan_id}`).emit('post_feed_updated', {
        action: 'post_updated',
        post_id: postId,
        clan_id: post.clan_id,
      });
    }

    if (backToPending && post.status !== 'pending') await notifyPostEdited(req, post);

    return res.json({
      success: true,
      status: backToPending ? 'pending' : post.status,
      message: backToPending ? 'Đã lưu thay đổi, vui lòng đợi quản lý duyệt lại.' : 'Đã cập nhật bài đăng.',
    });
  } catch (error) {
    console.error('updatePost error:', error);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật bài đăng.' });
  }
};
