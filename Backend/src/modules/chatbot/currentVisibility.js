// Quyền xem có thể đổi giữa hai lượt hỏi (quan hệ chuyển sang "chỉ quản lý thấy", người hỏi thôi làm quản lý, hồ sơ bị ẩn).
// Những gì giữ lại từ lượt trước (câu chờ chọn, người vừa nhắc) phải so lại với đồ thị theo quyền HIỆN TẠI trước khi dùng.
const relationshipEngine = require('./relationshipEngine');

const currentGraph = (clanId) => relationshipEngine.loadClanGraph(clanId).catch(() => null);

// Dấu của phần đang bị ẩn: chỉ đổi khi quyền đổi, không đổi khi cây được sửa bình thường.
function viewKeyOf(graph) {
    if (!graph) return null;
    if (graph.tier !== 'public') return 'all';
    const hidden = (graph.source?.families || []).filter((family) => String(family.visibility || 'public') === 'managers');
    return `public:${hidden.map((family) => Number(family.id)).sort((a, b) => a - b).join(',')}`;
}

const viewKey = async (clanId) => viewKeyOf(await currentGraph(clanId));

// Câu chờ còn dùng được: quyền như lúc hỏi và mọi người trong danh sách vẫn thấy được.
// Lựa chọn của câu hỏi cách gọi ("bà cố" hay "bà cô") mang số thứ tự chứ không mang id người.
async function pendingAllowed(turn, pending) {
    if (!turn?.viewKey) return true; // gọi ngoài một lượt hỏi (test từng hàm)
    const graph = await currentGraph(turn.clanId);
    if (!graph) return false;
    if (pending.viewKey && pending.viewKey !== viewKeyOf(graph)) return false;
    return pending.kind === 'ambiguous_term' || (pending.options || pending.candidates || []).every((item) => graph.people.has(Number(item.id)));
}

const remembered = (memory) => [memory.lastSubject, ...(memory.lastList?.people || []), ...(memory.lastAnswerPeople || []), ...(memory.earlierPeople || [])].filter((person) => person?.id);

// Người đã nhắc ở lượt trước: bỏ người nay không thấy được. Câu trước hỏi về người đó thì quên luôn câu trước.
async function visibleMemory(memory, { clanId, currentMemberId }) {
    if (!memory || !remembered(memory).length) return memory;
    const graph = await currentGraph(clanId);
    if (!graph) return { ...memory, lastQuestion: null, lastFocusText: null, lastSubject: null, lastList: null, lastAnswerPeople: [], earlierPeople: [] };
    const seen = (person) => !person?.id || graph.people.has(Number(person.id)) || Number(person.id) === Number(currentMemberId);
    if (remembered(memory).every(seen)) return memory;
    const subjectHidden = !seen(memory.lastSubject);
    return {
        ...memory,
        ...(subjectHidden ? { lastSubject: null, lastQuestion: null, lastFocusText: null } : {}),
        lastList: (memory.lastList?.people || []).every(seen) ? memory.lastList : null,
        lastAnswerPeople: (memory.lastAnswerPeople || []).filter(seen),
        earlierPeople: (memory.earlierPeople || []).filter(seen),
    };
}

module.exports = { viewKey, pendingAllowed, visibleMemory };
