const db = require('../../config/db');
const { vietnamMidnight } = require('../../shared/utils/vietnamDate');
const { VIETNAM_NOW_SQL } = require('../../shared/utils/vietnamDateTime');

const MAX_MEMORIES = 5;
const MAX_EVENTS = 5;
const MAX_CHILDREN = 20;

async function findAccountPersonId(accountId) {
    const [rows] = await db.query('SELECT person_id FROM accounts WHERE id = ? LIMIT 1', [accountId]);
    return rows[0]?.person_id;
}

async function findBiographyPerson(personId) {
    const [personRows] = await db.query(
        `SELECT p.id, p.clan_id, p.display_name, p.gender, p.generation, p.branch, p.hometown, p.bio, p.is_living,
                DATE_FORMAT(p.birth_date, '%Y-%m-%d') AS birth_iso, p.birth_date_precision,
                DATE_FORMAT(p.death_date, '%Y-%m-%d') AS death_iso, p.death_date_precision,
                p.death_anniversary_lunar, c.clan_name
         FROM people p
         LEFT JOIN clans c ON c.id = p.clan_id
         WHERE p.id = ? LIMIT 1`,
        [personId]
    );
    return personRows[0];
}

async function loadFamilies(personId, clanId) {
    const [parentRows] = await db.query(
        `SELECT f.father_id, f.mother_id, f.visibility
         FROM children ch JOIN families f ON f.id = ch.family_id
         WHERE ch.person_id = ? AND f.clan_id = ?`,
        [personId, clanId]
    );
    const [unionRows] = await db.query(
        `SELECT f.id, f.father_id, f.mother_id, f.visibility
         FROM families f
         WHERE f.clan_id = ? AND (f.father_id = ? OR f.mother_id = ?)
         ORDER BY f.id ASC`,
        [clanId, personId, personId]
    );
    return { parentRows, unionRows };
}

async function loadChildren(visibleUnionIds) {
    const [childRows] = await db.query(
        `SELECT ch.person_id, DATE_FORMAT(p.birth_date, '%Y-%m-%d') AS birth_iso
         FROM children ch JOIN people p ON p.id = ch.person_id
         WHERE ch.family_id IN (${visibleUnionIds.map(() => '?').join(',')})
         ORDER BY ch.sort_order ASC, p.birth_date ASC, ch.id ASC
         LIMIT ${MAX_CHILDREN}`,
        visibleUnionIds
    );
    return childRows;
}

