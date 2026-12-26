// Bổ sung cho câu trả lời có đường quan hệ (relationshipPath + pathNodes), dùng chung cho mọi handler:
//   pathPeople     [{ id, name }] đúng thứ tự từ người hỏi tới người được hỏi, để giao diện hiện tên và mở trên cây
//   kinshipReason  câu ngắn "Gọi là chú vì ..." (kinshipReason.js), không có thì bỏ qua
// Tên lấy từ đồ thị theo quyền người hỏi: ai không có trong đồ thị hoặc bị ẩn thì chỉ ghi "một người thân", không kèm id.
// Không có thông tin liên hệ.
const relationshipEngine = require('./relationshipEngine');
const { canViewPerson } = require('./permissionAwareResponseService');
const { kinshipReason } = require('./kinshipReason');

const HIDDEN_PERSON = { id: null, name: 'một người thân' };

function pathDetails(pathNodes, { graph, viewer, viewerId }) {
    const people = pathNodes.map((id) => graph.people.get(Number(id)) || null);
    const visible = people.map((person) => canViewPerson(person, viewer));
    const reason = visible.every(Boolean) ? kinshipReason({ graph, pathNodes, viewerId }) : null;
    return {
        pathNodes: pathNodes.map((id, index) => (visible[index] ? id : null)),
        pathPeople: people.map((person, index) => (visible[index] ? { id: Number(person.id), name: relationshipEngine.personName(person) } : HIDDEN_PERSON)),
        ...(reason ? { kinshipReason: reason } : {}),
    };
}

async function withPathDetails(payload, { clanId, viewer, viewerId }) {
    if (!payload?.success || !payload.relationshipPath?.length || !payload.pathNodes?.length) return payload;
    const graph = await relationshipEngine.loadClanGraph(clanId).catch(() => null);
    if (!graph) return payload;
    const { kinshipReason: reason, ...details } = pathDetails(payload.pathNodes, { graph, viewer, viewerId });
    // Câu trả lời đã nói lý do (kinshipWhyHandler.js) thì không lặp lại trên thẻ.
    return { ...payload, ...details, ...(reason && !String(payload.answer).includes(reason) ? { kinshipReason: reason } : {}) };
}

module.exports = { pathDetails, withPathDetails };
