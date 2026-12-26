// DB giả của bộ đo trợ lý: trả lời các câu SQL của trợ lý bằng dữ liệu mẫu của dòng họ đang chọn.
const { projectPeople } = require('./projectPeople');
const { createPreferenceQuery } = require('./preferenceQueries');
const { M, F, DATASETS, memories, events, calendarEvents, editableEvents } = require('./datasets');

const strip = (value) => String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

let { people, families, children, clan } = DATASETS.dinh;
let currentDataset = DATASETS.dinh;
function useDataset(name) {
    currentDataset = DATASETS[name] || DATASETS.dinh;
    ({ people, families, children, clan } = currentDataset);
    return currentDataset;
}

let preferenceQuery = createPreferenceQuery();
function resetPreferences() {
    preferenceQuery = createPreferenceQuery();
}

const unhandledSql = new Map();
const byId = (id) => people.find((row) => row.id === Number(id));
const likeMatch = (row, pattern) => {
    const needle = strip(String(pattern || '').replace(/%/g, ''));
    if (!needle) return true;
    const fields = [row.display_name, [row.surname, row.middle_name, row.first_name].join(' '), row.first_name, row.surname];
    return fields.some((field) => strip(field).includes(needle));
};

// Sự kiện chung và lịch cá nhân; trả null nếu không phải câu SQL về lịch.
function calendarQuery(has, params) {
    if (has(/^SHOW COLUMNS FROM calendar_events/)) return [[{ Field: 'person_id' }, { Field: 'repeat_yearly' }]];
    if (has(/FROM calendar_events WHERE clan_id = \? AND \(visibility = 'global' OR creator_account_id = \?\) AND \(event_date >= \?/)) {
        const [, accountId, since] = params;
        return [editableEvents.filter((row) => (row.visibility === 'global' || row.creator_account_id === Number(accountId))
            && (row.event_date >= since || row.repeat_yearly === 1))];
    }
    if (has(/FROM events WHERE clan_id = \? AND title LIKE \?/)) {
        const needle = strip(String(params[1] || '').replace(/%/g, ''));
        return [events.filter((row) => strip(row.title).includes(needle))];
    }
    if (has(/FROM calendar_events WHERE clan_id = \? AND title LIKE \?/)) {
        const needle = strip(String(params[1] || '').replace(/%/g, ''));
        return [calendarEvents.filter((row) => strip(row.title).includes(needle)
            && (row.visibility === 'global' || row.creator_account_id === Number(params[2])))];
    }
    if (has(/FROM events WHERE clan_id = \?/)) {
        const [, from, to] = params;
        return [events.filter((row) => (row.end_date || row.event_date) >= from && (row.start_date || row.event_date) <= to)];
    }
    if (has(/FROM calendar_events WHERE clan_id = \?/)) {
        const [, from, to, accountId] = params;
        return [calendarEvents.filter((row) => row.event_date >= from && row.event_date <= to
            && (row.visibility === 'global' || row.creator_account_id === Number(accountId)))];
    }
    return null;
}

async function fakeQuery(rawSql, params = []) {
    const sql = String(rawSql).replace(/\s+/g, ' ').trim();
    const has = (pattern) => pattern.test(sql);
    const pref = preferenceQuery(sql, params);
    if (pref) return pref;
    if (has(/^(CREATE|ALTER|INSERT|UPDATE|DELETE)\b/i)) return [{ affectedRows: 1, insertId: 1 }];
    if (has(/LEFT JOIN account_clans/)) return [[{ clan_id: clan.id }]];
    if (has(/INFORMATION_SCHEMA\.(TABLES|COLUMNS|STATISTICS)/i)) return [[]];
    if (has(/FROM clans WHERE id = \?/)) return [[clan]];
    if (has(/SELECT genealogy_policy FROM clans/)) return [[{ genealogy_policy: null }]];
    if (has(/FROM family_memories/)) return [memories];
    if (has(/^SELECT generation, COUNT\(\*\) AS count/)) {
        const groups = new Map();
        people.forEach((row) => {
            const group = groups.get(row.generation) || { generation: row.generation, count: 0, male_count: 0, female_count: 0, living_count: 0 };
            group.count += 1;
            if (row.gender === M) group.male_count += 1;
            if (row.gender === F) group.female_count += 1;
            if (row.is_living === 1) group.living_count += 1;
            groups.set(row.generation, group);
        });
        return [[...groups.values()].sort((a, b) => a.generation - b.generation)];
    }
    if (has(/COUNT\(DISTINCT NULLIF\(TRIM\(branch\)/)) return [[{ count: new Set(people.map((row) => row.branch).filter(Boolean)).size }]];
    if (has(/WHERE clan_id = \? AND is_living = 1 AND birth_date IS NOT NULL ORDER BY birth_date (ASC|DESC)/)) {
        const ascending = has(/ORDER BY birth_date ASC/);
        const rows = people
            .filter((row) => row.is_living === 1 && row.birth_date)
            .sort((a, b) => (ascending ? 1 : -1) * a.birth_date.localeCompare(b.birth_date));
        return [projectPeople(sql, rows.slice(0, 1))];
    }
    if (has(/FROM people p WHERE p\.clan_id = \? AND \( p\.display_name LIKE \?/)) {
        return [projectPeople(sql, people.filter((row) => likeMatch(row, params[1])).sort((a, b) => a.generation - b.generation || a.id - b.id))];
    }
    if (has(/r\.role_name AS role_name FROM accounts a/)) return [Number(params[0]) === currentDataset.me ? [{ role_name: 'member' }] : []];
    if (has(/FROM people p LEFT JOIN accounts a .* WHERE p\.clan_id = \? AND am\.id IS NULL/)) return [projectPeople(sql, people)];
    if (has(/^SELECT (?:\*|id, father_id, mother_id, visibility) FROM families WHERE clan_id = \?/)) return [families];
    if (has(/^SELECT \* FROM children WHERE family_id IN/)) return [children.filter((row) => params.map(Number).includes(row.family_id))];
    if (has(/^SELECT id, phone, email, address FROM people WHERE clan_id = \?/)) return [people.map(({ id, phone, email, address }) => ({ id, phone, email, address }))];
    if (has(/FROM accounts a JOIN people p ON p\.id = a\.person_id WHERE a\.id = \? AND p\.clan_id = \?/)) return [[byId(currentDataset.me)].filter(Boolean).map(({ id }) => ({ id }))];
    if (has(/FROM people WHERE id = \? (AND clan_id = \? )?LIMIT 1/)) return [projectPeople(sql, [byId(params[0])].filter(Boolean))];
    if (has(/FROM people WHERE clan_id = \? AND id IN/)) return [projectPeople(sql, people.filter((row) => params.slice(1).map(Number).includes(row.id)))];
    if (has(/p\.generation = \? AND p\.id <> \?/)) return [projectPeople(sql, people.filter((row) => row.generation === Number(params[1]) && row.id !== Number(params[2])))];
    if (has(/death_anniversary_lunar FROM people WHERE clan_id = \?/)) {
        return [people.filter((row) => (row.is_living === 1 && row.birth_date && row.birth_date_precision === 'exact')
            || (row.is_living !== 1 && ((row.death_date && row.death_date_precision === 'exact') || row.death_anniversary_lunar)))];
    }
    const calendar = calendarQuery(has, params);
    if (calendar) return calendar;
    if (has(/FROM person_aliases|AS graph_version$/)) return [[]]; // graph_version rỗng -> 1 như trước (graphVersion.js)
    const key = sql.slice(0, 160);
    unhandledSql.set(key, (unhandledSql.get(key) || 0) + 1);
    return [[]];
}

module.exports = { useDataset, resetPreferences, fakeQuery, unhandledSql };
