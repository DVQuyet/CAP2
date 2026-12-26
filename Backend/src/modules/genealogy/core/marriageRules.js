const {
    parseHistoricalDate,
    personBirth,
    personDeath,
    isDefinitelyBefore,
    isDefinitelyAfter,
    lifeStatus,
    formatDateForMessage,
} = require('./dates');
const { MALE, FEMALE } = require('./kinshipGraph');
const { labelOf, dateSeverity } = require('./relationIssues');

const familyDates = (family) => ({
    marriage: parseHistoricalDate(family?.marriage_date, family?.marriage_date_precision),
    ended: parseHistoricalDate(family?.ended_at, family?.ended_at_precision),
});

// Khoảng thời gian của một cuộc hôn nhân: [ngày cưới, ngày kết thúc / ngày một người mất].
// end = Infinity nghĩa là còn đang chung sống (cả hai còn sống); endKnown = false khi không biết lúc kết thúc.
const unionInterval = (graph, family, now = new Date()) => {
    const { marriage, ended } = familyDates(family);
    const start = marriage ? marriage.start : -Infinity;
    let end = Infinity;
    let endKnown = true;
    if (ended) {
        end = ended.end;
    } else if (family.relationship_status !== 'active') {
        endKnown = false;
    } else {
        for (const id of [family.father_id, family.mother_id]) {
            const person = graph.person(id);
            const death = personDeath(person);
            if (death) end = Math.min(end, death.end);
            else if (person && lifeStatus(person, now) !== 'living') endKnown = false;
        }
    }
    return { start, end, endKnown, marriage };
};

// Chỉ coi là trùng thời gian khi chắc chắn: cả hai đang tiếp diễn, hoặc lần cưới sau (đã biết ngày) xảy ra trước khi lần kia kết thúc.
const definitelyOverlap = (a, b) => {
    if (!a.endKnown || !b.endKnown) return false;
    if (a.end === Infinity && b.end === Infinity) return true;
    const laterStart = Math.max(a.start, b.start);
    if (!Number.isFinite(laterStart)) return false;
    return laterStart < Math.min(a.end, b.end);
};

// Chắc chắn không trùng: một cuộc kết thúc (đã biết lúc nào) trước khi cuộc kia bắt đầu (đã biết ngày).
const definitelySeparate = (a, b) => (
    (a.endKnown && Number.isFinite(b.start) && a.end < b.start)
    || (b.endKnown && Number.isFinite(a.start) && b.end < a.start)
);

const checkConcurrentUnions = (collector, family) => {
    const { graph } = collector;
    if (!family.father_id || !family.mother_id) return;
    const current = unionInterval(graph, family, collector.now);
    for (const personId of [family.father_id, family.mother_id]) {
        for (const other of graph.unionsOf(personId)) {
            if (other.id === family.id) continue;
            const otherSpouse = graph.spouseIdInFamily(other, personId);
            if (!otherSpouse) continue;
            const otherInterval = unionInterval(graph, other, collector.now);
            // Vợ lẽ/thiếp theo định nghĩa là song song với vợ cả, trừ khi biết chắc hai cuộc tách rời.
            const concubinage = family.union_type === 'concubine' || other.union_type === 'concubine';
            const overlapping = definitelyOverlap(current, otherInterval)
                || (concubinage && !definitelySeparate(current, otherInterval));
            if (!overlapping) continue;
            const person = graph.person(personId);
            const later = current.start >= otherInterval.start ? current : otherInterval;
            const role = person?.gender === FEMALE ? 'chồng' : 'vợ';
            const unionTypes = new Set([family.union_type, other.union_type]);
            collector.add({
                code: 'CONCURRENT_UNIONS',
                severity: 'legal',
                personIds: [personId, family.father_id === personId ? family.mother_id : family.father_id, otherSpouse],
                familyId: family.id,
                eventDate: later.marriage || null,
                sensitiveAllowed: unionTypes.has('concubine') || unionTypes.has('cohabitation'),
                message: `${labelOf(person)} có nhiều ${role} cùng thời điểm (${labelOf(graph.person(otherSpouse))} và ${labelOf(graph.person(graph.spouseIdInFamily(family, personId)))}).`,
            });
        }
    }
};

