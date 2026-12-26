const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { normalizeMediaId } = require("../../shared/utils/media");
const { VIETNAM_NOW_SQL, vietnamIsoSql, parseVietnamDateTime } = require("../../shared/utils/vietnamDateTime");
const { can } = require("../../config/permissions");
const { getAccountContext, canModifyClanContent } = require("./memberAccount.helpers");
const { notifyManagersAboutPendingApproval } = require("./memberRealtime.helpers");
const { createMemory, updateMemory } = require("./memberMemory.repository");
const { listMemoryReaders } = require("./memberMemory.service");
const { getQuotaUsage, quotaResponse, PrivateQuotaError, quotaGuard, rejectCreateForQuota } = require("./privateMemoryQuota.service");
const {
  ensureFamilyMemoriesSchema,
  inferMemoryMediaType,
  mapMemoryRow,
  normalizeMemoryVisibility,
  normalizeMemoryReaders,
} = require("./memberMemory.helpers");

exports.getFamilyMemories = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    const context = await getAccountContext(req.user.id);
    if (!context?.clan_id) return res.status(400).json({ success: false, message: 'Tài khoản chưa liên kết dòng họ' });

    const roleId = Number(req.user?.role_id || context.role_id);
    const isManagerOrAdmin = can({ role_id: roleId }, 'content.autoApprove');
    const includeOwnPending = req.query?.includeOwnPending === '1';
    // Riêng tư chỉ chủ đọc được, kể cả với quản lý và admin (kỷ niệm của chính mình vào qua nhánh author_account_id bên dưới).
    const approvedVisibility = isManagerOrAdmin
      ? "COALESCE(fm.visibility, 'clan') <> 'private'"
      : `(
          COALESCE(fm.visibility, 'clan') = 'clan'
          OR fm.author_account_id = ?
          OR EXISTS (
            SELECT 1
            FROM family_memory_readers fmr
            WHERE fm.visibility = 'selected' AND fmr.memory_id = fm.id
              AND (
                fmr.reader_account_id = ?
                OR (fmr.reader_person_id IS NOT NULL AND fmr.reader_person_id = ?)
              )
          )
        )`;
    const values = [context.clan_id];
    const visibilityValues = isManagerOrAdmin ? [] : [req.user.id, req.user.id, context.person_id || 0];
    let where = `
      fm.clan_id = ?
      AND (
        (
          fm.status = 'approved'
          AND (fm.scheduled_publish_at IS NULL OR fm.scheduled_publish_at <= ${VIETNAM_NOW_SQL} OR fm.author_account_id = ?)
          AND ${approvedVisibility}
        )
    `;
    values.push(req.user.id, ...visibilityValues);

    // Kỷ niệm riêng tư của chính mình luôn hiện, kể cả dòng còn 'pending' từ thời riêng tư phải qua duyệt.
    where += includeOwnPending || isManagerOrAdmin ? " OR fm.author_account_id = ?" : " OR (fm.author_account_id = ? AND fm.visibility = 'private')";
    values.push(req.user.id);

    where += ")";

    const { limit: memoriesLimit, beforeId: memoriesBeforeId } = parsePageParams(req.query);
    if (memoriesBeforeId) {
      where += ' AND (fm.created_at, fm.id) < (SELECT c.created_at, c.id FROM family_memories c WHERE c.id = ?)';
      values.push(memoriesBeforeId);
    }
    const [fetchedMemories] = await db.query(
      `SELECT fm.*, ${vietnamIsoSql('fm.scheduled_publish_at')} AS scheduled_publish_vn,
              COALESCE(NULLIF(TRIM(p.display_name), ''), 'Thành viên dòng họ') AS author_name,
              (
                SELECT COUNT(*)
                FROM family_memory_readers fmr_count
                WHERE fmr_count.memory_id = fm.id
              ) AS reader_count
       FROM family_memories fm
       LEFT JOIN accounts a ON a.id = fm.author_account_id
       LEFT JOIN people p ON p.id = fm.author_person_id
       WHERE ${where}
       ORDER BY fm.created_at DESC, fm.id DESC
       LIMIT ?`,
      [...values, memoriesLimit + 1]
    );

    const memoriesPage = finishPage(fetchedMemories, memoriesLimit);
    return res.json({
      success: true,
      memories: await Promise.all(memoriesPage.items.map(async row => ({
        ...mapMemoryRow(row), can_modify: await canModifyClanContent(req.user, row.author_account_id, row.clan_id, context),
      }))),
      has_more: memoriesPage.has_more,
      next_before_id: memoriesPage.next_before_id,
    });
  } catch (error) {
    console.error('getFamilyMemories error:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải kỉ niệm dòng họ' });
  }
};

