const { refreshAccountSession } = require('../../shared/utils/accountSession');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { emitTreeUpdated } = require('../../socket/treeRealtime');
const { realtime } = require('../manager/realtimeChannel');
const service = require('./adminContent.service');
const { AdminInputError } = require('./adminTransaction');

/** Quản lý Thành viên (People + Accounts) */
exports.getMembers = async (req, res) => {
  try {
    const rows = await service.getMembers();
    return res.json({ success: true, members: rows });
  } catch (e) {
    console.error("getMembers:", e);
    return res.status(500).json({ success: false, message: "Lỗi danh sách thành viên" });
  }
};

exports.updateMember = async (req, res) => {
  const personId = Number(req.params.id);
  const data = req.body;
  try {
    const clanIds = await service.updateMember(personId, data);
    clanIds.forEach((clanId) => emitTreeUpdated(req, clanId, { action: 'person_updated', person_id: personId }));
    return res.json({ success: true, message: "Đã cập nhật thông tin thành viên" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("updateMember:", e);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật thành viên" });
  }
};

exports.deleteMember = async (req, res) => {
  const personId = Number(req.params.id);
  try {
    if (!Number.isFinite(personId)) {
      return res.status(400).json({ success: false, message: "person_id không hợp lệ" });
    }
    const archived = await service.archivePersonOrAccountForAdmin({
      personId,
      archivedByAccountId: req.user.id,
      reason: "Admin chuyển thành viên vào kho lưu trữ từ màn hình quản lý phả hệ",
    });
    if (!archived.ok) return res.status(archived.status).json({ success: false, message: archived.message });
    refreshAccountSession(req, archived.account_id);
    if (archived.clan_id) emitTreeUpdated(req, archived.clan_id, { action: 'person_deleted', person_id: personId });
    return res.json({
      success: true,
      archived: true,
      message: "Đã chuyển thành viên vào Kho lưu trữ. Có thể phục hồi sau này.",
      person_id: archived.person_id,
      account_id: archived.account_id,
    });
  } catch (e) {
    console.error("deleteMember:", e);
    return res.status(500).json({ success: false, message: "Lỗi lưu trữ thành viên" });
  }
};

/** Quản lý Sự kiện */
exports.getEvents = async (req, res) => {
  try {
    const rows = await service.getEvents();
    return res.json({ success: true, events: rows });
  } catch (e) {
    console.error("getEvents:", e);
    return res.status(500).json({ success: false, message: "Lỗi tải sự kiện" });
  }
};

exports.createEvent = async (req, res) => {
  const { clan_id, title, event_date, description } = req.body;
  try {
    const result = await service.createEvent(clan_id, title, event_date, description);
    return res.status(201).json({ success: true, message: "Đã tạo sự kiện", event_id: result.insertId });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("createEvent:", e);
    return res.status(500).json({ success: false, message: "Lỗi tạo sự kiện" });
  }
};

exports.updateEvent = async (req, res) => {
  const eventId = Number(req.params.id);
  try {
    await service.updateEvent(eventId, req.body);
    return res.json({ success: true, message: "Đã cập nhật sự kiện" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    if (isDbInputError(e)) return sendDbInputError(res);
    console.error("updateEvent:", e);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật sự kiện" });
  }
};

exports.deleteEvent = async (req, res) => {
  const eventId = Number(req.params.id);
  try {
    await service.deleteEvent(eventId);
    return res.json({ success: true, message: "Đã xóa sự kiện" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("deleteEvent:", e);
    return res.status(500).json({ success: false, message: "Lỗi xóa sự kiện" });
  }
};

/** Quản lý Thư viện / Gallery */
exports.getGallery = async (req, res) => {
  try {
    const rows = await service.getGallery();
    return res.json({ success: true, gallery: rows });
  } catch (e) {
    console.error("getGallery:", e);
    return res.status(500).json({ success: false, message: "Lỗi tải thư viện" });
  }
};

exports.deleteGalleryItem = async (req, res) => {
  const postId = Number(req.params.id);
  try {
    await service.deleteGalleryItem(postId);
    return res.json({ success: true, message: "Đã xóa ảnh" });
  } catch (e) {
    if (e instanceof AdminInputError) return res.status(e.status).json(e.payload);
    console.error("deleteGalleryItem:", e);
    return res.status(500).json({ success: false, message: "Lỗi xóa ảnh" });
  }
};

/** Quản lý Bài viết theo Clan */
exports.getPostsByClan = async (req, res) => {
  try {
    const clanId = Number(req.params.clanId);
    if (!Number.isFinite(clanId)) {
      return res.status(400).json({ success: false, message: "clan_id không hợp lệ" });
    }
    const rows = await service.getPostsByClan(clanId);
    return res.json({ success: true, posts: rows });
  } catch (e) {
    console.error("getPostsByClan:", e);
    return res.status(500).json({ success: false, message: "Lỗi tải bài viết của dòng họ" });
  }
};

exports.updatePostStatus = async (req, res) => {
  try {
    const postId = Number(req.params.postId);
    const { status } = req.body;

    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({ success: false, message: "ID bài viết không hợp lệ" });
    }
    if (!["approved", "pending", "rejected"].includes(status)) {
      return res.status(400).json({ success: false, message: "Trạng thái không hợp lệ" });
    }

    if (!await service.updatePostStatus(postId, status, { actor: req.user, realtime: realtime(req) })) {
      return res.status(404).json({ success: false, message: "Không tìm thấy bài viết" });
    }
    return res.json({ success: true, message: "Đã cập nhật trạng thái bài viết" });
  } catch (e) {
    console.error("updatePostStatus:", e);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật trạng thái bài viết" });
  }
};

exports.deletePost = async (req, res) => {
  try {
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId) || postId <= 0) {
      return res.status(400).json({ success: false, message: "ID bài viết không hợp lệ" });
    }

    if (!await service.deletePost(postId)) {
      return res.status(404).json({ success: false, message: "Không tìm thấy bài viết" });
    }
    return res.json({ success: true, message: "Đã xóa bài viết thành công" });
  } catch (e) {
    console.error("deletePost:", e);
    return res.status(500).json({ success: false, message: "Lỗi xóa bài viết" });
  }
};
