const { db } = require('./common.service');

function listTasks(manager, clanId, eventId) {
    let sql = `
            SELECT
                a.id,
                a.task_id,
                t.title,
                t.description,
                t.due_date,
                t.created_at,
                t.clan_id,
                t.event_id,
                e.title AS event_title,
                e.event_date,
                e.description AS event_description,
                c.clan_name,
                a.status,
                a.assigned_at,
                a.completed_at,
                m.id AS manager_id,
                COALESCE(mp.display_name, m.email) AS manager_name,
                member.id AS member_id,
                a.member_account_id,
                member.display_name AS member_name,
                member.surname,
                member.first_name
            FROM manager_task_assignments a
            INNER JOIN manager_tasks t ON t.id = a.task_id
            LEFT JOIN events e ON e.id = t.event_id
            LEFT JOIN clans c ON c.id = t.clan_id
            INNER JOIN accounts m ON m.id = t.manager_account_id
            LEFT JOIN people mp ON mp.id = m.person_id
            INNER JOIN people member ON member.id = a.member_person_id
        `;
    const params = [];
    if (manager) {
        sql += " WHERE t.clan_id = ?";
        params.push(clanId);
    } else {
        sql += " WHERE 1=1";
        if (Number.isFinite(clanId) && clanId > 0) {
            sql += " AND t.clan_id = ?";
            params.push(clanId);
        }
    }
    if (Number.isFinite(eventId) && eventId > 0) {
        sql += " AND t.event_id = ?";
        params.push(eventId);
    }
    sql += " ORDER BY COALESCE(e.event_date, t.created_at) DESC, t.created_at DESC, a.id DESC";
    return db.query(sql, params);
}

function findTaskForUpdate(conn, taskId, clanId) {
    let sql = `
            SELECT
                t.id,
                t.manager_account_id,
                t.clan_id,
                t.event_id,
                t.title AS old_title,
                e.title AS event_title
            FROM manager_tasks t
            LEFT JOIN events e ON e.id = t.event_id
            WHERE t.id = ?
        `;
    const params = [taskId];
    if (clanId != null) {
        sql += ' AND t.clan_id = ?';
        params.push(clanId);
    }
    return conn.query(sql, params);
}

function findTaskForDelete(conn, taskId, clanId) {
    let sql = `
            SELECT
                t.id,
                t.clan_id,
                t.event_id,
                t.title,
                e.title AS event_title
            FROM manager_tasks t
            LEFT JOIN events e ON e.id = t.event_id
            WHERE t.id = ?
        `;
    const params = [taskId];
    if (clanId != null) {
        sql += ' AND t.clan_id = ?';
        params.push(clanId);
    }
    return conn.query(sql, params);
}

function listAssigneesForUpdate(conn, taskId) {
    return conn.query(
        `
            SELECT a.member_account_id, a.member_person_id
            FROM manager_task_assignments a
            WHERE a.task_id = ?
            `,
        [taskId]
    );
}

function listAssigneesForDelete(conn, taskId) {
    return conn.query(
        `SELECT member_account_id, member_person_id FROM manager_task_assignments WHERE task_id = ?`,
        [taskId]
    );
}

function updateTask(conn, taskId, title, description, dueDate) {
    return conn.query(
        `UPDATE manager_tasks SET title = ?, description = ?, due_date = ? WHERE id = ?`,
        [title, description || null, dueDate, taskId]
    );
}

function deleteTask(conn, taskId) {
    return conn.query('DELETE FROM manager_tasks WHERE id = ?', [taskId]);
}

function findAssignment(assignmentId, manager, managerId) {
    let sql = `
            SELECT a.id
            FROM manager_task_assignments a
            INNER JOIN manager_tasks t ON t.id = a.task_id
            WHERE a.id = ?
        `;
    const params = [assignmentId];
    if (manager) {
        sql += " AND t.manager_account_id = ?";
        params.push(managerId);
    }
    return db.query(sql, params);
}

function completeAssignment(assignmentId) {
    return db.query(
        "UPDATE manager_task_assignments SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?",
        [assignmentId]
    );
}

module.exports = {
    listTasks,
    findTaskForUpdate,
    findTaskForDelete,
    listAssigneesForUpdate,
    listAssigneesForDelete,
    updateTask,
    deleteTask,
    findAssignment,
    completeAssignment,
};