exports.getMemoryReaderOptions = async (req, res) => {
  try {
    const readers = await listMemoryReaders(req.user);
    if (!readers) return res.status(400).json({ success: false, message: 'Tài khoản chưa liên kết dòng họ' });
    return res.json({ success: true, readers });
  } catch (error) {
    console.error('getMemoryReaderOptions error:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải danh sách người được đọc' });
  }
};

exports.createFamilyMemory = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    const context = await getAccountContext(req.user.id);
    if (!context?.clan_id) return res.status(400).json({ success: false, message: 'Tài khoản chưa liên kết dòng họ' });

    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    const mediaId = normalizeMediaId(req.body?.media_id);
    const mimeType = req.body?.mime_type ? String(req.body.mime_type).trim() : null;
    const originalFilename = req.body?.original_filename ? String(req.body.original_filename).trim() : null;
    const mediaUrl = req.body?.media_url ? String(req.body.media_url).trim() : null;
    const mediaType = inferMemoryMediaType(mimeType || req.body?.media_type);
    const visibility = normalizeMemoryVisibility(req.body?.visibility);
    const scheduledPublishAt = parseVietnamDateTime(req.body?.scheduled_publish_at);
    const readers = visibility === 'selected' ? normalizeMemoryReaders(req.body?.readers) : [];

    if (!title && !content && !mediaId && !mediaUrl) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung hoặc tải tệp kỉ niệm' });
    }
    if (scheduledPublishAt === undefined) {
      return res.status(400).json({ success: false, message: 'Thời điểm công khai không hợp lệ' });
    }
    if (visibility === 'selected' && readers.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn ít nhất một người được đọc kỉ niệm' });
    }

    const isPrivate = visibility === 'private';
    // Riêng tư không ai khác đọc nên không qua duyệt; mở ra cho người khác sau này thì updateFamilyMemory đưa về hàng chờ.
    const roleId = Number(req.user?.role_id || context.role_id);
    const status = isPrivate || can({ role_id: roleId }, 'content.autoApprove') ? 'approved' : 'pending';
    const memoryId = await createMemory({
      clan_id: context.clan_id, author_account_id: req.user.id, author_person_id: context.person_id || null,
      title: title || 'Kỉ niệm dòng họ', content: content || null,
      media_id: mediaId, media_url: mediaUrl || null, media_type: mediaType, mime_type: mimeType,
      original_filename: originalFilename, visibility, scheduled_publish_at: scheduledPublishAt,
      status, approved_by_account_id: status === 'approved' ? req.user.id : null,
    }, readers, isPrivate ? quotaGuard(req.user.id, { mediaId, mediaUrl }) : null).catch((error) => error);
    if (memoryId instanceof PrivateQuotaError) return rejectCreateForQuota(res, memoryId, req.user.id, { mediaId, mediaUrl });
    if (memoryId instanceof Error) throw memoryId;

    if (status === "pending") {
      await notifyManagersAboutPendingApproval(req, {
        clanId: context.clan_id,
        relatedType: "memory",
        relatedId: memoryId,
        title: "Có kỷ niệm chờ duyệt",
        message: `${context.display_name || "Một thành viên"} vừa gửi kỷ niệm dòng họ cần duyệt.`,
  });
}

    return res.json({
      success: true,
      memory_id: memoryId,
      status,
      message: isPrivate ? 'Đã lưu kỉ niệm riêng tư.'
        : status === 'approved' ? 'Đã đăng kỉ niệm dòng họ.' : 'Đã gửi kỉ niệm, vui lòng chờ trưởng họ duyệt.',
    });
  } catch (error) {
    console.error('createFamilyMemory error:', error);
    return res.status(500).json({ success: false, message: 'Không thể gửi kỉ niệm dòng họ' });
  }
};

exports.getPrivateMemoryQuota = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    return res.json({ success: true, quota: await getQuotaUsage(req.user.id) });
  } catch (error) {
    console.error('getPrivateMemoryQuota error:', error);
    return res.status(500).json({ success: false, message: 'Không thể tải mức dùng kỷ niệm riêng tư' });
  }
};

// ─── XÓA / SỬA KỶ NIỆM ──────────────────────────────────────────────────────

// Kỷ niệm riêng tư của người khác coi như không tồn tại, kể cả với quản lý và admin: sửa được thì đổi được sang "cả họ" rồi đọc.
const hiddenFrom = (user, memory) =>
  memory.visibility === 'private' && Number(memory.author_account_id) !== Number(user.id);

