// "X là con thứ mấy?", "X có phải con trưởng không?": vị trí của X trong số con của cha (không có cha thì mẹ),
// theo thứ tự gia phả (childOrder.orderedChildrenOf, như câu "con cả của X"). Chỉ dùng đồ thị của đúng dòng họ, đã lọc
// theo quyền người xem; không gọi LLM.
const relationshipEngine = require('./relationshipEngine');
const { orderedChildrenOf } = require('./childOrder');
const { needsCurrentPersonAnswer } = require('./dataIntentHandlers');

const parentOf = (graph, personId) => {
    const edges = graph.adjacency.get(Number(personId)) || [];
    const pick = (type) => edges.find((edge) => edge.type === type);
    const edge = pick('father') || pick('mother') || pick('adopted_parent');
    return edge ? graph.people.get(Number(edge.to)) || null : null;
};

// Hàm thuần: câu trả lời từ danh sách con đã sắp thứ tự. asked: 'first' | 'last' | null.
function describeChildOrder({ name, parentName, siblings, index, asked }) {
    const total = siblings.length;
    const position = index + 1;
    const note = position === 1 && total > 1 ? ' (con cả)' : position === total && total > 1 ? ' (con út)' : total === 1 ? ' (con một)' : '';
    const base = `${name} là con thứ ${position}${note} trong ${total} người con của ${parentName}`;
    const tail = ', theo thứ tự con và năm sinh ghi trong gia phả.';
    if (!asked) return `Theo dữ liệu gia phả hiện tại, ${base}${tail}`;
    const yes = asked === 'first' ? position === 1 : position === total;
    return `${yes ? 'Đúng' : 'Không'}. Theo dữ liệu gia phả hiện tại, ${base}${tail}`;
}

async function handleChildOrder({ res, resolveNamedPerson, clanId, currentMemberId, parsed }) {
    const intent = parsed.intent;
    const names = parsed.entities?.targetName || [];
    const self = names.length === 1 && names[0] === 'tôi';
    if (self && !currentMemberId) return { success: true, intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    const person = self
        ? await relationshipEngine.getPerson(currentMemberId, { clanId })
        : await resolveNamedPerson(res, clanId, intent, names, currentMemberId);
    if (!person) return null; // đã hỏi lại chọn người hoặc báo không tìm thấy qua res
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const name = self ? 'bạn' : relationshipEngine.personName(person);
    const parent = parentOf(graph, person.id);
    const siblings = parent ? orderedChildrenOf(graph, parent.id) : [];
    const index = siblings.findIndex((item) => Number(item.person.id) === Number(person.id));
    if (!parent || index < 0) {
        return { success: true, intent, answer: `Gia phả chưa ghi cha mẹ của ${name} nên tôi chưa biết thứ bậc.`, confidence: 0.4, people: [] };
    }
    return {
        success: true,
        intent,
        answer: describeChildOrder({ name, parentName: relationshipEngine.personName(parent), siblings, index, asked: parsed.entities?.asked }),
        confidence: parsed.confidence || 0.84,
        people: [{ id: person.id, name: relationshipEngine.personName(person) }],
    };
}

module.exports = { handleChildOrder, describeChildOrder };