const checkMarriageDates = (collector, family, father, mother, marriage, ended) => {
    if (marriage && ended && isDefinitelyBefore(ended, marriage)) {
        collector.add({
            code: 'UNION_ENDED_BEFORE_START',
            severity: dateSeverity(marriage, ended),
            personIds: [family.father_id, family.mother_id],
            familyId: family.id,
            message: `Ngày kết thúc hôn nhân (${formatDateForMessage(ended)}) trước ngày cưới (${formatDateForMessage(marriage)}).`,
        });
    }
    for (const spouse of [father, mother].filter(Boolean)) {
        const birth = personBirth(spouse);
        const death = personDeath(spouse);
        if (marriage && birth && isDefinitelyBefore(marriage, birth)) {
            collector.add({
                code: 'MARRIAGE_BEFORE_BIRTH',
                severity: dateSeverity(marriage, birth),
                personIds: [spouse.id],
                familyId: family.id,
                message: `Ngày cưới (${formatDateForMessage(marriage)}) trước ngày sinh của ${labelOf(spouse)}.`,
            });
        }
        if (marriage && death && isDefinitelyAfter(marriage, death)) {
            collector.add({
                code: 'MARRIAGE_AFTER_DEATH',
                severity: 'warning',
                personIds: [spouse.id],
                familyId: family.id,
                message: `Ngày cưới (${formatDateForMessage(marriage)}) sau khi ${labelOf(spouse)} đã mất. Chỉ lưu nếu đây là hôn lễ sau khi mất theo tục lệ.`,
            });
        }
    }
};

const checkBloodRelationship = (collector, graph, policy, family, father, mother, pair, marriage) => {
    if (graph.isAncestor(father.id, mother.id, 'blood') || graph.isAncestor(mother.id, father.id, 'blood')) {
        collector.add({
            code: 'MARRIAGE_DIRECT_LINE',
            severity: 'legal',
            personIds: pair,
            familyId: family.id,
            eventDate: marriage,
            message: `${labelOf(father)} và ${labelOf(mother)} cùng dòng máu trực hệ (tổ tiên - con cháu).`,
        });
    } else {
        const common = graph.nearestCommonAncestors(father.id, mother.id, { kind: 'blood', maxDepth: Math.max(policy.sameAncestorWarnGenerations, policy.legalKinshipGenerations) + 1 });
        const nearest = common[0];
        if (nearest) {
            const deeper = Math.max(nearest.depthA, nearest.depthB);
            if (deeper <= policy.legalKinshipGenerations - 1) {
                const detail = nearest.depthA === 1 && nearest.depthB === 1
                    ? 'anh chị em ruột/cùng cha/cùng mẹ'
                    : 'người có họ trong phạm vi ba đời';
                collector.add({
                    code: 'MARRIAGE_WITHIN_THREE_GENERATIONS',
                    severity: 'legal',
                    personIds: pair,
                    familyId: family.id,
                    eventDate: marriage,
                    message: `${labelOf(father)} và ${labelOf(mother)} là ${detail} (chung tổ tiên ${labelOf(graph.person(nearest.ancestorId))}).`,
                });
            } else if (policy.sameAncestorWarnGenerations > 0 && deeper <= policy.sameAncestorWarnGenerations - 1) {
                collector.add({
                    code: 'MARRIAGE_SAME_ANCESTOR',
                    severity: 'notice',
                    personIds: pair,
                    familyId: family.id,
                    message: `${labelOf(father)} và ${labelOf(mother)} có chung tổ tiên ${labelOf(graph.person(nearest.ancestorId))} trong vòng ${deeper + 1} đời (phong tục thường tránh).`,
                });
            }
        }
    }
};

const checkOtherFamilyTies = (collector, graph, family, father, mother, pair, marriage) => {
    const adoptiveParentsOfFather = graph.parentIds(father.id, 'adoptive');
    const adoptiveParentsOfMother = graph.parentIds(mother.id, 'adoptive');
    if (adoptiveParentsOfFather.includes(mother.id) || adoptiveParentsOfMother.includes(father.id)) {
        collector.add({
            code: 'MARRIAGE_ADOPTIVE_PARENT',
            severity: 'legal',
            personIds: pair,
            familyId: family.id,
            eventDate: marriage,
            message: `${labelOf(father)} và ${labelOf(mother)} là cha/mẹ nuôi và con nuôi.`,
        });
    }

    for (const [a, b] of [[father, mother], [mother, father]]) {
        const otherSpousesOfB = graph.spouseIds(b.id).filter((id) => id !== a.id);
        if (otherSpousesOfB.some((spouseId) => graph.parentIds(spouseId, 'kin').includes(a.id))) {
            collector.add({
                code: 'MARRIAGE_PARENT_IN_LAW',
                severity: 'legal',
                personIds: pair,
                familyId: family.id,
                eventDate: marriage,
                message: `${labelOf(a)} là cha/mẹ của người từng là vợ/chồng của ${labelOf(b)} (cha chồng - con dâu, mẹ vợ - con rể).`,
            });
        }
        const parentsOfB = graph.parentIds(b.id, 'any');
        const stepParent = parentsOfB.some((parentId) => parentId !== a.id && graph.spouseIds(parentId).includes(a.id));
        if (stepParent && !parentsOfB.includes(a.id)) {
            collector.add({
                code: 'MARRIAGE_STEP_PARENT',
                severity: 'legal',
                personIds: pair,
                familyId: family.id,
                eventDate: marriage,
                message: `${labelOf(a)} là vợ/chồng của cha/mẹ ${labelOf(b)} (cha dượng/mẹ kế - con riêng).`,
            });
        }
    }
};

