// Kỷ niệm trợ lý được kể: chỉ bài cả họ đang đọc được (đã duyệt, công khai trong họ, đã tới giờ hẹn). Cùng điều kiện với bảng
// tin (member/memberMemory.controller.js) nhưng bỏ phần riêng của tác giả và người được chọn đọc: câu trả lời lưu lại và có thể
// gửi cho LLM. Giờ hẹn so theo giờ Việt Nam.
const { VIETNAM_NOW_SQL } = require('../../shared/utils/vietnamDateTime');
const { queryOptional } = require('./chatbotUtils');
const { HIDDEN_ANSWER } = require('./hiddenRelations');

const OPEN_SQL = `clan_id = ? AND status = 'approved' AND COALESCE(visibility, 'clan') = 'clan'
           AND (scheduled_publish_at IS NULL OR scheduled_publish_at <= ${VIETNAM_NOW_SQL})`;

function loadOpenMemories(clanId, limit = 5) {
    return queryOptional(
        `SELECT title, content, created_at
         FROM family_memories
         WHERE ${OPEN_SQL}
         ORDER BY created_at DESC LIMIT ${Number(limit)}`,
        [clanId]
    );
}

function toldMemories(metadata) {
    let value = metadata;
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch (_) { value = null; } }
    return Array.isArray(value?.resolvedData?.data) ? value.resolvedData.data : null;
}

const key = (item) => JSON.stringify([item?.title || '', item?.content || '']);
const isToldRow = (row) => row.intent === 'memories_stories' && (row.role || row.sender) !== 'user';

// Câu kể cũ trong lịch sử: có bài nay đã đóng, sửa hoặc xóa (hoặc không còn biết đã kể bài nào) thì che cả câu.
async function hideClosedMemories(clanId, rows) {
    const told = rows.filter(isToldRow);
    if (!clanId || !told.length) return rows;
    const titles = [...new Set(told.flatMap((row) => toldMemories(row.metadata) || []).map((item) => item?.title || ''))];
    const open = titles.length
        ? await queryOptional(`SELECT title, content FROM family_memories WHERE ${OPEN_SQL} AND title IN (${titles.map(() => '?').join(', ')})`, [clanId, ...titles])
        : [];
    const openKeys = new Set(open.map(key));
    return rows.map((row) => {
        if (!isToldRow(row) || toldMemories(row.metadata)?.every((item) => openKeys.has(key(item)))) return row;
        return { ...row, message: HIDDEN_ANSWER, ...(Object.hasOwn(row, 'metadata') ? { metadata: null } : {}) };
    });
}

module.exports = { loadOpenMemories, hideClosedMemories };
