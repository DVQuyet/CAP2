// "Bên nội/ngoại tôi có những ai?" (L15): lọc người trên đồ thị gia phả theo nhánh cha (nội) hoặc mẹ (ngoại)
// của người hỏi và nhóm theo xưng hô (describeKinship). Không gọi LLM.
// Một người thuộc bên nội/ngoại khi tổ tiên chung với người hỏi ở từ đời ông bà trở lên và đường lên đi qua cha/mẹ
// (trường side của describeKinship), hoặc là vợ/chồng của một người như thế (thím, mợ, dượng...). Cha mẹ, anh chị em
// ruột và con cháu của chính người hỏi không tính vào "bên nội/ngoại".
// Đồ thị đã lọc theo quyền người xem (quan hệ nhạy cảm bị ẩn với thành viên thường); chỉ trả tên và xưng hô.
const relationshipEngine = require('./relationshipEngine');
const { describeKinship } = require('../genealogy/core');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');
const { capitalizeFirst, isoDate } = require('./chatbotFormat');

const MAX_DEPTH = 8; // số bước trên đồ thị, như findPeopleByKinshipTerm
const NAMES_PER_GROUP = 6;
const MAX_GROUPS = 12;
const MAX_PEOPLE_IDS = 60;
const SIDE_WORD = { paternal: 'nội', maternal: 'ngoại' };

function reachableFrom(graph, sourceId) {
    const depth = new Map([[sourceId, 0]]);
    const queue = [sourceId];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const id = queue[cursor];
        if (depth.get(id) >= MAX_DEPTH) continue;
        for (const edge of graph.adjacency.get(id) || []) {
            if (depth.has(edge.to)) continue;
            depth.set(edge.to, depth.get(id) + 1);
            queue.push(edge.to);
        }
    }
    depth.delete(sourceId);
    return [...depth.keys()];
}

// Bên của một người với người hỏi: 'paternal' | 'maternal' | null.
function sideOf(graph, meId, personId) {
    const describe = (id) => describeKinship(graph.kinship, meId, id, { region: graph.region, inLaw: false });
    const kin = describe(personId);
    if (!kin) return { kin: null, side: null };
    const blood = (rel) => (rel && rel.side && Number(rel.depthSource) >= 2 ? rel.side : null);
    if (kin.category === 'spouse_of_relative' && kin.viaPersonId) return { kin, side: blood(describe(kin.viaPersonId)) };
    return { kin, side: blood(kin) };
}

function collectSide(graph, meId, side) {
    const groups = new Map();
    for (const personId of reachableFrom(graph, meId)) {
        const person = graph.people.get(personId);
        const { kin, side: found } = person ? sideOf(graph, meId, personId) : {};
        if (!kin || found !== side) continue;
        const key = kin.label;
        if (!groups.has(key)) groups.set(key, { label: key, generation: Number(kin.relativeGeneration || 0), byMarriage: kin.category === 'spouse_of_relative', people: [] });
        groups.get(key).people.push(person);
    }
    const byBirth = (a, b) => (isoDate(a.birth_date) || '9999').localeCompare(isoDate(b.birth_date) || '9999') || a.id - b.id;
    return [...groups.values()]
        .map((group) => ({ ...group, people: group.people.sort(byBirth) }))
        // Đời trên trước; trong một đời, người trong họ trước dâu rể, rồi theo năm sinh người lớn nhất của nhóm.
        .sort((a, b) => a.generation - b.generation || Number(a.byMarriage) - Number(b.byMarriage) || byBirth(a.people[0], b.people[0]));
}

function groupLine(group) {
    const names = group.people.map((person) => relationshipEngine.personName(person));
    const shown = names.slice(0, NAMES_PER_GROUP).join(', ');
    const more = names.length > NAMES_PER_GROUP ? ` và ${names.length - NAMES_PER_GROUP} người khác` : '';
    return `- ${capitalizeFirst(group.label)} (${names.length}): ${shown}${more}`;
}

function parentOf(graph, meId, side) {
    const type = side === 'paternal' ? 'father' : 'mother';
    const edge = (graph.adjacency.get(meId) || []).find((item) => item.type === type);
    return edge ? graph.people.get(edge.to) || null : null;
}

function buildAnswer({ side, parent, groups, countOnly, ownerLabel = 'bạn' }) {
    const word = SIDE_WORD[side];
    const via = `phía ${side === 'paternal' ? 'cha' : 'mẹ'} ${relationshipEngine.personName(parent)}`;
    const total = groups.reduce((sum, group) => sum + group.people.length, 0);
    if (!total) return `Theo dữ liệu gia phả hiện tại, bên ${word} của ${ownerLabel} (${via}) chưa có ai khác được ghi nhận.`;
    const summary = groups.map((group) => `${group.people.length} ${group.label}`).join(', ');
    const head = `Theo dữ liệu gia phả, bên ${word} của ${ownerLabel} (${via}) có ${total} người`;
    if (countOnly) return `${head}: ${summary}.`;
    const lines = groups.slice(0, MAX_GROUPS).map(groupLine);
    const hidden = groups.slice(MAX_GROUPS);
    const rest = hidden.length
        ? `\nCòn ${hidden.reduce((sum, group) => sum + group.people.length, 0)} người khác: ${hidden.map((group) => `${group.people.length} ${group.label}`).join(', ')}; bạn hỏi riêng từng cách gọi (ví dụ "Chú họ tôi là ai?") để xem tên.`
        : '';
    return `${head}:\n${lines.join('\n')}${rest}`;
}

// Người gốc: người hỏi, hoặc người có tên ("bên ngoại của Trần Văn A"); null khi đã hỏi lại/báo không tìm thấy qua res.
async function rootPerson({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const names = parsed.entities?.personName;
    if (!names?.length) return { id: Number(currentMemberId), label: 'bạn' };
    const person = await resolveNamedPerson(res, clanId, parsed.intent, names, currentMemberId);
    return person ? { id: Number(person.id), label: relationshipEngine.personName(person) } : null;
}

async function handleFamilySide(ctx) {
    const { clanId, currentMemberId, parsed } = ctx;
    const intent = parsed.intent;
    const named = Boolean(parsed.entities?.personName?.length);
    if (!currentMemberId && !named) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    const side = parsed.entities?.side === 'maternal' ? 'maternal' : 'paternal';
    const root = await rootPerson(ctx);
    if (!root) return null;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const meId = root.id;
    const parent = graph.kinship && graph.people.has(meId) ? parentOf(graph, meId, side) : null;
    if (!parent) {
        const who = side === 'paternal' ? 'cha' : 'mẹ';
        return { success: true, intent, answer: `Gia phả chưa ghi ${who} của ${root.label} nên tôi chưa xác định được bên ${SIDE_WORD[side]}.`, confidence: 0.4, people: [] };
    }
    const groups = collectSide(graph, meId, side);
    const people = groups.flatMap((group) => group.people).slice(0, MAX_PEOPLE_IDS)
        .map((person) => ({ id: person.id, name: relationshipEngine.personName(person) }));
    return {
        success: true,
        intent,
        answer: buildAnswer({ side, parent, groups, countOnly: Boolean(parsed.entities?.countOnly), ownerLabel: root.label }),
        confidence: parsed.confidence || 0.84,
        people,
        familySide: { side, parentId: parent.id, groups: groups.map((group) => ({ label: group.label, count: group.people.length })) },
    };
}

module.exports = { handleFamilySide, collectSide, parentOf, sideOf, reachableFrom };
