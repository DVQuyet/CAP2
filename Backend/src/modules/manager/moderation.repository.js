const { db } = require('./common.service');
const { REVIEWED_FIELDS } = require('./reviewVersion');
const { vietnamIsoSql } = require('../../shared/utils/vietnamDateTime');

function listPendingUsers(clanId) {
    let sql = `
        SELECT a.id as account_id, a.role_id, a.status, p.first_name, p.surname, a.email, p.birth_date, p.clan_id
        FROM accounts a
        LEFT JOIN people p ON a.person_id = p.id
        WHERE a.status = 'pending'`;
    const params = [];
    if (clanId !== null) {
        sql += ' AND p.clan_id = ?';
        params.push(clanId);
    }
    return db.query(sql, params);
}

// Giữ nguyên vai trò: quản lý đang chờ duyệt (admin tạo hoặc mời) được duyệt vẫn là quản lý.
function approveUser(conn, accountId, roleId) {
    return conn.query(
        "UPDATE accounts SET status = 'active' WHERE id = ? AND role_id = ? AND status = 'pending'",
        [accountId, roleId]
    );
}

function rejectUser(conn, accountId, roleId) {
    return conn.query(
        "UPDATE accounts SET status = 'rejected' WHERE id = ? AND role_id = ? AND status = 'pending'", [accountId, roleId]
    );
}

function listPendingPosts(clanId) {
    let sql = `
        SELECT p.id as post_id, p.description, p.content, p.image_url, p.image_media_id, p.created_at, author.display_name as author_name, author.email as author_email
        FROM posts p
        JOIN accounts a ON p.author_id = a.id
        JOIN people author ON a.person_id = author.id
        WHERE p.status = 'pending'
    `;
    const params = [];
    if (clanId !== null) {
        sql += ' AND p.clan_id = ?';
        params.push(clanId);
    }
    sql += ' ORDER BY p.created_at DESC';
    return db.query(sql, params);
}

function findPostForApproval(postId) {
    return db.query(
        `
        SELECT
            p.id,
            p.clan_id,
            p.author_id AS author_account_id
        FROM posts p
        WHERE p.id = ?
        LIMIT 1
        `,
        [postId]
    );
}

function findPostForRejection(postId) {
    return db.query(
        `
        SELECT
            id,
            clan_id,
            author_id AS author_account_id
        FROM posts
        WHERE id = ?
        LIMIT 1
        `,
        [postId]
    );
}

// Khóa mục đang chờ duyệt để nội dung không đổi giữa lúc so và lúc ghi. table: khóa của REVIEWED_FIELDS.
function lockReviewed(conn, table, id) {
    const status = table === 'people' ? 'moderation_status AS status' : 'status';
    return conn.query(`SELECT ${status}, ${REVIEWED_FIELDS[table].join(', ')} FROM ${table} WHERE id = ? FOR UPDATE`, [id]);
}

function approvePost(conn, postId) {
    return conn.query("UPDATE posts SET status = 'approved' WHERE id = ? AND status = 'pending'", [postId]);
}

function rejectPost(postId, rejectReason) {
    const sql = "UPDATE posts SET status = 'rejected', rejection_reason = ? WHERE id = ? AND status = 'pending'";
    return db.query(sql, [rejectReason, postId]);
}

function listPendingProfileUpdates(clanId) {
    let sql = `
        SELECT id as person_id, display_name, surname, first_name, pending_bio, pending_avatar_url, pending_avatar_media_id, bio as current_bio, avatar_url as current_avatar_url, avatar_media_id as current_avatar_media_id, clan_id
        FROM people
        WHERE moderation_status = 'pending'
    `;
    const params = [];
    if (clanId !== null) {
        sql += ' AND clan_id = ?';
        params.push(clanId);
    }
    return db.query(sql, params);
}

