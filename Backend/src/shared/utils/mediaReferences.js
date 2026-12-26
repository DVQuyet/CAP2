// Ai đang dùng một file: suy từ các bảng nghiệp vụ tham chiếu tới nó (theo id media hoặc theo URL đã lưu).
// Dùng cho file không ghi đủ chủ/dòng họ: file cũ trong /uploads, media do admin tải lên hộ, media tải lên trước khi vào họ.
const db = require('../../config/db');
const { extractMediaIdFromUrl } = require('./media');
const { uploadRelativePath } = require('./uploadPaths');
const { VIETNAM_NOW_SQL } = require('./vietnamDateTime');

// File mà một URL trỏ tới: { mediaId } hoặc { upload } (đường dẫn con trong /uploads); URL ngoài trả null.
function resourceOf(url) {
    const mediaId = extractMediaIdFromUrl(url);
    if (mediaId) return { mediaId };
    const upload = uploadRelativePath(url);
    return upload ? { upload } : null;
}

const same = (a, b) => Boolean(a && b) && (a.mediaId ? a.mediaId === b.mediaId : a.upload === b.upload);

// Danh sách người đọc chỉ có tác dụng khi visibility = 'selected': đổi sang riêng tư mà danh sách cũ còn trong bảng thì
// người từng được chọn không mở được tệp nữa. Quản lý không qua luật này (xem sourceQuery).
// Giờ hẹn lưu theo giờ Việt Nam nên so với VIETNAM_NOW_SQL như bảng tin, không so với NOW() (DB chạy UTC, tệp sẽ mở trễ 7 giờ).
const MEMORY_RULE = `(r.author_account_id = ? OR (r.status = 'approved'
    AND (r.scheduled_publish_at IS NULL OR r.scheduled_publish_at <= ${VIETNAM_NOW_SQL})
    AND (COALESCE(r.visibility, 'clan') = 'clan' OR (r.visibility = 'selected' AND EXISTS (
        SELECT 1 FROM family_memory_readers m WHERE m.memory_id = r.id
        AND (m.reader_account_id = ? OR m.reader_person_id = ?))))))`;

// rule: điều kiện thêm cho thành viên thường; quản lý thấy mọi dòng trong họ mình.
const SOURCES = [
    { table: 'people', ids: ['avatar_media_id', 'pending_avatar_media_id'], urls: ['avatar_url', 'pending_avatar_url'] },
    // author_id là id tài khoản. Bài chờ duyệt, bị từ chối: chỉ tác giả (và quản lý).
    { table: 'posts', ids: ['image_media_id'], urls: ['image_url'], rule: "(r.status = 'approved' OR r.author_id = ?)",
        params: (who) => [who.accountId] },
    { table: 'family_memories', ids: ['media_id'], urls: ['media_url'], rule: MEMORY_RULE,
        params: (who) => [who.accountId, who.accountId, who.personId] },
    { table: 'fund_campaigns', ids: ['qr_code_media_id'], urls: [] },
    { table: 'event_contributions', ids: ['evidence_media_id'], urls: [], rule: 'r.person_id = ?', params: (who) => [who.personId] },
    { table: 'event_costs', ids: ['evidence_media_id'], urls: [], rule: '1 = 0', params: () => [] },
];

function sourceQuery(source, resource, who) {
    const params = [who.clanIds];
    const matches = [];
    if (resource.mediaId) {
        source.ids.forEach((column) => { matches.push(`r.${column} = ?`); params.push(resource.mediaId); });
    }
    // INSTR chỉ lọc thô (theo dạng thường và dạng đã mã hóa %xx); so chính xác bằng resourceOf ở dưới.
    const name = resource.upload?.split('/').pop();
    const needles = resource.mediaId ? [`/api/media/${resource.mediaId}`] : [...new Set([name, encodeURIComponent(name)])];
    source.urls.forEach((column) => needles.forEach((needle) => {
        matches.push(`INSTR(r.${column}, ?) > 0`);
        params.push(needle);
    }));
    if (!matches.length) return null;
    const rule = source.rule && !who.manager ? ` AND ${source.rule}` : '';
    if (rule) params.push(...source.params(who));
    const columns = [...(resource.mediaId ? source.ids : []), ...source.urls].map((column) => `r.${column}`).join(', ');
    return { sql: `SELECT ${columns} FROM ${source.table} r WHERE r.clan_id IN (?) AND (${matches.join(' OR ')})${rule}`, params };
}

// Người này có thấy một dòng dữ liệu nào (trong các họ của mình) đang dùng file không.
async function isReferencedFor(resource, who) {
    if (!who.clanIds.length) return false;
    for (const source of SOURCES) {
        const query = sourceQuery(source, resource, who);
        if (!query) continue;
        try {
            const [rows] = await db.query(query.sql, query.params);
            if (rows.some((row) => source.ids.some((column) => resource.mediaId && Number(row[column]) === resource.mediaId)
                || source.urls.some((column) => same(resourceOf(row[column]), resource)))) return true;
        } catch (error) {
            // Bảng/cột chưa có ở bản cài cũ: coi như không có tham chiếu.
            if (error.code !== 'ER_NO_SUCH_TABLE' && error.code !== 'ER_BAD_FIELD_ERROR') throw error;
        }
    }
    return false;
}

// Tệp đang nằm trong kỷ niệm riêng tư của người khác: không ai ngoài chủ kỷ niệm được mở, kể cả quản lý và admin.
// Không lọc theo họ (admin không thuộc họ nào). ownerAccountId: người tải tệp lên, bỏ trống với tệp trong /uploads.
// Chỉ khóa khi tệp là của chính chủ kỷ niệm (hoặc không rõ chủ), để không ai khóa tệp của người khác bằng cách gắn vào kỷ niệm riêng.
async function isLockedByPrivateMemory(resource, accountId, ownerAccountId = null) {
    const name = resource.upload?.split('/').pop();
    const needles = resource.mediaId ? [`/api/media/${resource.mediaId}`] : [...new Set([name, encodeURIComponent(name)])];
    const matches = needles.map(() => 'INSTR(r.media_url, ?) > 0');
    const params = [accountId, ...needles];
    if (resource.mediaId) { matches.push('r.media_id = ?'); params.push(resource.mediaId); }
    try {
        const [rows] = await db.query(
            `SELECT r.media_id, r.media_url, r.author_account_id FROM family_memories r
             WHERE r.visibility = 'private' AND COALESCE(r.author_account_id, 0) <> ? AND (${matches.join(' OR ')})`, params
        );
        return rows.some((row) => (ownerAccountId == null || Number(ownerAccountId) === Number(row.author_account_id))
            && ((resource.mediaId && Number(row.media_id) === resource.mediaId) || same(resourceOf(row.media_url), resource)));
    } catch (error) {
        if (error.code !== 'ER_NO_SUCH_TABLE' && error.code !== 'ER_BAD_FIELD_ERROR') throw error;
        return false;
    }
}

module.exports = { SOURCES, resourceOf, isReferencedFor, isLockedByPrivateMemory };
