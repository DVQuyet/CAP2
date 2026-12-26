const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { isManager } = require('../../config/permissions');
const { ensureCanAddAccount, parseOptionalPositiveInt } = require('./common.service');
const { assertCanManageAccount, getManagerClanId } = require('./managerClan.service');
const {
    ensureFamilyMemoriesSchemaForManager,
    mapManagerMemoryRow,
} = require('./memoryModeration.service');
const { withRelationTransaction } = require('../genealogy/relationCommand.service');
const { lockClanCapacity } = require('./clanCapacity.service');
const { success, failure } = require('./managerOperation.service');
const moderation = require('./moderation.repository');

function emitPendingChange(realtime, clanId, type, action, id) {
    realtime.emitToClan(clanId, "pending_approval_changed", {
        type,
        action,
        id: Number(id),
        clanId,
        at: new Date().toISOString(),
    });
}

async function createAndEmitNotification(realtime, accountId, payload) {
    if (!accountId) return;

    const notification = {
        type: payload.type || "approval_result",
        title: payload.title || "Thông báo mới",
        message: payload.message || "Bạn có cập nhật mới trong hệ thống.",
        link_url: payload.link_url || payload.linkUrl || "/member/submissions",
    };
    // Kết quả duyệt đã ghi: lỗi thông báo mà trả 500 thì người duyệt bấm lại sẽ nhận 409.
    const [result] = await moderation.insertNotification(accountId, notification).catch((error) => {
        console.error('Lỗi ghi thông báo kết quả duyệt:', error);
        return [];
    });
    if (!result) return;
    realtime.emitToAccount(accountId, "new_notification", {
        id: result.insertId,
        ...notification,
        is_read: 0,
        created_at: new Date().toISOString(),
        relatedType: payload.relatedType || payload.related_type || null,
        relatedId: payload.relatedId || payload.related_id || null,
    });
}

// Hai người cùng bấm duyệt/từ chối: chỉ người đổi được trạng thái 'pending' mới gửi thông báo, người sau nhận 409.
function alreadyHandled(subject) {
    return failure(409, `${subject} không còn chờ duyệt, có thể người khác vừa xử lý. Vui lòng tải lại danh sách.`);
}

async function listPending(user, list) {
    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId === null) return failure(404, 'Không xác định được clan của manager');
    }
    const [results] = await list(clanId);
    return success(results);
}

const getPendingUsers = user => listPending(user, moderation.listPendingUsers);
const getPendingPosts = user => listPending(user, moderation.listPendingPosts);
const getPendingProfileUpdates = user => listPending(user, moderation.listPendingProfileUpdates);

// Trả { clanId } khi vừa kích hoạt, hoặc { response } khi không đổi gì.
async function activatePendingAccount(conn, user, accountId) {
    const gate = await assertCanManageAccount({ user }, accountId, conn);
    if (!gate.ok) return { response: failure(gate.status, gate.message) };
    const target = gate.context;
    if (!target.clan_id) return { response: failure(400, 'Tài khoản chưa liên kết với dòng họ') };
    if (String(target.status) === 'active') {
        return { response: success({ success: true, message: 'Tài khoản đã được kích hoạt trước đó' }) };
    }
    const { ok, status, code, message, billing } = await lockClanCapacity(conn, target.clan_id, [ensureCanAddAccount]);
    if (!ok) return { response: { status, body: { success: false, code, message, billing } } };

    const [result] = await moderation.approveUser(conn, accountId, target.role_id);
    return result.affectedRows ? { clanId: target.clan_id } : { response: alreadyHandled('Tài khoản') };
}

async function approveUser(user, accountId, realtime) {
    const { clanId, response } = await withRelationTransaction(null, conn => activatePendingAccount(conn, user, accountId));
    if (response) return response;
    invalidateAccountCache(accountId);

    emitPendingChange(realtime, clanId, "user", "approved", accountId);

    realtime.emitToAccount(accountId, "new_notification", {
        type: "approval_result",
        title: "Tài khoản đã được duyệt",
        message: "Tài khoản của bạn đã được trưởng họ duyệt.",
        relatedType: "user",
        relatedId: Number(accountId),
        createdAt: new Date().toISOString(),
    });

    return success({
        success: true,
        message: 'Phê duyệt thành công!',
    });
}