function findProfile(personId) {
    return db.query(
        `
        SELECT
            p.id AS person_id,
            p.clan_id,
            a.id AS account_id
        FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        WHERE p.id = ?
        LIMIT 1
        `,
        [personId]
    );
}

// Điều kiện dòng họ: hồ sơ vừa bị chuyển sang họ khác thì quản lý họ cũ không còn quyết định được.
function approveProfileUpdate(conn, personId, clanId) {
    return conn.query(`
        UPDATE people
        SET
            bio = COALESCE(pending_bio, bio),
            avatar_url = COALESCE(pending_avatar_url, avatar_url),
            avatar_media_id = CASE WHEN pending_avatar_url IS NOT NULL THEN pending_avatar_media_id
                                   ELSE COALESCE(pending_avatar_media_id, avatar_media_id) END,
            pending_bio = NULL,
            pending_avatar_url = NULL,
            pending_avatar_media_id = NULL,
            moderation_status = 'none',
            moderation_reason = NULL
        WHERE id = ? AND COALESCE(clan_id, 0) = ? AND moderation_status = 'pending'`,
        [personId, clanId || 0]
    );
}

function rejectProfileUpdate(personId, clanId, rejectReason) {
    return db.query(`
        UPDATE people
        SET
            moderation_status = 'rejected',
            moderation_reason = ?
        WHERE id = ? AND COALESCE(clan_id, 0) = ? AND moderation_status = 'pending'`,
        [rejectReason, personId, clanId || 0]
    );
}

function listPendingMemories(clanId) {
    const values = [];
    // Riêng tư không qua duyệt; dòng riêng tư còn 'pending' từ trước cũng không đưa cho người duyệt đọc.
    let where = "fm.status = 'pending' AND COALESCE(fm.visibility, 'clan') <> 'private'";
    if (clanId) {
        where += ' AND fm.clan_id = ?';
        values.push(clanId);
    }

    return db.query(
        `SELECT fm.*, ${vietnamIsoSql('fm.scheduled_publish_at')} AS scheduled_publish_vn, COALESCE(p.display_name, a.email) AS author_name, a.email AS author_email
         FROM family_memories fm
         LEFT JOIN accounts a ON a.id = fm.author_account_id
         LEFT JOIN people p ON p.id = fm.author_person_id
         WHERE ${where}
         ORDER BY fm.created_at DESC`,
        values
    );
}

function memoryFilter(memoryId, clanId) {
    const values = [memoryId];
    let where = "id = ? AND COALESCE(visibility, 'clan') <> 'private'";
    if (clanId) {
        where += ' AND clan_id = ?';
        values.push(clanId);
    }
    return { where, values };
}

function findMemory(memoryId, clanId) {
    const { where, values } = memoryFilter(memoryId, clanId);
    return db.query(
        `
        SELECT
            id,
            clan_id,
            author_account_id
        FROM family_memories
        WHERE ${where}
        LIMIT 1
        `,
        values
    );
}

function approveMemory(conn, memoryId, clanId, accountId) {
    const { where, values } = memoryFilter(memoryId, clanId);
    return conn.query(
        `UPDATE family_memories SET status = 'approved', rejection_reason = NULL, approved_by_account_id = ?, approved_at = CURRENT_TIMESTAMP WHERE ${where} AND status = 'pending'`,
        [accountId, ...values]
    );
}

function rejectMemory(memoryId, clanId, reason) {
    const { where, values } = memoryFilter(memoryId, clanId);
    return db.query(
        `UPDATE family_memories SET status = 'rejected', rejection_reason = ? WHERE ${where} AND status = 'pending'`,
        [reason, ...values]
    );
}

module.exports = {
    lockReviewed,
    listPendingUsers, approveUser, rejectUser,
    listPendingPosts, findPostForApproval, findPostForRejection, approvePost, rejectPost,
    listPendingProfileUpdates, findProfile, approveProfileUpdate, rejectProfileUpdate,
    listPendingMemories, findMemory, approveMemory, rejectMemory,
};
