// Nhãn cạnh của đồ thị quan hệ (cha/mẹ, con, anh chị em, con nuôi, con riêng) và chiều ngược lại. Hàm thuần, không đọc DB.
const { MALE, FEMALE } = require('../vietnameseKinshipRules');

// Con nuôi, con thừa tự, con nuôi dưỡng đều là quan hệ "nuôi" trong đồ thị hỏi đáp.
const ADOPTIVE_TYPES = new Set(['adopted', 'heir', 'foster']);
const BLOOD_TYPES = new Set(['biological', 'unknown', '']);
const normalizeChildTypeForEdges = (value) => {
    const type = String(value || 'biological').toLowerCase();
    if (ADOPTIVE_TYPES.has(type)) return 'adopted';
    if (type === 'step') return 'step';
    return 'biological';
};

function toPositiveId(value) {
    const id = Number(value);
    return Number.isFinite(id) && id > 0 ? id : null;
}

function personName(person) {
    if (!person) return null;
    const display = String(person.display_name || '').trim();
    if (display) return display;
    const parts = [person.surname, person.middle_name, person.first_name]
        .map((part) => String(part || '').trim())
        .filter(Boolean);
    return parts.join(' ') || `Thành viên #${person.id}`;
}

function dateTime(value) {
    if (!value) return null;
    const time = value instanceof Date ? value.getTime() : Date.parse(value);
    return Number.isFinite(time) ? time : null;
}

// orderComparison: > 0 khi người được gọi lớn hơn, < 0 khi nhỏ hơn, null khi gia phả chưa đủ dữ liệu thứ bậc.
function siblingEdgeLabel(fromPerson, toPerson, orderComparison) {
    if (orderComparison === null) return 'sibling';
    const older = orderComparison > 0;
    const gender = Number(toPerson?.gender);
    if (gender === MALE) return older ? 'older_brother' : 'younger_brother';
    if (gender === FEMALE) return older ? 'older_sister' : 'younger_sister';
    return older ? 'older_sibling' : 'younger_sibling';
}

function childEdgeLabel(childPerson) {
    const gender = Number(childPerson?.gender);
    if (gender === MALE) return 'son';
    if (gender === FEMALE) return 'daughter';
    return 'child';
}

function typedChildEdgeLabel(childPerson, childType) {
    const type = normalizeChildTypeForEdges(childType);
    const gender = Number(childPerson?.gender);
    if (type === 'adopted') {
        if (gender === MALE) return 'adopted_son';
        if (gender === FEMALE) return 'adopted_daughter';
        return 'adopted_child';
    }
    if (type === 'step') {
        if (gender === MALE) return 'step_son';
        if (gender === FEMALE) return 'step_daughter';
        return 'step_child';
    }
    return childEdgeLabel(childPerson);
}

function parentEdgeLabel(parentRole, childType) {
    const type = normalizeChildTypeForEdges(childType);
    if (type === 'adopted') return 'adopted_parent';
    if (type === 'step') return parentRole === 'mother' ? 'step_mother' : 'step_father';
    return parentRole;
}

// Vai của người đứng đầu cạnh con: theo giới tính; hồ sơ thiếu giới tính thì theo father_id/mother_id của gia đình trên cạnh.
function parentRole(person, family) {
    const gender = Number(person?.gender);
    if (gender === MALE) return 'father';
    if (gender === FEMALE) return 'mother';
    if (family && Number(family.father_id) === Number(person?.id)) return 'father';
    if (family && Number(family.mother_id) === Number(person?.id)) return 'mother';
    return 'parent';
}

function reverseEdgeType(edgeType, fromPerson, toPerson, family) {
    if (edgeType === 'father' || edgeType === 'mother' || edgeType === 'adopted_parent') {
        return typedChildEdgeLabel(fromPerson, edgeType === 'adopted_parent' ? 'adopted' : 'biological');
    }
    if (edgeType === 'step_father' || edgeType === 'step_mother') {
        return typedChildEdgeLabel(fromPerson, 'step');
    }
    // Cạnh con đảo lại phải giữ loại liên kết: con nuôi -> cha/mẹ nuôi, con riêng -> cha dượng/mẹ kế.
    const childEdge = /^(adopted_|step_)?(son|daughter|child)$/.exec(edgeType);
    if (childEdge) {
        const role = parentRole(fromPerson, family);
        if (childEdge[1] === 'adopted_') return 'adopted_parent';
        if (childEdge[1] === 'step_') return role === 'mother' ? 'step_mother' : 'step_father';
        return role;
    }
    if (edgeType === 'older_brother' || edgeType === 'older_sister') {
        if (Number(fromPerson?.gender) === MALE) return 'younger_brother';
        if (Number(fromPerson?.gender) === FEMALE) return 'younger_sister';
        return 'younger_sibling';
    }
    if (edgeType === 'younger_brother' || edgeType === 'younger_sister') {
        if (Number(fromPerson?.gender) === MALE) return 'older_brother';
        if (Number(fromPerson?.gender) === FEMALE) return 'older_sister';
        return 'older_sibling';
    }
    if (edgeType === 'older_sibling') return 'younger_sibling';
    if (edgeType === 'younger_sibling') return 'older_sibling';
    return edgeType;
}

function reversePath(path, graph, sourceId, targetId, edges = []) {
    if (!Array.isArray(path) || !path.length) return [];
    const reversed = [];
    for (let i = path.length - 1; i >= 0; i -= 1) {
        const edge = edges[i];
        const fromPerson = edge ? graph.people.get(Number(edge.from)) : graph.people.get(Number(targetId));
        const toPerson = edge ? graph.people.get(Number(edge.to)) : graph.people.get(Number(sourceId));
        reversed.push(reverseEdgeType(path[i], fromPerson, toPerson, edge?.familyId ? graph.families.get(Number(edge.familyId)) : null));
    }
    return reversed;
}

module.exports = {
    BLOOD_TYPES,
    toPositiveId,
    personName,
    dateTime,
    siblingEdgeLabel,
    typedChildEdgeLabel,
    parentEdgeLabel,
    reversePath,
};
