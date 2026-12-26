const { tryDelivery } = require('./notification.service');
const { parseOptionalPositiveInt } = require('./common.service');
const { ensureManagerEventScheduleColumns, normalizeManagerEventDates } = require('./event.service');
const { ensureTaskTables } = require('./task.service');
const { getManagerClanId } = require('./managerClan.service');
const { success, failure } = require('./managerOperation.service');
const events = require('./event.repository');
const { parsePageParams, finishPage } = require('../../shared/utils/pagination');
const { isManager } = require('../../config/permissions');

async function getManagerEvents(user, query) {
    await ensureTaskTables();
    await ensureManagerEventScheduleColumns();
    let clanId;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) return failure(404, 'Không xác định được clan của manager');
    } else {
        clanId = parseOptionalPositiveInt(query.clan_id);
    }
    // Phân trang keyset chỉ bật khi client gửi limit/before_id; không gửi thì giữ nguyên hành vi cũ (trả tất cả).
    const paged = query.limit !== undefined || query.before_id !== undefined || query.beforeId !== undefined;
    const { limit, beforeId } = parsePageParams(query, { defaultLimit: 30, maxLimit: 100 });
    const [fetched] = await events.listEvents(clanId, { paged, beforeId, limit });
    if (!paged) return success({ success: true, events: fetched });
    const page = finishPage(fetched, limit);
    const payload = {
        success: true,
        events: page.items,
        has_more: page.has_more,
        next_before_id: page.next_before_id,
    };
    if (!beforeId) {
        // Trang đầu kèm số liệu toàn bộ dòng họ (không chỉ các trang đã tải).
        const [[counts]] = await events.countEvents(clanId);
        payload.counts = {
            total: Number(counts?.total || 0),
            ongoing: Number(counts?.ongoing || 0),
            ended: Number(counts?.ended || 0),
        };
    }
    return success(payload);
}

async function createManagerEvent(user, body, enqueueNotification) {
    await ensureTaskTables();
    await ensureManagerEventScheduleColumns();
    const title = String(body.title || '').trim();
    const description = body.description == null ? null : String(body.description).trim();
    const { startDate, endDate, eventDate } = normalizeManagerEventDates(body);
    if (!title) return failure(400, 'Tên sự kiện không được để trống');
    if (!startDate) return failure(400, 'Vui lòng nhập ngày bắt đầu sự kiện');
    if (endDate && endDate < startDate) return failure(400, 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu');

    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) return failure(404, 'Không xác định được clan của manager');
    } else {
        clanId = parseOptionalPositiveInt(body.clan_id);
        if (clanId == null) return failure(400, 'Vui lòng chọn dòng họ cho sự kiện');
    }

    const [result] = await events.insertEvent(clanId, { title, eventDate, startDate, endDate, description });
    const notificationResult = await tryDelivery('yêu cầu gửi thông báo sự kiện', () => enqueueNotification({
        clanId, eventId: result.insertId, title, description, startDate,
        endDate: endDate || startDate,
    })) || { queued: false };

    return success({
        success: true,
        message: notificationResult.queued ? 'Đã tạo sự kiện. Hệ thống đang gửi thông báo và email cho thành viên dòng họ trong nền.'
            : 'Đã tạo sự kiện nhưng chưa thể gửi thông báo.',
        event_id: result.insertId,
        notifications: notificationResult,
    });
}

async function updateManagerEvent(user, params, body, query) {
    await ensureTaskTables();
    await ensureManagerEventScheduleColumns();
    const eventId = parseOptionalPositiveInt(params.id);
    const title = String(body.title || '').trim();
    const description = body.description == null ? null : String(body.description).trim();
    const { startDate, endDate, eventDate } = normalizeManagerEventDates(body);
    if (!eventId) return failure(400, 'ID sự kiện không hợp lệ');
    if (!title) return failure(400, 'Tên sự kiện không được để trống');
    if (!startDate) return failure(400, 'Vui lòng nhập ngày bắt đầu sự kiện');
    if (endDate && endDate < startDate) return failure(400, 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu');

    let clanId;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId == null) return failure(404, 'Không xác định được clan của manager');
    } else {
        clanId = parseOptionalPositiveInt(body.clan_id || query.clan_id);
    }

    const [result] = await events.updateEvent(eventId, clanId, { title, eventDate, startDate, endDate, description });
    if (!result.affectedRows) return failure(404, 'Không tìm thấy sự kiện trong phạm vi quản lý');
    return success({ success: true, message: 'Đã cập nhật sự kiện' });
}

async function deleteManagerEvent(conn, user, params, query, body) {
    await ensureTaskTables();
    await ensureManagerEventScheduleColumns();
    const eventId = parseOptionalPositiveInt(params.id);
    if (!eventId) return failure(400, 'ID sự kiện không hợp lệ');

    await conn.beginTransaction();
    const clanFilter = isManager(user) ? await getManagerClanId(user.id, conn)
        : parseOptionalPositiveInt(query.clan_id || body?.clan_id);
    if (isManager(user) && clanFilter == null) {
        await conn.rollback();
        return failure(404, 'Không xác định được dòng họ của người quản lý');
    }
    const [rows] = await events.findEvent(conn, eventId, clanFilter);
    if (!rows.length) {
        await conn.rollback();
        return failure(404, 'Không tìm thấy sự kiện trong phạm vi quản lý');
    }
    await events.deleteEvent(conn, eventId);
    await conn.commit();
    return success({ success: true, message: 'Đã xóa sự kiện' });
}

module.exports = { getManagerEvents, createManagerEvent, updateManagerEvent, deleteManagerEvent };