async function loadNames(ids) {
    const unique = [...new Set(ids.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    if (!unique.length) return new Map();
    const [rows] = await db.query(
        `SELECT id, display_name FROM people WHERE id IN (${unique.map(() => '?').join(',')})`,
        unique
    );
    return new Map(rows.map((row) => [Number(row.id), String(row.display_name || '').trim()]));
}

async function loadMemoriesAndEvents(personId, clanId) {
    // Chỉ kỷ niệm đã duyệt, công khai cả dòng họ và đã tới giờ hẹn như bảng tin (memberMemory.controller), do chính người này viết.
    // Bảng tin cho tác giả xem trước bài hẹn giờ; ở đây thì không, vì tiểu sử soạn ra là để cả họ đọc.
    const [memoryRows] = await db.query(
        `SELECT title, content FROM family_memories
         WHERE clan_id = ? AND author_person_id = ? AND status = 'approved' AND visibility = 'clan'
           AND (scheduled_publish_at IS NULL OR scheduled_publish_at <= ${VIETNAM_NOW_SQL})
         ORDER BY approved_at DESC, id DESC LIMIT ${MAX_MEMORIES}`,
        [clanId, personId]
    ).catch(() => [[]]);
    const [eventRows] = await db.query(
        `SELECT title, DATE_FORMAT(event_date, '%d/%m/%Y') AS date_text FROM calendar_events
         WHERE clan_id = ? AND person_id = ? AND visibility = 'global'
         ORDER BY event_date DESC LIMIT ${MAX_EVENTS}`,
        [clanId, personId]
    ).catch(() => [[]]);
    return { memoryRows, eventRows };
}

function insertBiographyAudit(params) {
    return db.query(
        `INSERT INTO ai_audit_logs (account_id, person_id, clan_id, role, prompt, intent, row_count, duration_ms, error)
         VALUES (?, ?, ?, ?, ?, 'biography_draft', ?, ?, ?)`,
        params
    );
}

function findCalendarEvent(id, clanId) {
    return db.query('SELECT * FROM calendar_events WHERE id = ? AND clan_id = ? LIMIT 1', [id, clanId]);
}

function findManagerEvent(id, clanId) {
    return db.query(
        'SELECT id, title, description, COALESCE(start_date, event_date) AS start_date, COALESCE(end_date, start_date, event_date) AS end_date FROM events WHERE id = ? AND clan_id = ? LIMIT 1',
        [id, clanId]
    );
}

async function loadFundTotals(clanId, from, to, topLimit) {
    const start = vietnamMidnight(from);
    const end = vietnamMidnight(to) + 86400;
    const [[inc = {}] = []] = await db.query(
        "SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS cnt, COUNT(DISTINCT person_id) AS contributors FROM event_contributions WHERE clan_id = ? AND status = 'approved' AND contribution_date BETWEEN ? AND ?",
        [clanId, from, to]
    );
    const [[exp = {}] = []] = await db.query(
        "SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS cnt FROM event_costs WHERE clan_id = ? AND status = 'approved' AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)",
        [clanId, start, end]
    );
    const [[incBefore = {}] = []] = await db.query(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM event_contributions WHERE clan_id = ? AND status = 'approved' AND contribution_date < ?",
        [clanId, from]
    );
    const [[expBefore = {}] = []] = await db.query(
        "SELECT COALESCE(SUM(amount), 0) AS total FROM event_costs WHERE clan_id = ? AND status = 'approved' AND created_at < FROM_UNIXTIME(?)",
        [clanId, start]
    );
    const [topExpenseRows] = await db.query(
        "SELECT category, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS cnt FROM event_costs WHERE clan_id = ? AND status = 'approved' AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?) GROUP BY category ORDER BY total DESC LIMIT ?",
        [clanId, start, end, topLimit]
    );
    const [topIncomeRows] = await db.query(
        "SELECT fc.name AS name, COALESCE(SUM(ec.amount), 0) AS total, COUNT(*) AS cnt FROM event_contributions ec LEFT JOIN fund_campaigns fc ON fc.id = ec.campaign_id WHERE ec.clan_id = ? AND ec.status = 'approved' AND ec.contribution_date BETWEEN ? AND ? GROUP BY ec.campaign_id, fc.name ORDER BY total DESC LIMIT ?",
        [clanId, from, to, topLimit]
    );
    return { inc, exp, incBefore, expBefore, topExpenseRows, topIncomeRows };
}

async function countLargeTransactions(clanId, from, to, largeThreshold) {
    const start = vietnamMidnight(from);
    const end = vietnamMidnight(to) + 86400;
    const [[largeInc = {}] = []] = await db.query(
        "SELECT COUNT(*) AS cnt FROM event_contributions WHERE clan_id = ? AND status = 'approved' AND contribution_date BETWEEN ? AND ? AND amount >= ?",
        [clanId, from, to, largeThreshold]
    );
    const [[largeExp = {}] = []] = await db.query(
        "SELECT COUNT(*) AS cnt FROM event_costs WHERE clan_id = ? AND status = 'approved' AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?) AND amount >= ?",
        [clanId, start, end, largeThreshold]
    );
    return { largeInc, largeExp };
}

module.exports = {
    findAccountPersonId, findBiographyPerson, loadFamilies, loadChildren, loadNames,
    loadMemoriesAndEvents, insertBiographyAudit, findCalendarEvent, findManagerEvent,
    loadFundTotals, countLargeTransactions,
};
