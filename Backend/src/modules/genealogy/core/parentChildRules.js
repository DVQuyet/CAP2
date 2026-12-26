const {
    personBirth,
    personDeath,
    isDefinitelyBefore,
    isDefinitelyAfter,
    sameExactDay,
    ageRangeAt,
    todayDayNumber,
    formatDateForMessage,
} = require('./dates');
const { isBloodLink, isAdoptiveLink } = require('./kinshipGraph');
const { labelOf, dateSeverity } = require('./relationIssues');

const checkPerson = (collector, person) => {
    const birth = personBirth(person);
    const death = personDeath(person);
    const today = todayDayNumber(collector.now);
    if (birth && birth.start > today) {
        collector.add({
            code: 'BIRTH_DATE_IN_FUTURE',
            severity: 'error',
            personIds: [person.id],
            message: `Ngày sinh của ${labelOf(person)} không được lớn hơn ngày hiện tại.`,
        });
    }
    if (birth && death && isDefinitelyBefore(death, birth)) {
        collector.add({
            code: 'INVALID_LIFE_DATES',
            severity: dateSeverity(birth, death),
            personIds: [person.id],
            message: `Ngày mất của ${labelOf(person)} (${formatDateForMessage(death)}) trước ngày sinh (${formatDateForMessage(birth)}).`,
        });
    }
};

const checkParentAge = (collector, policy, family, child, childBirth, parent, parentId, parentBirth, isFather) => {
    const age = ageRangeAt(parentBirth, childBirth);
    if (age && age.max < policy.minParentAge) {
        collector.add({
            code: 'PARENT_TOO_YOUNG',
            severity: dateSeverity(childBirth, parentBirth),
            personIds: [child.id, parentId],
            familyId: family.id,
            message: `${labelOf(parent)} chưa đủ ${policy.minParentAge} tuổi khi ${labelOf(child)} ra đời.`,
        });
    } else if (age && age.max < policy.warnParentAge) {
        collector.add({
            code: 'PARENT_UNDER_AGE',
            severity: 'warning',
            personIds: [child.id, parentId],
            familyId: family.id,
            message: `${labelOf(parent)} dưới ${policy.warnParentAge} tuổi khi sinh ${labelOf(child)} (tảo hôn/ít tuổi). Hãy kiểm tra lại năm sinh.`,
        });
    }
    if (age && !isFather && age.min > policy.maxMotherAge) {
        collector.add({
            code: 'MOTHER_TOO_OLD',
            severity: 'warning',
            personIds: [child.id, parentId],
            familyId: family.id,
            message: `${labelOf(parent)} trên ${policy.maxMotherAge} tuổi khi sinh ${labelOf(child)}. Hãy kiểm tra lại năm sinh.`,
        });
    }
    if (age && isFather && age.min > policy.maxFatherAge) {
        collector.add({
            code: 'FATHER_TOO_OLD',
            severity: 'warning',
            personIds: [child.id, parentId],
            familyId: family.id,
            message: `${labelOf(parent)} trên ${policy.maxFatherAge} tuổi khi sinh ${labelOf(child)}. Hãy kiểm tra lại năm sinh.`,
        });
    }
};

const checkParentDates = (collector, graph, policy, link, child, family, parentIds) => {
    const childBirth = personBirth(child);
    for (const parentId of parentIds) {
        const parent = graph.person(parentId);
        const parentBirth = personBirth(parent);
        const parentDeath = personDeath(parent);
        const isFather = family.father_id === parentId;
        const role = isFather ? 'cha' : 'mẹ';

        if (isBloodLink(link)) {
            if (sameExactDay(childBirth, parentBirth)) {
                collector.add({
                    code: 'PARENT_CHILD_SAME_BIRTH_DATE',
                    severity: 'error',
                    personIds: [child.id, parentId],
                    familyId: family.id,
                    message: `${labelOf(parent)} và con ${labelOf(child)} không thể có cùng ngày sinh.`,
                });
                continue;
            }
            if (isDefinitelyBefore(childBirth, parentBirth)) {
                collector.add({
                    code: 'PARENT_BORN_AFTER_CHILD',
                    severity: dateSeverity(childBirth, parentBirth),
                    personIds: [child.id, parentId],
                    familyId: family.id,
                    message: `${labelOf(child)} sinh (${formatDateForMessage(childBirth)}) trước ${role} ${labelOf(parent)} (${formatDateForMessage(parentBirth)}).`,
                });
                continue;
            }
            checkParentAge(collector, policy, family, child, childBirth, parent, parentId, parentBirth, isFather);
            if (!isFather && isDefinitelyAfter(childBirth, parentDeath)) {
                collector.add({
                    code: 'BORN_AFTER_MOTHER_DEATH',
                    severity: dateSeverity(childBirth, parentDeath),
                    personIds: [child.id, parentId],
                    familyId: family.id,
                    message: `${labelOf(child)} sinh (${formatDateForMessage(childBirth)}) sau khi mẹ ${labelOf(parent)} mất (${formatDateForMessage(parentDeath)}).`,
                });
            }
            if (isFather && isDefinitelyAfter(childBirth, parentDeath, policy.posthumousBirthDays)) {
                collector.add({
                    code: 'BORN_LONG_AFTER_FATHER_DEATH',
                    severity: dateSeverity(childBirth, parentDeath),
                    personIds: [child.id, parentId],
                    familyId: family.id,
                    message: `${labelOf(child)} sinh quá ${policy.posthumousBirthDays} ngày sau khi cha ${labelOf(parent)} mất.`,
                });
            }
        } else if (isAdoptiveLink(link) && isDefinitelyBefore(childBirth, parentBirth)) {
            collector.add({
                code: 'ADOPTIVE_PARENT_YOUNGER',
                severity: 'warning',
                personIds: [child.id, parentId],
                familyId: family.id,
                message: `${role === 'cha' ? 'Cha' : 'Mẹ'} nuôi ${labelOf(parent)} sinh sau con nuôi ${labelOf(child)}.`,
            });
        }
    }
};

const checkChildLink = (collector, link) => {
    const { graph, policy } = collector;
    const child = graph.person(link.personId);
    const family = graph.family(link.familyId);
    if (!child || !family) return;
    const parentIds = graph.parentIdsOfFamily(family);

    if (parentIds.includes(child.id)) {
        collector.add({
            code: 'SELF_PARENT',
            severity: 'error',
            personIds: [child.id],
            familyId: family.id,
            message: `${labelOf(child)} không thể là cha/mẹ của chính mình.`,
        });
        return;
    }

    for (const parentId of parentIds) {
        if (graph.isAncestor(child.id, parentId, 'any')) {
            collector.add({
                code: 'ANCESTOR_LOOP',
                severity: 'error',
                personIds: [child.id, parentId],
                familyId: family.id,
                message: `Không thể tạo vòng lặp tổ tiên - con cháu: ${labelOf(graph.person(parentId))} đang là con cháu của ${labelOf(child)}.`,
            });
        }
    }

    const biologicalLinks = graph.parentLinks(child.id).filter((item) => item.childType === 'biological');
    if (biologicalLinks.length > 1) {
        collector.add({
            code: 'MULTIPLE_BIOLOGICAL_PARENTS',
            severity: 'error',
            personIds: [child.id],
            message: `${labelOf(child)} chỉ có thể có một cặp cha mẹ ruột. Với cha mẹ nuôi, con thừa tự hãy chọn đúng loại quan hệ.`,
        });
    }

    checkParentDates(collector, graph, policy, link, child, family, parentIds);
};

module.exports = { checkPerson, checkChildLink };
