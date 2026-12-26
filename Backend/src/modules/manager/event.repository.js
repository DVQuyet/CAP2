const { db } = require('./common.service');
const { computeManagerEventStatusSql } = require('./event.service');

function listEvents(clanId, { paged, beforeId, limit }) {
    let sql = `
            SELECT
                e.id,
                e.clan_id,
                e.title,
                e.event_date,
                COALESCE(e.start_date, e.event_date) AS start_date,
                COALESCE(e.end_date, e.start_date, e.event_date) AS end_date,
                ${computeManagerEventStatusSql} AS status,
                e.description,
                c.clan_name,
                COUNT(DISTINCT mt.id) AS task_count,
                COUNT(mta.id) AS assignment_count,
                SUM(CASE WHEN mta.status = 'completed' THEN 1 ELSE 0 END) AS completed_assignment_count
            FROM events e
            LEFT JOIN clans c ON c.id = e.clan_id
            LEFT JOIN manager_tasks mt ON mt.event_id = e.id
            LEFT JOIN manager_task_assignments mta ON mta.task_id = mt.id
            WHERE 1=1
        `;
    const params = [];
    if (clanId != null) {
        sql += ' AND e.clan_id = ?';
        params.push(clanId);
    }
    if (paged && beforeId) {
        sql += ' AND (COALESCE(e.start_date, e.event_date), e.id) < (SELECT COALESCE(ec.start_date, ec.event_date), ec.id FROM events ec WHERE ec.id = ?)';
        params.push(beforeId);
    }
    sql += `
            GROUP BY e.id, e.clan_id, e.title, e.event_date, e.start_date, e.end_date, e.description, c.clan_name
            ORDER BY COALESCE(e.start_date, e.event_date) DESC, e.id DESC
        `;
    if (paged) {
        sql += ' LIMIT ?';
        params.push(limit + 1);
    }
    return db.query(sql, params);
}

function countEvents(clanId) {
    const scopeParams = clanId != null ? [clanId] : [];
    const scopeSql = scopeParams.length ? ' AND e.clan_id = ?' : '';
    return db.query(
        `SELECT COUNT(*) AS total,
                        COALESCE(SUM(${computeManagerEventStatusSql} = 'ongoing'), 0) AS ongoing,
                        COALESCE(SUM(${computeManagerEventStatusSql} = 'ended'), 0) AS ended
                 FROM events e WHERE 1=1${scopeSql}`,
        scopeParams
    );
}

function insertEvent(clanId, { title, eventDate, startDate, endDate, description }) {
    return db.query(
        `
            INSERT INTO events (clan_id, title, event_date, start_date, end_date, status, description)
            VALUES (?, ?, ?, ?, ?, 'upcoming', ?)
            `,
        [clanId, title, eventDate || startDate, startDate, endDate || startDate, description || null]
    );
}

function updateEvent(eventId, clanId, { title, eventDate, startDate, endDate, description }) {
    let sql = `
            UPDATE events
            SET title = ?,
                event_date = ?,
                start_date = ?,
                end_date = ?,
                status = CASE
                    WHEN ? < CURDATE() THEN 'ended'
                    WHEN ? <= CURDATE() AND ? >= CURDATE() THEN 'ongoing'
                    ELSE 'upcoming'
                END,
                description = ?
            WHERE id = ?
        `;
    const finalEndDate = endDate || startDate;
    const params = [
        title,
        eventDate || startDate,
        startDate,
        finalEndDate,
        finalEndDate,
        startDate,
        finalEndDate,
        description || null,
        eventId,
    ];
    if (clanId != null) {
        sql += ' AND clan_id = ?';
        params.push(clanId);
    }
    return db.query(sql, params);
}

function findEvent(conn, eventId, clanFilter) {
    return conn.query(
        clanFilter != null ? 'SELECT id FROM events WHERE id = ? AND clan_id = ? LIMIT 1' : 'SELECT id FROM events WHERE id = ? LIMIT 1',
        clanFilter != null ? [eventId, clanFilter] : [eventId]
    );
}

async function deleteEvent(conn, eventId) {
    await conn.query('UPDATE manager_tasks SET event_id = NULL WHERE event_id = ?', [eventId]);
    await conn.query('DELETE FROM events WHERE id = ?', [eventId]);
}

module.exports = {
    listEvents,
    countEvents,
    insertEvent,
    updateEvent,
    findEvent,
    deleteEvent,
};
