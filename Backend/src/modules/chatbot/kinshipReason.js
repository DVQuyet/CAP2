// Vì sao gọi như vậy: "Gọi là thím vì Đỗ Thị Hóa là vợ của Trần Văn Nam (chú của bạn)." Hàm thuần trên đồ thị của người hỏi
// (graph của relationshipEngine.loadClanGraph, đã lọc theo quyền). Chỉ nói lại quan hệ đồ thị đã kết luận, không tự suy ra quan hệ mới.
const { describeKinship } = require('../genealogy/core');
const { personName } = require('./relationshipEngine');

// Bác/chú, anh/chị/em họ được chọn theo thứ bậc của hai nhánh, không theo tuổi của hai người.
const BY_BRANCH = /^(?:anh|chị|em|bác|chú)(?: .*)? họ$/u;

const isPlainTerm = (label) => Boolean(label) && !label.includes(' của ');

function branchNote({ graph, kinship, previousId }) {
    if (!kinship.seniority || !BY_BRANCH.test(kinship.label)) return '';
    if (Number(kinship.branchTargetId) === previousId) return '; họ hàng xưng hô theo nhánh trên dưới, không theo tuổi';
    const branches = [kinship.branchTargetId, kinship.branchSourceId].map((id) => personName(graph.people.get(Number(id))));
    if (!branches.every(Boolean)) return '';
    const [younger, older] = kinship.seniority === 'junior' ? branches : [...branches].reverse();
    return `; xét theo nhánh thì ${younger} là em của ${older}, không tính theo tuổi`;
}

// pathNodes: id từng người từ người hỏi (hoặc người được so) tới người được hỏi. viewerId: người đang hỏi, để nói "bạn".
// Trả null khi quan hệ trực tiếp (cha, vợ, con...) hoặc không có một cách gọi gọn để giải thích.
function kinshipReason({ graph, pathNodes, viewerId = null }) {
    if (!graph?.kinship || !Array.isArray(pathNodes) || pathNodes.length < 3) return null;
    const relationOf = (fromId, toId) => describeKinship(graph.kinship, fromId, toId, { region: graph.region });
    const sourceId = Number(pathNodes[0]);
    const targetId = Number(pathNodes[pathNodes.length - 1]);
    const kinship = relationOf(sourceId, targetId);
    if (!isPlainTerm(kinship?.label)) return null;

    // Dâu rể: giải thích qua người họ hàng đã cưới, dù đường ngắn nhất đi qua con của họ.
    const previousId = Number(kinship.viaPersonId || pathNodes[pathNodes.length - 2]);
    const previous = graph.people.get(previousId);
    const toPrevious = relationOf(sourceId, previousId)?.label;
    const lastStep = relationOf(previousId, targetId)?.label;
    if (!previous || !graph.people.has(targetId) || !isPlainTerm(toPrevious) || !isPlainTerm(lastStep)) return null;

    const callOf = (id) => (Number(viewerId) === id ? 'bạn' : personName(graph.people.get(id)));
    return `Gọi là ${kinship.label} vì ${callOf(targetId)} là ${lastStep} của ${callOf(previousId)} (${toPrevious} của ${callOf(sourceId)})`
        + `${branchNote({ graph, kinship, previousId })}.`;
}

module.exports = { kinshipReason };
