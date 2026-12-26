const { parsePageParams, finishPage } = require("../../shared/utils/pagination");
const db = require("../../config/db");
const { normalizeMediaId } = require("../../shared/utils/media");
const { can } = require("../../config/permissions");
const { getAccountContext, canModifyClanContent } = require("./memberAccount.helpers");
const { notifyManagersAboutPendingApproval } = require("./memberRealtime.helpers");
const { listMemoryReaders } = require("./memberMemory.service");
const {
  ensureFamilyMemoriesSchema,
  inferMemoryMediaType,
  mapMemoryRow,
  normalizeMemoryVisibility,
  parseMemorySchedule,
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
    const approvedVisibility = isManagerOrAdmin
      ? '1 = 1'
      : `(
          COALESCE(fm.visibility, 'clan') = 'clan'
          OR fm.author_account_id = ?
          OR EXISTS (
            SELECT 1
            FROM family_memory_readers fmr
            WHERE fmr.memory_id = fm.id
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
          AND (fm.scheduled_publish_at IS NULL OR fm.scheduled_publish_at <= NOW() OR fm.author_account_id = ?)
          AND ${approvedVisibility}
        )
    `;
    values.push(req.user.id, ...visibilityValues);

    if (includeOwnPending || isManagerOrAdmin) {
      where += " OR fm.author_account_id = ?";
      values.push(req.user.id);
    }

    where += ")";

    const { limit: memoriesLimit, beforeId: memoriesBeforeId } = parsePageParams(req.query);
    if (memoriesBeforeId) {
      where += ' AND (fm.created_at, fm.id) < (SELECT c.created_at, c.id FROM family_memories c WHERE c.id = ?)';
      values.push(memoriesBeforeId);
    }
    const [fetchedMemories] = await db.query(
      `SELECT fm.*, COALESCE(NULLIF(TRIM(p.display_name), ''), 'Thành viên dòng họ') AS author_name,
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
    const scheduledPublishAt = parseMemorySchedule(req.body?.scheduled_publish_at);
    const readers = visibility === 'selected' ? normalizeMemoryReaders(req.body?.readers) : [];

    if (!title && !content && !mediaId && !mediaUrl) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập nội dung hoặc tải tệp kỉ niệm' });
    }
    if (visibility === 'selected' && readers.length === 0) {
      return res.status(400).json({ success: false, message: 'Vui lòng chọn ít nhất một người được đọc kỉ niệm' });
    }

    const roleId = Number(req.user?.role_id || context.role_id);
    const status = can({ role_id: roleId }, 'content.autoApprove') ? 'approved' : 'pending';
    const [created] = await db.query(
      `INSERT INTO family_memories
       (clan_id, author_account_id, author_person_id, title, content, media_id, media_url, media_type, mime_type, original_filename, visibility, scheduled_publish_at, status, approved_by_account_id, approved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${status === 'approved' ? 'CURRENT_TIMESTAMP' : 'NULL'})`,
      [
        context.clan_id,
        req.user.id,
        context.person_id || null,
        title || 'Kỉ niệm dòng họ',
        content || null,
        mediaId,
        mediaUrl || null,
        mediaType,
        mimeType,
        originalFilename,
        visibility,
        scheduledPublishAt,
        status,
        status === 'approved' ? req.user.id : null,
      ]
    );

    if (readers.length > 0) {
      await db.query(
        `
          INSERT IGNORE INTO family_memory_readers
            (memory_id, clan_id, reader_account_id, reader_person_id)
          VALUES ${readers.map(() => '(?, ?, ?, ?)').join(', ')}
        `,
        readers.flatMap((reader) => [
          created.insertId,
          context.clan_id,
          reader.account_id,
          reader.person_id,
        ])
      );
    }

    if (status === "pending") {
      await notifyManagersAboutPendingApproval(req, {
        clanId: context.clan_id,
        relatedType: "memory",
        relatedId: created.insertId,
        title: "Có kỷ niệm chờ duyệt",
        message: `${context.display_name || "Một thành viên"} vừa gửi kỷ niệm dòng họ cần duyệt.`,
  });
}

    return res.json({
      success: true,
      memory_id: created.insertId,
      status,
      message: status === 'approved' ? 'Đã đăng kỉ niệm dòng họ.' : 'Đã gửi kỉ niệm, vui lòng chờ trưởng họ duyệt.',
    });
  } catch (error) {
    console.error('createFamilyMemory error:', error);
    return res.status(500).json({ success: false, message: 'Không thể gửi kỉ niệm dòng họ' });
  }
};

// ─── XÓA / SỬA KỶ NIỆM ──────────────────────────────────────────────────────

exports.deleteFamilyMemory = async (req, res) => {
  try {
    await ensureFamilyMemoriesSchema();
    const memoryId = Number(req.params.id);
    if (!Number.isFinite(memoryId) || memoryId <= 0) {
      return res.status(400).json({ success: false, message: 'ID kỷ niệm không hợp lệ.' });
    }

    const [rows] = await db.query('SELECT id, author_account_id, clan_id FROM family_memories WHERE id = ? LIMIT 1', [memoryId]);
    const memory = rows[0];
    if (!memory) return res.status(404).json({ success: false, message: 'Không tìm thấy kỷ niệm.' });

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
const needsReview = (user, memory, { title, content }) =>
  !can(user, 'content.autoApprove') && (
    (title !== undefined && title !== String(memory.title || '').trim())
    || (content !== undefined && content !== String(memory.content || '').trim())
  );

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

    const [rows] = await db.query('SELECT id, author_account_id, clan_id, title, content, status FROM family_memories WHERE id = ? LIMIT 1', [memoryId]);
    const memory = rows[0];
    if (!memory) return res.status(404).json({ success: false, message: 'Không tìm thấy kỷ niệm.' });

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

    const backToPending = needsReview(req.user, memory, { title, content });
    if (backToPending) {
      sets.push("status = 'pending'", 'rejection_reason = NULL', 'approved_by_account_id = NULL', 'approved_at = NULL');
    }

    values.push(memoryId);
    await db.query(`UPDATE family_memories SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
    if (backToPending && memory.status !== 'pending') await notifyMemoryEdited(req, memory);
    return res.json({
      success: true,
      status: backToPending ? 'pending' : memory.status,
      message: backToPending ? 'Đã lưu thay đổi, vui lòng chờ trưởng họ duyệt lại.' : 'Đã cập nhật kỷ niệm.',
    });
  } catch (error) {
    console.error('updateFamilyMemory error:', error);
    return res.status(500).json({ success: false, message: 'Không thể cập nhật kỷ niệm.' });
  }
};