const checkFamily = (collector, family) => {
    const { graph, policy } = collector;
    const father = graph.person(family.father_id);
    const mother = graph.person(family.mother_id);

    if (family.father_id && family.father_id === family.mother_id) {
        collector.add({
            code: 'SAME_PERSON_AS_SPOUSE',
            severity: 'error',
            personIds: [family.father_id],
            familyId: family.id,
            message: 'Cha và mẹ (vợ và chồng) không thể là cùng một người.',
        });
        return;
    }

    if (father && mother && father.gender && mother.gender && father.gender === mother.gender) {
        collector.add({
            code: 'SAME_GENDER_SPOUSE',
            severity: 'error',
            personIds: [father.id, mother.id],
            familyId: family.id,
            message: `Không thể tạo quan hệ vợ/chồng cùng giới giữa ${labelOf(father)} và ${labelOf(mother)}.`,
        });
    } else {
        if (father?.gender === FEMALE) {
            collector.add({
                code: 'FEMALE_AS_HUSBAND',
                severity: 'error',
                personIds: [father.id],
                familyId: family.id,
                message: `${labelOf(father)} là nữ nên không thể ở vai trò chồng/cha.`,
            });
        }
        if (mother?.gender === MALE) {
            collector.add({
                code: 'MALE_AS_WIFE',
                severity: 'error',
                personIds: [mother.id],
                familyId: family.id,
                message: `${labelOf(mother)} là nam nên không thể ở vai trò vợ/mẹ.`,
            });
        }
    }

    for (const other of graph.families.values()) {
        if (other.id === family.id) continue;
        if ((other.father_id === family.father_id && other.mother_id === family.mother_id) || (other.father_id === family.mother_id && other.mother_id === family.father_id)) {
            collector.add({
                code: 'DUPLICATE_SPOUSE_FAMILY',
                severity: 'error',
                personIds: [family.father_id, family.mother_id],
                familyId: family.id,
                message: 'Cặp vợ chồng này đã có một gia đình. Nếu ly hôn rồi tái hợp, hãy cập nhật trạng thái của gia đình cũ.',
            });
            break;
        }
    }

    const { marriage, ended } = familyDates(family);
    checkMarriageDates(collector, family, father, mother, marriage, ended);

    if (!father || !mother) return;
    const pair = [father.id, mother.id];

    checkBloodRelationship(collector, graph, policy, family, father, mother, pair, marriage);
    checkOtherFamilyTies(collector, graph, family, father, mother, pair, marriage);

    checkConcurrentUnions(collector, family);
};

const checkSpouseGenerations = (collector, family, generations) => {
    const { graph } = collector;
    if (!family.father_id || !family.mother_id) return;
    const fatherHasParents = graph.parentLinks(family.father_id).length > 0;
    const motherHasParents = graph.parentLinks(family.mother_id).length > 0;
    if (!fatherHasParents || !motherHasParents) return;
    const genFather = generations.get(family.father_id);
    const genMother = generations.get(family.mother_id);
    if (genFather && genMother && genFather !== genMother) {
        collector.add({
            code: 'SPOUSE_DIFFERENT_GENERATION',
            severity: 'notice',
            personIds: [family.father_id, family.mother_id],
            familyId: family.id,
            message: `${labelOf(graph.person(family.father_id))} (đời ${genFather}) và ${labelOf(graph.person(family.mother_id))} (đời ${genMother}) khác đời trong gia phả.`,
        });
    }
};

module.exports = { checkFamily, checkSpouseGenerations, unionInterval };