async function rejectUser(user, accountId, reason, realtime) {
    const gate = await assertCanManageAccount({ user }, accountId);
    if (!gate.ok) return failure(gate.status, gate.message);
    const target = gate.context;
    const [result] = await moderation.rejectUser(accountId, target.role_id);
    if (!result.affectedRows) return alreadyHandled('Tài khoản');
    invalidateAccountCache(accountId);
    realtime.disconnectAccount(accountId);

    emitPendingChange(realtime, target.clan_id, "user", "rejected", accountId);

    realtime.emitToAccount(accountId, "new_notification", {
        type: "approval_result",
        title: "Tài khoản bị từ chối",
        message: reason || "Tài khoản của bạn đã bị trưởng họ từ chối.",
        relatedType: "user",
        relatedId: Number(accountId),
        createdAt: new Date().toISOString(),
    });

    return success({
        success: true,
        message: 'Đã từ chối tài khoản (chuyển trạng thái rejected)',
    });
}

async function checkClan(user, clanId, message) {
    if (!isManager(user)) return;
    const managerClanId = await getManagerClanId(user.id);
    if (managerClanId == null) return failure(404, 'Không xác định được clan của manager');
    if (Number(clanId) !== Number(managerClanId)) return failure(403, message);
}

async function approvePost(user, postId, realtime) {
    const [postRows] = await moderation.findPostForApproval(postId);
    const post = postRows[0];
    if (!post) return failure(404, 'Không tìm thấy bài viết');
    const denied = await checkClan(user, post.clan_id, 'Chỉ được duyệt bài viết cùng dòng họ');
    if (denied) return denied;

    const [result] = await moderation.approvePost(postId);
    if (!result.affectedRows) return alreadyHandled('Bài viết');

    emitPendingChange(realtime, post.clan_id, "post", "approved", postId);

    realtime.emitToClan(post.clan_id, "post_feed_updated", {
        action: "post_approved",
        post_id: Number(postId),
        clan_id: post.clan_id,
        actor_account_id: user?.id || user?.account_id || null,
        updated_at: new Date().toISOString(),
    });

    realtime.emitToAccount(post.author_account_id, "new_notification", {
        type: "approval_result",
        title: "Bài viết đã được duyệt",
        message: "Bài viết của bạn đã được trưởng họ duyệt.",
        relatedType: "post",
        relatedId: Number(postId),
        createdAt: new Date().toISOString(),
    });

    return success({ success: true, message: 'Đã phê duyệt bài viết!' });
}

async function rejectPost(user, postId, reason, realtime) {
    const [postRows] = await moderation.findPostForRejection(postId);
    const post = postRows[0];
    if (!post) return failure(404, 'Không tìm thấy bài viết');
    const denied = await checkClan(user, post.clan_id, 'Chỉ được từ chối bài viết cùng dòng họ');
    if (denied) return denied;

    const rejectReason = reason || 'Không có lý do';
    const [result] = await moderation.rejectPost(postId, rejectReason);
    if (!result.affectedRows) return alreadyHandled('Bài viết');

    emitPendingChange(realtime, post.clan_id, "post", "rejected", postId);

    realtime.emitToAccount(post.author_account_id, "new_notification", {
        type: "approval_result",
        title: "Bài viết bị từ chối",
        message: rejectReason,
        relatedType: "post",
        relatedId: Number(postId),
        createdAt: new Date().toISOString(),
    });

    return success({
        success: true,
        message: 'Đã từ chối bài viết!',
    });
}

async function approveProfileUpdate(user, personId, realtime) {
    const [personRows] = await moderation.findProfile(personId);
    const person = personRows[0];
    if (!person) return failure(404, 'Không tìm thấy hồ sơ');
    const denied = await checkClan(user, person.clan_id, 'Chỉ được duyệt hồ sơ cùng dòng họ');
    if (denied) return denied;

    const [result] = await moderation.approveProfileUpdate(personId);
    if (!result.affectedRows) return alreadyHandled('Yêu cầu cập nhật hồ sơ');

    emitPendingChange(realtime, person.clan_id, "profile", "approved", personId);

    await createAndEmitNotification(realtime, person.account_id, {
        type: "approval_result",
        title: "Cập nhật hồ sơ đã được duyệt",
        message: "Thông tin hồ sơ của bạn đã được trưởng họ duyệt.",
        link_url: "/member/dashboard",
        relatedType: "profile",
        relatedId: Number(personId),
    });

    return success({
        success: true,
        message: 'Đã phê duyệt cập nhật hồ sơ!',
    });
}

