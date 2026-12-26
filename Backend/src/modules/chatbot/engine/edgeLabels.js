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

function compareSiblingOrder(a, b) {
    const birthA = dateTime(a.person?.birth_date);
    const birthB = dateTime(b.person?.birth_date);
    if (birthA !== null && birthB !== null && birthA !== birthB) return birthA - birthB;

    const sortA = Number(a.child?.sort_order);
    const sortB = Number(b.child?.sort_order);
    if (Number.isFinite(sortA) && Number.isFinite(sortB) && sortA !== sortB) return sortA - sortB;

    const displayA = Number(a.person?.display_order);
    const displayB = Number(b.person?.display_order);
    if (Number.isFinite(displayA) && Number.isFinite(displayB) && displayA !== displayB) return displayA - displayB;

    return Number(a.person?.id || 0) - Number(b.person?.id || 0);
}

function siblingEdgeLabel(fromPerson, toPerson, orderComparison) {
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

function reverseEdgeType(edgeType, fromPerson, toPerson) {
    if (edgeType === 'father' || edgeType === 'mother' || edgeType === 'adopted_parent') {
        return typedChildEdgeLabel(fromPerson, edgeType === 'adopted_parent' ? 'adopted' : 'biological');
    }
    if (edgeType === 'step_father' || edgeType === 'step_mother') {
        return typedChildEdgeLabel(fromPerson, 'step');
    }
    if (
        edgeType === 'son' ||
        edgeType === 'daughter' ||
        edgeType === 'child' ||
        edgeType === 'adopted_son' ||
        edgeType === 'adopted_daughter' ||
        edgeType === 'adopted_child' ||
        edgeType === 'step_son' ||
        edgeType === 'step_daughter' ||
        edgeType === 'step_child'
    ) {
        if (Number(fromPerson?.gender) === MALE) return 'father';
        if (Number(fromPerson?.gender) === FEMALE) return 'mother';
        return 'parent';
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
        reversed.push(reverseEdgeType(path[i], fromPerson, toPerson));
    }
    return reversed;
}

module.exports = {
    BLOOD_TYPES,
    toPositiveId,
    personName,
    dateTime,
    compareSiblingOrder,
    siblingEdgeLabel,
    typedChildEdgeLabel,
    parentEdgeLabel,
    reversePath,
};
