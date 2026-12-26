const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { isManager } = require('../../config/permissions');
const { ensureCanAddAccount, parseOptionalPositiveInt } = require('./common.service');
const { assertCanManageAccount, getManagerClanId } = require('./managerClan.service');
const {
    ensureFamilyMemoriesSchemaForManager,
    mapManagerMemoryRow,
} = require('./memoryModeration.service');
const { withRelationTransaction } = require('../genealogy/relationCommand.service');
const { ACCOUNT_REJECTED, notifyApprovalResult } = require('./approvalNotice.service');
const { lockClanCapacity } = require('./clanCapacity.service');
const { success, failure } = require('./managerOperation.service');
const moderation = require('./moderation.repository');
const { reviewVersion, withReviewVersion } = require('./reviewVersion');

function emitPendingChange(realtime, clanId, type, action, id) {
    realtime.emitToClan(clanId, "pending_approval_changed", {
        type,
        action,
        id: Number(id),
        clanId,
        at: new Date().toISOString(),
    });
}

// Hai người cùng bấm duyệt/từ chối: chỉ người đổi được trạng thái 'pending' mới gửi thông báo, người sau nhận 409.
function alreadyHandled(subject) {
    return failure(409, `${subject} không còn chờ duyệt, có thể người khác vừa xử lý. Vui lòng tải lại danh sách.`);
}

// Duyệt một mục. seenVersion: dấu nội dung mà người duyệt đã xem (danh sách chờ duyệt trả kèm); bỏ trống thì không so.
// Trả null khi duyệt xong, hoặc phản hồi 409.
function approveReviewed(table, id, subject, seenVersion, approve) {
    return withRelationTransaction(null, async (conn) => {
        if (seenVersion) {
            const [[current]] = await moderation.lockReviewed(conn, table, id);
            if (current?.status === 'pending' && reviewVersion(table, current) !== seenVersion) {
                return {
                    status: 409,
                    body: {
                        success: false, code: 'CONTENT_CHANGED',
                        message: `${subject} vừa được người gửi sửa sau khi bạn mở. Vui lòng tải lại danh sách và xem bản mới trước khi duyệt.`,
                    },
                };
            }
        }
        const [result] = await approve(conn);
        return result.affectedRows ? null : alreadyHandled(subject);
    });
}

async function listPending(user, list, table) {
    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId === null) return failure(404, 'Không xác định được clan của manager');
    }
    const [results] = await list(clanId);
    return success(table ? results.map(withReviewVersion(table)) : results);
}

const getPendingUsers = user => listPending(user, moderation.listPendingUsers);
const getPendingPosts = user => listPending(user, moderation.listPendingPosts, 'posts');
const getPendingProfileUpdates = user => listPending(user, moderation.listPendingProfileUpdates, 'people');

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

    await notifyApprovalResult(realtime, accountId, {
        title: "Tài khoản đã được duyệt", message: "Tài khoản của bạn đã được trưởng họ duyệt.",
        relatedType: "user", relatedId: accountId,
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

    await notifyApprovalResult(realtime, accountId, {
        title: ACCOUNT_REJECTED.title, message: reason || ACCOUNT_REJECTED.defaultMessage,
        relatedType: "user", relatedId: accountId,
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

async function approvePost(user, postId, seenVersion, realtime) {
    const [postRows] = await moderation.findPostForApproval(postId);
    const post = postRows[0];
    if (!post) return failure(404, 'Không tìm thấy bài viết');
    const denied = await checkClan(user, post.clan_id, 'Chỉ được duyệt bài viết cùng dòng họ');
    if (denied) return denied;

    const refused = await approveReviewed('posts', postId, 'Bài viết', seenVersion, conn => moderation.approvePost(conn, postId));
    if (refused) return refused;

    emitPendingChange(realtime, post.clan_id, "post", "approved", postId);

    realtime.emitToClan(post.clan_id, "post_feed_updated", {
        action: "post_approved",
        post_id: Number(postId),
        clan_id: post.clan_id,
        actor_account_id: user?.id || user?.account_id || null,
        updated_at: new Date().toISOString(),
    });

    await notifyApprovalResult(realtime, post.author_account_id, {
        title: "Bài viết đã được duyệt", message: "Bài viết của bạn đã được trưởng họ duyệt.",
        relatedType: "post", relatedId: postId,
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

    await notifyApprovalResult(realtime, post.author_account_id, {
        title: "Bài viết bị từ chối", message: rejectReason,
        relatedType: "post", relatedId: postId,
    });

    return success({
        success: true,
        message: 'Đã từ chối bài viết!',
    });
}

async function approveProfileUpdate(user, personId, seenVersion, realtime) {
    const [personRows] = await moderation.findProfile(personId);
    const person = personRows[0];
    if (!person) return failure(404, 'Không tìm thấy hồ sơ');
    const denied = await checkClan(user, person.clan_id, 'Chỉ được duyệt hồ sơ cùng dòng họ');
    if (denied) return denied;

    const refused = await approveReviewed('people', personId, 'Yêu cầu cập nhật hồ sơ', seenVersion,
        conn => moderation.approveProfileUpdate(conn, personId));
    if (refused) return refused;

    emitPendingChange(realtime, person.clan_id, "profile", "approved", personId);

    await notifyApprovalResult(realtime, person.account_id, {
        title: "Cập nhật hồ sơ đã được duyệt", message: "Thông tin hồ sơ của bạn đã được trưởng họ duyệt.",
        relatedType: "profile", relatedId: personId,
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

    await notifyApprovalResult(realtime, person.account_id, {
        title: "Cập nhật hồ sơ bị từ chối", message: rejectReason,
        relatedType: "profile", relatedId: personId,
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
    return success({ success: true, memories: rows.map(withReviewVersion('family_memories')).map(mapManagerMemoryRow) });
}

async function approveMemory(user, params, seenVersion, realtime) {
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

    const refused = await approveReviewed('family_memories', memoryId, 'Kỷ niệm', seenVersion,
        conn => moderation.approveMemory(conn, memoryId, clanId, user.id));
    if (refused) return refused;

    emitPendingChange(realtime, memory.clan_id, "memory", "approved", memoryId);

    await notifyApprovalResult(realtime, memory.author_account_id, {
        title: "Kỷ niệm đã được duyệt", message: "Kỷ niệm của bạn đã được trưởng họ duyệt.",
        relatedType: "memory", relatedId: memoryId,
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

    await notifyApprovalResult(realtime, memory.author_account_id, {
        title: "Kỷ niệm bị từ chối", message: reason,
        relatedType: "memory", relatedId: memoryId,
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
