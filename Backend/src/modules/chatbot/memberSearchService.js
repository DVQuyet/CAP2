const db = require('../../config/db');
const relationshipEngine = require('./relationshipEngine');
const { createCache } = require('../../platform/cache');
const { resolveYoungPersonTitle } = require('./youngPersonTitle');

const { applyAccentScore, fitsTypedName } = require('./text/nameMatch');
const { toNFC, stripAll } = require('./text/vietnameseText');

const { personName } = relationshipEngine;

const fullNameOf = (row) => [row.surname, row.middle_name, row.first_name].filter(Boolean).join(' ');

const tableExistenceCache = createCache('chatbot.memberSearch.tableExists', { max: 200 });

// Khóa so khớp mức 3 (không dấu, chữ thường, bỏ dấu câu) để tìm cả tên gõ không dấu; bỏ dấu qua stripAll của
// text/vietnameseText (nơi duy nhất được bỏ dấu). Điểm theo dấu do applyAccentScore (text/nameMatch) chấm sau:
// gõ "Hòa" thì Hòa thắng Hoa, Hóa; câu không dấu thì ngang nhau và nơi gọi hỏi lại.
function plainKey(value) {
    return stripAll(toNFC(value || ''))
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanHumanName(value) {
    const text = String(value || '')
        .replace(/[?!.,"']/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!text) return '';
    const withoutTitle = text.replace(/^(ông|bà|anh|chị|em|cô|chú|bác|cậu|dì|cháu|cụ)\s+/i, '').trim();
    return withoutTitle.split(/\s+/).length >= 2 ? withoutTitle : text;
}

async function tableExists(tableName) {
    if (tableExistenceCache.has(tableName)) return tableExistenceCache.get(tableName);
    const [rows] = await db.query(
        `
        SELECT 1
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
        LIMIT 1
        `,
        [tableName]
    );
    const exists = rows.length > 0;
    tableExistenceCache.set(tableName, exists);
    return exists;
}

function scorePerson(row, queryText, aliases = []) {
    const normalizedQuery = plainKey(queryText);
    const displayName = personName(row);
    const normalizedName = plainKey(displayName);
    const fullName = plainKey([row.surname, row.middle_name, row.first_name].filter(Boolean).join(' '));
    const normalizedAliases = aliases.map(plainKey).filter(Boolean);

    if (!normalizedQuery) return 0;
    if (normalizedName === normalizedQuery || fullName === normalizedQuery || normalizedAliases.includes(normalizedQuery)) return 1;
    // Tên một chữ ("Hòa"): gõ đúng dấu và trùng tên gọi thì ưu tiên hơn "Hoa"; chỉ là một phần của chữ khác ("Hoàng") thì hạ điểm.
    if (!normalizedQuery.includes(' ')) {
        const typed = String(queryText || '').normalize('NFC').trim().toLowerCase();
        if (typed !== normalizedQuery && String(row.first_name || '').normalize('NFC').toLowerCase() === typed) return 0.97;
        const wholeWord = (text) => text.split(' ').includes(normalizedQuery);
        if (!wholeWord(normalizedName) && !wholeWord(fullName) && (normalizedName.includes(normalizedQuery) || fullName.includes(normalizedQuery))) return 0.7;
    }
    if (normalizedName.includes(normalizedQuery) || fullName.includes(normalizedQuery)) return 0.88;
    if (normalizedAliases.some((alias) => alias.includes(normalizedQuery) || normalizedQuery.includes(alias))) return 0.9;

    const tokens = normalizedQuery.split(' ').filter(Boolean);
    const haystack = [normalizedName, fullName, ...normalizedAliases].join(' ');
    const matched = tokens.filter((token) => haystack.includes(token)).length;
    return tokens.length ? Math.min(0.82, matched / tokens.length) : 0;
}

function levenshtein(a, b) {
    const left = plainKey(a);
    const right = plainKey(b);
    if (!left) return right.length;
    if (!right) return left.length;
    const dp = Array.from({ length: left.length + 1 }, () => Array(right.length + 1).fill(0));
    for (let i = 0; i <= left.length; i += 1) dp[i][0] = i;
    for (let j = 0; j <= right.length; j += 1) dp[0][j] = j;
    for (let i = 1; i <= left.length; i += 1) {
        for (let j = 1; j <= right.length; j += 1) {
            const cost = left[i - 1] === right[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }
    return dp[left.length][right.length];
}

function fuzzyScore(row, queryText) {
    const name = personName(row);
    const distance = levenshtein(queryText, name);
    const maxLength = Math.max(plainKey(queryText).length, plainKey(name).length, 1);
    const similarity = 1 - distance / maxLength;
    return similarity >= 0.72 ? similarity * 0.78 : 0;
}

function mergeCandidate(map, row) {
    const id = Number(row.id);
    if (!map.has(id)) {
        map.set(id, {
            ...row,
            aliases: [],
            matched_aliases: [],
        });
    }
    const existing = map.get(id);
    if (row.alias) {
        existing.aliases.push(row.alias);
        existing.matched_aliases.push(row.alias);
    }
    return existing;
}

const MAX_NEAR = 3;
const allNamesOf = (row) => [personName(row), fullNameOf(row), ...(row.aliases || [])];
const TITLE_GENDER = [[2, /^(?:bà|cô|dì|chị|mợ|thím)\s/iu], [1, /^(?:ông|chú|cậu|anh|dượng)\s/iu]];
const titleGenderOf = (names) => names.map((name) => TITLE_GENDER.find(([, form]) => form.test(name))?.[0]).find(Boolean);
const fitsTitle = (row, gender) => !gender || !Number(row.gender) || Number(row.gender) === gender;
// Chỉ gần giống tên đã gõ (khác họ, khác dấu ở tên chính, gõ sai chữ): không tự nhận là người đó, nơi gọi hỏi
// "có phải bạn hỏi ...?" theo luồng hỏi lại sẵn có (nearName.js viết câu hỏi, dựa vào nearMatch).
// Lấy người trùng tên chính khi bỏ dấu; không có thì người cùng họ mà tên chính lệch một chữ cái ("Hùg"). Còn lại là không thấy.
function nearMatchesOf(all, names) {
    const title = titleGenderOf(names);
    const rows = all.filter((row) => fitsTitle(row, title));
    const typed = names.map((name) => plainKey(name).split(' '));
    const rowKeys = (row) => plainKey(personName(row)).split(' ');
    const sameMain = rows.filter((row) => typed.some((words) => words.at(-1) === rowKeys(row).at(-1)));
    const near = sameMain.length ? sameMain : rows.filter((row) => {
        const own = rowKeys(row);
        return typed.some((words) => words.length > 1 && words[0] === own[0] && words.at(-1).length > 2 && levenshtein(words.at(-1), own.at(-1)) <= 1);
    });
    return near.slice(0, MAX_NEAR).map((row) => ({ ...row, nearMatch: true }));
}

function findPersonByName(query, persons = []) {
    const normalizedQuery = plainKey(query);
    if (!normalizedQuery || !Array.isArray(persons)) return [];

    const rows = persons
        .map((person) => {
            const displayName = personName(person);
            const normalizedName = plainKey(displayName);
            const fullName = plainKey([person.surname, person.middle_name, person.first_name].filter(Boolean).join(' '));
            const haystack = [normalizedName, fullName].filter(Boolean).join(' ');
            const tokens = normalizedQuery.split(' ').filter((token) => token.length > 1);
            const tokenMatches = tokens.filter((token) => haystack.includes(token)).length;
            let score = 0;
            if (normalizedName === normalizedQuery || fullName === normalizedQuery) score = 1;
            else if (normalizedName.includes(normalizedQuery) || fullName.includes(normalizedQuery)) score = 0.9;
            else if (normalizedQuery.includes(normalizedName) && normalizedName) score = 0.86;
            else if (tokens.length && tokenMatches === tokens.length) score = 0.78;
            else if (tokens.length >= 2 && tokenMatches >= Math.ceil(tokens.length * 0.7)) score = 0.62;
            return {
                ...person,
                name: displayName,
                score: applyAccentScore(score, query, [displayName, fullNameOf(person)]),
            };
        })
        .filter((person) => person.score > 0)
        .sort((a, b) => b.score - a.score || Number(a.id || 0) - Number(b.id || 0));

    const fitting = rows.filter((row) => fitsTypedName(query, [row.name, fullNameOf(row)]));
    if (!fitting.length) return nearMatchesOf(rows, [query]);
    const exact = fitting.filter((row) => row.score >= 1);
    if (exact.length) return exact;
    // Gõ có dấu và có người trùng đúng từng dấu: chỉ lấy những người đó (Hòa, không lấy Hoa và Hóa).
    const accentExact = fitting.filter((row) => row.score >= 0.98);
    if (accentExact.length) return accentExact;
    const contains = fitting.filter((row) => row.score >= 0.86);
    return contains.length ? contains : fitting;
}

// Trường của ứng viên lấy từ đồ thị: cùng bộ cột với câu SQL tìm tên để hai nguồn xếp hạng như nhau.
const CANDIDATE_FIELDS = ['id', 'clan_id', 'display_name', 'first_name', 'middle_name', 'surname', 'gender', 'birth_date', 'death_date', 'generation', 'branch'];
const candidateOf = (person) => Object.fromEntries(CANDIDATE_FIELDS.map((field) => [field, person[field]]));

// clanPeople: người trong đồ thị mà người hỏi được thấy, để tìm gần đúng khi SQL ra quá ít.
async function searchPeopleByName({ clanId, name, limit = 10, clanPeople = [] }) {
    const cleanedName = cleanHumanName(name);
    const normalizedName = plainKey(cleanedName || name);
    if (!clanId || !normalizedName) return [];

    const like = `%${cleanedName || name}%`;
    const compactLike = `%${normalizedName}%`;
    const candidates = new Map();

    const [peopleRows] = await db.query(
        `
        SELECT p.id, p.clan_id, p.display_name, p.first_name, p.middle_name, p.surname,
               p.gender, p.birth_date, p.death_date, p.generation, p.branch
        FROM people p
        WHERE p.clan_id = ?
          AND (
            p.display_name LIKE ?
            OR CONCAT_WS(' ', p.surname, p.middle_name, p.first_name) LIKE ?
            OR p.first_name LIKE ?
            OR p.surname LIKE ?
          )
        ORDER BY p.generation ASC, p.id ASC
        LIMIT 50
        `,
        [clanId, like, like, like, like]
    );

    for (const row of peopleRows) mergeCandidate(candidates, row);

    if (candidates.size < 3) {
        for (const person of clanPeople) {
            const score = fuzzyScore(person, cleanedName || name);
            if (score > 0) {
                const merged = mergeCandidate(candidates, candidateOf(person));
                merged.fuzzy_score = Math.max(Number(merged.fuzzy_score || 0), score);
            }
        }
    }

    if (await tableExists('person_aliases')) {
        try {
            const [aliasRows] = await db.query(
                `
                SELECT p.id, p.clan_id, p.display_name, p.first_name, p.middle_name, p.surname,
                       p.gender, p.birth_date, p.death_date, p.generation, p.branch,
                       pa.alias
                FROM person_aliases pa
                INNER JOIN people p ON p.id = pa.person_id
                WHERE pa.clan_id = ?
                  AND (pa.normalized_alias LIKE ? OR pa.alias LIKE ?)
                ORDER BY pa.is_primary DESC, p.id ASC
                LIMIT 50
                `,
                [clanId, compactLike, like]
            );
            for (const row of aliasRows) mergeCandidate(candidates, row);
        } catch (error) {
            console.warn('person_aliases search skipped:', error.message);
        }
    }

    return [...candidates.values()]
        .map((row) => ({
            ...row,
            name: personName(row),
            score: applyAccentScore(scorePerson(row, cleanedName || name, row.aliases), cleanedName || name, [personName(row), fullNameOf(row), ...row.aliases]),
            fuzzy_score: Number(row.fuzzy_score || 0),
        }))
        .map((row) => ({ ...row, score: Math.max(row.score, row.fuzzy_score) }))
        .filter((row) => row.score > 0.25)
        .sort((a, b) => b.score - a.score || Number(a.display_order || a.id) - Number(b.display_order || b.id))
        .slice(0, limit);
}

// status 'ambiguous' kèm near: true khi không ai khớp đúng tên, chỉ có người gần giống (kể cả khi chỉ có một người).
async function resolvePerson({ clanId, names, limit = 5 }) {
    const rawNames = Array.isArray(names) ? names : [names];
    const uniqueNames = [...new Set(rawNames.map((item) => cleanHumanName(item)).filter(Boolean))];
    const all = [];
    const seen = new Set();
    // Đồ thị đã cache và lọc quyền. Thành viên thường mà không tải được thì không xác minh được ai bị ẩn: không trả ai.
    const isPublic = relationshipEngine.currentTier() === 'public';
    const graph = uniqueNames.length && clanId ? await relationshipEngine.loadClanGraph(clanId).catch(() => null) : null;
    if (isPublic && !graph) return { status: 'not_found', candidates: [] };
    const clanPeople = graph ? [...graph.people.values()] : [];

    for (const name of uniqueNames) {
        const rows = await searchPeopleByName({ clanId, name, limit, clanPeople });
        for (const row of rows) {
            if (seen.has(row.id)) continue;
            seen.add(row.id);
            all.push(row);
        }
    }

    all.sort((a, b) => b.score - a.score);
    // Người không có trên cây của người hỏi (chỉ có quan hệ nhạy cảm, tài khoản chưa duyệt, đã lưu trữ): bỏ khỏi kết quả tìm.
    if (graph) {
        for (let index = all.length - 1; index >= 0; index -= 1) {
            if (!graph.people.has(Number(all[index].id))) all.splice(index, 1);
        }
    }
    // Câu SQL tìm tên không lấy độ chính xác của ngày và ngày giỗ âm; thiếu chúng thì "mất năm 1950" bị hiểu là 01/01/1950.
    if (graph) all.forEach((row, index) => { all[index] = { ...graph.people.get(Number(row.id)), ...row }; });
    const fitting = all.filter((row) => uniqueNames.some((name) => fitsTypedName(name, allNamesOf(row))));
    if (!fitting.length) {
        const title = resolveYoungPersonTitle(rawNames, graph, (name) => findPersonByName(name, clanPeople), limit);
        if (title) return title;
        const near = nearMatchesOf(all, uniqueNames);
        return near.length ? { status: 'ambiguous', near: true, candidates: near } : { status: 'not_found', candidates: [] };
    }

    const [first] = fitting;
    // Ứng viên sát điểm người đứng đầu. Hai người cùng tên đầy đủ (cùng điểm 1.0) cũng phải hỏi lại, không chọn ngầm.
    const close = fitting.filter((row) => first.score - row.score < 0.08);
    const exactTies = close.filter((row) => row.score >= 0.98).length;
    // "Dượng Đoàn" là nam: bỏ người tên Đoàn là nữ trước khi hỏi lại. Không ai hợp danh xưng thì giữ nguyên danh sách.
    const titled = close.length > 1 ? close.filter((row) => fitsTitle(row, titleGenderOf(rawNames))) : [];
    if (titled.length === 1) return { status: 'resolved', person: titled[0], candidates: titled };
    if (close.length > 1 && (first.score < 0.98 || exactTies > 1)) {
        return { status: 'ambiguous', candidates: (titled.length ? titled : close).slice(0, limit) };
    }

    return { status: 'resolved', person: first, candidates: fitting.slice(0, limit) };
}

module.exports = {
    plainKey,
    cleanHumanName,
    findPersonByName,
    searchPeopleByName,
    resolvePerson,
    tableExists,
};