async function rejectProfileUpdate(user, personId, reason, realtime) {
    const [personRows] = await moderation.findProfile(personId);
    const person = personRows[0];
    if (!person) return failure(404, 'Không tìm thấy hồ sơ');
    const denied = await checkClan(user, person.clan_id, 'Chỉ được từ chối hồ sơ cùng dòng họ');
    if (denied) return denied;

    const rejectReason = reason || 'Không có lý do';
    const [result] = await moderation.rejectProfileUpdate(personId, rejectReason);
    if (!result.affectedRows) return alreadyHandled('Yêu cầu cập nhật hồ sơ');

    emitPendingChange(realtime, person.clan_id, "profile", "rejected", personId);

    await createAndEmitNotification(realtime, person.account_id, {
        type: "approval_result",
        title: "Cập nhật hồ sơ bị từ chối",
        message: rejectReason,
        link_url: "/member/dashboard",
        relatedType: "profile",
        relatedId: Number(personId),
    });

    return success({
        success: true,
        message: 'Đã từ chối cập nhật hồ sơ!',
    });
}

async function getPendingMemories(user, query, body) {
    await ensureFamilyMemoriesSchemaForManager();
    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (!clanId) return failure(404, 'Không xác định được dòng họ của manager');
    } else {
        clanId = parseOptionalPositiveInt(query.clan_id || body?.clan_id);
    }

    const [rows] = await moderation.listPendingMemories(clanId);
    return success({ success: true, memories: rows.map(mapManagerMemoryRow) });
}

async function approveMemory(user, params, realtime) {
    await ensureFamilyMemoriesSchemaForManager();
    const memoryId = Number(params.id);
    if (!Number.isInteger(memoryId) || memoryId <= 0) return failure(400, 'ID kỉ niệm không hợp lệ');

    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (!clanId) return failure(404, 'Không xác định được dòng họ của manager');
    }

    const [memoryRows] = await moderation.findMemory(memoryId, clanId);
    const memory = memoryRows[0];
    if (!memory) return failure(404, 'Không tìm thấy kỉ niệm chờ duyệt');

    const [result] = await moderation.approveMemory(memoryId, clanId, user.id);
    if (!result.affectedRows) return alreadyHandled('Kỷ niệm');

    emitPendingChange(realtime, memory.clan_id, "memory", "approved", memoryId);

    realtime.emitToAccount(memory.author_account_id, "new_notification", {
        type: "approval_result",
        title: "Kỷ niệm đã được duyệt",
        message: "Kỷ niệm của bạn đã được trưởng họ duyệt.",
        relatedType: "memory",
        relatedId: Number(memoryId),
        createdAt: new Date().toISOString(),
    });

    return success({
        success: true,
        message: 'Đã duyệt kỉ niệm dòng họ',
    });
}

async function rejectMemory(user, params, body, realtime) {
    await ensureFamilyMemoriesSchemaForManager();
    const memoryId = Number(params.id);
    if (!Number.isInteger(memoryId) || memoryId <= 0) return failure(400, 'ID kỉ niệm không hợp lệ');
    const reason = String(body?.reason || '').trim() || 'Nội dung chưa phù hợp';

    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (!clanId) return failure(404, 'Không xác định được dòng họ của manager');
    }

    const [memoryRows] = await moderation.findMemory(memoryId, clanId);
    const memory = memoryRows[0];
    if (!memory) return failure(404, 'Không tìm thấy kỉ niệm chờ duyệt');

    const [result] = await moderation.rejectMemory(memoryId, clanId, reason);
    if (!result.affectedRows) return alreadyHandled('Kỷ niệm');

    emitPendingChange(realtime, memory.clan_id, "memory", "rejected", memoryId);

    realtime.emitToAccount(memory.author_account_id, "new_notification", {
        type: "approval_result",
        title: "Kỷ niệm bị từ chối",
        message: reason,
        relatedType: "memory",
        relatedId: Number(memoryId),
        createdAt: new Date().toISOString(),
    });

    return success({
        success: true,
        message: 'Đã từ chối kỉ niệm dòng họ',
    });
}

module.exports = {
    getPendingUsers,
    approveUser,
    rejectUser,
    getPendingPosts,
    approvePost,
    rejectPost,
    getPendingProfileUpdates,
    approveProfileUpdate,
    rejectProfileUpdate,
    getPendingMemories,
    approveMemory,
    rejectMemory,
};