exports.deleteFamilyMemory = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    const memoryId = Number(req.params.id);
    if (!Number.isFinite(memoryId) || memoryId <= 0) {
      return res.status(400).json({ success: false, message: 'ID kỷ niệm không hợp lệ.' });
    }

    const [rows] = await db.query('SELECT id, author_account_id, clan_id, visibility FROM family_memories WHERE id = ? LIMIT 1', [memoryId]);
    const memory = rows[0];
    if (!memory || hiddenFrom(req.user, memory)) return res.status(404).json({ success: false, message: 'Không tìm thấy kỷ niệm.' });

    if (!await canModifyClanContent(req.user, memory.author_account_id, memory.clan_id)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền xóa kỷ niệm này.' });
    }

    await db.query('DELETE FROM family_memories WHERE id = ?', [memoryId]);
    return res.json({ success: true, message: 'Đã xóa kỷ niệm.' });
  } catch (error) {
    console.error('deleteFamilyMemory error:', error);
    return res.status(500).json({ success: false, message: 'Không thể xóa kỷ niệm.' });
  }
};

// Người không được tự duyệt sửa nội dung thì kỷ niệm về lại hàng chờ, nếu không sẽ lách được bước duyệt.
// Riêng tư thì không duyệt; đang riêng tư mà mở ra cho người khác thì phải duyệt vì nội dung chưa ai xem.
const needsReview = (user, memory, { title, content, visibility }) => {
  if ((visibility ?? memory.visibility) === 'private' || can(user, 'content.autoApprove')) return false;
  return (visibility !== undefined && memory.visibility === 'private')
    || (title !== undefined && title !== String(memory.title || '').trim())
    || (content !== undefined && content !== String(memory.content || '').trim());
};

const notifyMemoryEdited = async (req, memory) => {
  const context = await getAccountContext(req.user.id);
  await notifyManagersAboutPendingApproval(req, {
    clanId: memory.clan_id,
    relatedType: 'memory',
    relatedId: memory.id,
    title: 'Có kỷ niệm chờ duyệt',
    message: `${context?.display_name || 'Một thành viên'} vừa sửa kỷ niệm dòng họ, cần duyệt lại.`,
  });
};

exports.updateFamilyMemory = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    const memoryId = Number(req.params.id);
    if (!Number.isFinite(memoryId) || memoryId <= 0) {
      return res.status(400).json({ success: false, message: 'ID kỷ niệm không hợp lệ.' });
    }

    const [rows] = await db.query('SELECT id, author_account_id, clan_id, title, content, status, visibility, media_id, media_url FROM family_memories WHERE id = ? LIMIT 1', [memoryId]);
    const memory = rows[0];
    if (!memory || hiddenFrom(req.user, memory)) return res.status(404).json({ success: false, message: 'Không tìm thấy kỷ niệm.' });

    if (!await canModifyClanContent(req.user, memory.author_account_id, memory.clan_id)) {
      return res.status(403).json({ success: false, message: 'Bạn không có quyền sửa kỷ niệm này.' });
    }

    const title = req.body?.title !== undefined ? String(req.body.title || '').trim() : undefined;
    const content = req.body?.content !== undefined ? String(req.body.content || '').trim() : undefined;
    const visibility = req.body?.visibility !== undefined ? normalizeMemoryVisibility(req.body.visibility) : undefined;

    const sets = [];
    const values = [];
    if (title !== undefined) { sets.push('title = ?'); values.push(title || 'Kỷ niệm dòng họ'); }
    if (content !== undefined) { sets.push('content = ?'); values.push(content || null); }
    if (visibility !== undefined) { sets.push('visibility = ?'); values.push(visibility); }

    if (sets.length === 0) {
      return res.status(400).json({ success: false, message: 'Không có dữ liệu cập nhật.' });
    }

    const becomesPrivate = visibility === 'private' && memory.visibility !== 'private';
    const beforeWrite = becomesPrivate
      ? quotaGuard(memory.author_account_id, { mediaId: memory.media_id, mediaUrl: memory.media_url }) : null;

    const backToPending = needsReview(req.user, memory, { title, content, visibility });
    const leavesQueue = becomesPrivate && memory.status !== 'approved';
    if (backToPending) {
      sets.push("status = 'pending'", 'rejection_reason = NULL', 'approved_by_account_id = NULL', 'approved_at = NULL');
    } else if (leavesQueue) {
      sets.push("status = 'approved'", 'rejection_reason = NULL', 'approved_at = CURRENT_TIMESTAMP');
    }

    const failed = await updateMemory(memoryId, sets, values, { clearReaders: visibility !== undefined && visibility !== 'selected', beforeWrite })
      .catch((error) => error);
    if (failed instanceof PrivateQuotaError) return quotaResponse(res, failed.quota);
    if (failed) throw failed;
    if (backToPending && memory.status !== 'pending') await notifyMemoryEdited(req, memory);
    return res.json({
      success: true,
      status: backToPending ? 'pending' : leavesQueue ? 'approved' : memory.status,
      message: backToPending ? 'Đã lưu thay đổi, vui lòng chờ trưởng họ duyệt lại.' : 'Đã cập nhật kỷ niệm.',
    });
  } catch (error) {
    console.error('updateFamilyMemory error:', error);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật kỷ niệm.' });
  }
};
