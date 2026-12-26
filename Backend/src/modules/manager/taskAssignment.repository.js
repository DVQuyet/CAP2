function findEvent(connection, normalizedEventId) {
    return connection.query(
        `
                SELECT id, title, clan_id
                FROM events
                WHERE id = ?
                LIMIT 1
                `,
        [normalizedEventId]
    );
}

function findBulkEvent(connection, eventId) {
    return connection.query(
        `
                SELECT id, clan_id, title, event_date, description
                FROM events
                WHERE id = ?
                LIMIT 1
                `,
        [eventId]
    );
}

function findManagerClan(connection, managerAccountId) {
    return connection.query(
        `
                SELECT p.clan_id
                FROM accounts a
                LEFT JOIN people p ON p.id = a.person_id
                WHERE a.id = ?
                LIMIT 1
                `,
        [managerAccountId]
    );
}

function findAssignees(connection, assigneeIds) {
    return connection.query(
        `
            SELECT 
                a.id AS account_id,
                a.email,
                a.status,
                a.person_id,
                p.display_name,
                p.surname,
                p.middle_name,
                p.first_name,
                p.clan_id,
                p.is_living,
                p.death_date
            FROM accounts a
            INNER JOIN people p ON p.id = a.person_id
            WHERE a.id IN (${assigneeIds.map(() => '?').join(',')})
              AND a.status = 'active'
              AND COALESCE(p.is_living, 1) = 1
              AND p.death_date IS NULL
            `,
        assigneeIds
    );
}

function findBulkAssignees(connection, allAssigneeIds) {
    return connection.query(
        `
            SELECT
                a.id AS account_id,
                a.email,
                a.status,
                a.person_id,
                p.display_name,
                p.surname,
                p.middle_name,
                p.first_name,
                p.clan_id,
                p.is_living,
                p.death_date
            FROM accounts a
            INNER JOIN people p ON p.id = a.person_id
            WHERE a.id IN (${allAssigneeIds.map(() => '?').join(',')})
              AND a.status = 'active'
              AND COALESCE(p.is_living, 1) = 1
              AND p.death_date IS NULL
            `,
        allAssigneeIds
    );
}

function insertTask(connection, managerAccountId, clanId, task) {
    const { trimmedTitle, trimmedDescription, due_date, normalizedEventId } = task;
    return connection.query(
        `
            INSERT INTO manager_tasks
                (manager_account_id, clan_id, title, description, due_date, event_id)
            VALUES
                (?, ?, ?, ?, ?, ?)
            `,
        [
            managerAccountId,
            clanId,
            trimmedTitle,
            trimmedDescription || null,
            due_date || null,
            normalizedEventId,
        ]
    );
}

function insertAssignment(connection, taskId, member) {
    return connection.query(
        `
                INSERT INTO manager_task_assignments
                    (task_id, member_account_id, member_person_id)
                VALUES
                    (?, ?, ?)
                `,
        [taskId, member.account_id, member.person_id || null]
    );
}

function insertBulkTask(connection, managerAccountId, clanId, task, eventId) {
    return connection.query(
        `
                INSERT INTO manager_tasks
                    (manager_account_id, clan_id, title, description, due_date, event_id)
                VALUES
                    (?, ?, ?, ?, ?, ?)
                `,
        [
            managerAccountId,
            clanId,
            task.title,
            task.description || null,
            task.dueDate || null,
            eventId || null,
        ]
    );
}

function insertBulkAssignment(connection, taskId, member) {
    return connection.query(
        `
                    INSERT INTO manager_task_assignments
                        (task_id, member_account_id, member_person_id)
                    VALUES
                        (?, ?, ?)
                    `,
        [taskId, member.account_id, member.person_id]
    );
}

module.exports = {
    findEvent,
    findBulkEvent,
    findManagerClan,
    findAssignees,
    findBulkAssignees,
    insertTask,
    insertAssignment,
    insertBulkTask,
    insertBulkAssignment,
};
