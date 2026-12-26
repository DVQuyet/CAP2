// Tin nhắn cũ có nhắc tới quan hệ mà NAY chỉ quản lý thấy (families.visibility đổi sang 'managers', hoặc người hỏi không còn
// là quản lý): khi đọc lại phải theo quyền hiện tại. Quy tắc ẩn không viết lại ở đây: so đồ thị đầy đủ với đồ thị công khai
// của relationshipEngine (applyFamilyVisibility), phần chênh là thứ đang bị ẩn.
const relationshipEngine = require('./relationshipEngine');
const { toNFC } = require('./text/vietnameseText');

const HIDDEN_ANSWER = 'Câu trả lời cũ này không còn hiển thị với quyền xem hiện tại của bạn. Bạn có thể hỏi lại.';
const HIDDEN_NAME = 'một người thân';

const fold = (text) => toNFC(String(text || '')).toLocaleLowerCase('vi').replace(/\s+/g, ' ');
const pairKey = (a, b) => [Number(a), Number(b)].sort((x, y) => x - y).join('-');

function neighbourPairs(graph, onlyFamilies) {
    const pairs = new Set();
    for (const [from, edges] of graph.adjacency) {
        for (const edge of edges) if (!onlyFamilies || onlyFamilies.has(Number(edge.familyId))) pairs.add(pairKey(from, edge.to));
    }
    return pairs;
}

// { ids, names, pairs } đang bị ẩn với thành viên thường, hoặc null khi dòng họ không ẩn quan hệ nào.
async function loadHidden(clanId) {
    const full = await relationshipEngine.loadClanGraph(clanId, { tier: 'all' });
    const families = new Set([...full.families.values()].filter((family) => family.visibility === 'managers').map((family) => Number(family.id)));
    if (!families.size) return null;
    const open = await relationshipEngine.loadClanGraph(clanId, { tier: 'public' });
    const people = [...full.people.values()].filter((person) => !open.people.has(Number(person.id)));
    const openNames = new Set([...open.people.values()].map((person) => fold(relationshipEngine.personName(person))));
    const openPairs = neighbourPairs(open);
    const nameById = (id) => fold(relationshipEngine.personName(full.people.get(id)));
    return {
        ids: new Set(people.map((person) => Number(person.id))),
        names: people.map((person) => fold(relationshipEngine.personName(person))).filter((name) => name.includes(' ') && !openNames.has(name)),
        // Hai người vẫn có trên cây nhưng dây nối giữa họ đã ẩn: câu nào nhắc cả hai thì ẩn.
        pairs: [...neighbourPairs(full, families)].filter((pair) => !openPairs.has(pair))
            .map((pair) => pair.split('-').map(Number).map((id) => ({ id, name: nameById(id) }))),
    };
}

// Mọi id người trong metadata đã lưu: personIds, pathNodes và các mục { id, name }.
function mentionedIds(value, found = new Set()) {
    if (Array.isArray(value)) value.forEach((item) => mentionedIds(item, found));
    else if (value && typeof value === 'object') {
        if (value.id && (value.name || value.display_name)) found.add(Number(value.id));
        for (const [key, nested] of Object.entries(value)) {
            if (['personIds', 'pathNodes'].includes(key) && Array.isArray(nested)) nested.forEach((id) => found.add(Number(id)));
            else mentionedIds(nested, found);
        }
    }
    return found;
}

function parseMetadata(metadata) {
    if (typeof metadata !== 'string') return metadata || null;
    try { return JSON.parse(metadata); } catch (_) { return null; }
}

// Tin không ghi vai (dựng lại trí nhớ) coi như câu trả lời để không bỏ sót.
const isAnswer = (row) => (row.role || row.sender || 'assistant') !== 'user';
const SAYS_YOU = /(?:^|[\s(])bạn(?:$|[\s.,)])/u;

function mentionsHidden(row, hidden, viewerId) {
    const metadata = parseMetadata(row.metadata);
    const text = fold(`${row.message || ''} ${metadata ? JSON.stringify(metadata) : ''}`);
    if (hidden.names.some((name) => text.includes(name))) return true;
    const ids = mentionedIds(metadata);
    if (SAYS_YOU.test(text)) ids.add(Number(viewerId)); // "vợ của bạn là ...": người hỏi là một đầu của quan hệ
    const mentioned = ({ id, name }) => ids.has(id) || (name && text.includes(name));
    return [...ids].some((id) => hidden.ids.has(id)) || (isAnswer(row) && hidden.pairs.some((pair) => pair.every(mentioned)));
}

function maskNames(text, names) {
    const source = toNFC(String(text || ''));
    return names.reduce((result, name) => result.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'), 'giu'), HIDDEN_NAME), source);
}

function hideRow(row, hidden, viewerId) {
    if (!mentionsHidden(row, hidden, viewerId)) return row;
    const metadata = Object.hasOwn(row, 'metadata') ? { metadata: null } : {};
    // Câu của chính người hỏi: giữ câu, chỉ che tên người đang bị ẩn.
    if (!isAnswer(row)) return { ...row, ...metadata, message: maskNames(row.message, hidden.names) };
    return { ...row, ...metadata, message: HIDDEN_ANSWER };
}

// canSeeSensitive: quyền HIỆN TẠI của người đọc. Không tải được đồ thị thì ném lỗi, không trả tin chưa lọc.
async function hideRestrictedRows(clanId, rows, canSeeSensitive, viewerId = null) {
    if (canSeeSensitive || !clanId || !rows.length) return rows;
    const hidden = await loadHidden(clanId);
    return hidden ? rows.map((row) => hideRow(row, hidden, viewerId)) : rows;
}

module.exports = { hideRestrictedRows, HIDDEN_ANSWER };
