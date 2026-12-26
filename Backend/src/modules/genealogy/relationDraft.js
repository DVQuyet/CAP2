// Bản nháp trong bộ nhớ. Việc nạp, đánh giá và ghi do relationCommand.service phụ trách.
const core = require('./core');
const { applyPersonFields, applyFamilyFields, newFamily } = require('./relationFields');
const toId = core.toId;

const cloneRows = (rows) => ({
    people: rows.people.map((row) => ({ ...row })),
    families: rows.families.map((row) => ({ ...row })),
    children: rows.children.map((row) => ({ ...row })),
});

class RelationError extends Error {
    constructor(result) {
        super(result?.message || 'Quan hệ gia phả không hợp lệ');
        this.relationResult = result;
        this.status = result?.requiresConfirmation ? 409 : 400;
    }
}

const failure = (message, code = 'RELATION_VALIDATION_ERROR', extra = {}) => ({
    ok: false,
    level: 'error',
    code,
    message,
    requiresConfirmation: false,
    ...extra,
});

class EditableTree {
    constructor({ clanId, rows, policy, now = new Date() }) {
        this.clanId = Number(clanId);
        // Dòng con thiếu loại quan hệ được coi là con ruột (dữ liệu cũ trước khi có cột child_type).
        rows.children.forEach((row) => { row.child_type = core.normalizeChildType(row.child_type); });
        this.original = rows;
        this.rows = cloneRows(rows);
        this.policy = policy;
        this.now = now;
        this.touchedPeople = new Set();
        this.touchedFamilies = new Set();
        this.lineageSeeds = new Set();
        this.explicitGenerations = new Map();
        this.deletedFamilies = new Set();
        this.notices = [];
        this.nextTempId = -1;
    }

    graph() {
        return core.buildKinshipGraph(this.rows);
    }

    person(id) {
        return this.rows.people.find((row) => row.id === toId(id)) || null;
    }

    family(id) {
        return this.rows.families.find((row) => row.id === Number(id)) || null;
    }

    assertPerson(id, label = 'Thành viên') {
        const person = this.person(id);
        if (!person) throw new RelationError(failure(`${label} không thuộc dòng họ hoặc không tồn tại.`, 'PERSON_NOT_IN_CLAN'));
        return person;
    }

    touchPerson(id) {
        const personId = toId(id);
        if (!personId) return;
        this.touchedPeople.add(personId);
        this.lineageSeeds.add(personId);
    }

    touchFamily(id) {
        if (id === null || id === undefined) return;
        this.touchedFamilies.add(Number(id));
        const family = this.family(id);
        if (family) {
            [family.father_id, family.mother_id].forEach((personId) => this.touchPerson(personId));
            this.childLinksOf(family.id).forEach((link) => this.lineageSeeds.add(link.person_id));
        }
    }

    childLinksOf(familyId) {
        return this.rows.children.filter((row) => row.family_id === Number(familyId));
    }

    parentLinksOf(personId) {
        return this.rows.children.filter((row) => row.person_id === toId(personId));
    }

    // ---------- Người ----------

    updatePerson(personId, fields = {}) {
        const person = this.assertPerson(personId);
        applyPersonFields(person, fields, this.explicitGenerations);
        this.touchPerson(person.id);
    }

    // ---------- Cha mẹ ----------

    findFamilyByParents(fatherId, motherId) {
        const father = toId(fatherId);
        const mother = toId(motherId);
        return this.rows.families.find((row) => (toId(row.father_id) || null) === father && (toId(row.mother_id) || null) === mother) || null;
    }

    createFamilyRow(fatherId, motherId, fields = {}) {
        const id = this.nextTempId;
        this.nextTempId -= 1;
        const row = newFamily(id, this.clanId, fatherId, motherId);
        this.rows.families.push(row);
        this.applyFamilyFields(row, fields);
        this.touchFamily(id);
        return row;
    }

    applyFamilyFields(family, fields = {}) {
        applyFamilyFields(family, fields);
    }

    // Đặt cha mẹ theo một loại quan hệ (mặc định là ruột). Liên kết cùng loại cũ được thay thế.
    setParents(personId, { fatherId = null, motherId = null, childType = 'biological', sortOrder, isPrimary } = {}) {
        const person = this.assertPerson(personId);
        const father = toId(fatherId);
        const mother = toId(motherId);
        const type = core.normalizeChildType(childType);
        if (father) this.assertPerson(father, 'Cha');
        if (mother) this.assertPerson(mother, 'Mẹ');
        if (father && father === person.id || mother && mother === person.id) {
            throw new RelationError(failure('Thành viên không thể là cha/mẹ của chính mình.', 'SELF_PARENT'));
        }

        const sameKind = (link) => (
            type === 'biological' || type === 'unknown'
                ? link.child_type === 'biological' || link.child_type === 'unknown'
                : link.child_type === type
        );
        const previous = this.parentLinksOf(person.id).filter(sameKind);
        const previousOrder = previous[0]?.sort_order;
        const previousPrimary = previous.some((link) => Number(link.is_primary_lineage) === 1);
        previous.forEach((link) => this.removeChildLink(link.family_id, link.person_id));

        if (!father && !mother) {
            this.touchPerson(person.id);
            return null;
        }
        let family = this.findFamilyByParents(father, mother);
        if (!family) family = this.createFamilyRow(father, mother);
        this.addChildLink(family.id, person.id, {
            childType: type,
            sortOrder: sortOrder ?? previousOrder,
            isPrimary: isPrimary ?? (previousPrimary || undefined),
        });
        return family;
    }

    removeChildLink(familyId, personId) {
        const before = this.rows.children.length;
        this.rows.children = this.rows.children.filter((row) => !(row.family_id === Number(familyId) && row.person_id === toId(personId)));
        if (this.rows.children.length !== before) {
            this.touchFamily(familyId);
            this.touchPerson(personId);
        }
    }

    // Thêm/cập nhật một liên kết con. Con ruột chuyển khỏi gia đình ruột cũ (nếu có).
    addChildLink(familyId, personId, { childType = 'biological', sortOrder, isPrimary } = {}) {
        const family = this.family(familyId);
        if (!family) throw new RelationError(failure('Không tìm thấy gia đình cần thêm con.', 'FAMILY_NOT_FOUND'));
        const child = this.assertPerson(personId, 'Con');
        const type = core.normalizeChildType(childType);
        if ([family.father_id, family.mother_id].includes(child.id)) {
            throw new RelationError(failure('Thành viên không thể là cha/mẹ của chính mình.', 'SELF_PARENT'));
        }

        if (type === 'biological') {
            for (const link of this.parentLinksOf(child.id)) {
                if (link.family_id !== family.id && link.child_type === 'biological') {
                    this.removeChildLink(link.family_id, child.id);
                    this.notices.push({
                        code: 'CHILD_MOVED_FROM_PREVIOUS_PARENTS',
                        severity: 'notice',
                        personIds: [child.id],
                        message: `${core.labelOf(child)} đã được chuyển khỏi gia đình cha mẹ ruột cũ.`,
                    });
                }
            }
        }

        let link = this.rows.children.find((row) => row.family_id === family.id && row.person_id === child.id);
        if (!link) {
            const siblings = this.childLinksOf(family.id);
            const maxOrder = siblings.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), 0);
            link = { family_id: family.id, person_id: child.id, sort_order: maxOrder + 1, child_type: type, is_primary_lineage: null };
            this.rows.children.push(link);
        }
        link.child_type = type;
        if (sortOrder !== undefined && sortOrder !== null && sortOrder !== '') {
            const order = Number(sortOrder);
            if (Number.isFinite(order) && order >= 0) link.sort_order = Math.round(order);
        }

        const otherLinks = this.parentLinksOf(child.id).filter((row) => row !== link);
        let primary = isPrimary;
        if (primary === undefined || primary === null) {
            const currentPrimary = otherLinks.find((row) => Number(row.is_primary_lineage) === 1);
            if (type === 'heir') primary = true;
            else if (type === 'adopted') primary = !otherLinks.some((row) => row.child_type === 'biological');
            else if (type === 'biological' || type === 'unknown') primary = !currentPrimary || ['step', 'foster'].includes(currentPrimary.child_type);
            else primary = otherLinks.length === 0;
        }
        if (primary) {
            otherLinks.forEach((row) => { row.is_primary_lineage = 0; });
            link.is_primary_lineage = 1;
        } else {
            link.is_primary_lineage = 0;
            if (!otherLinks.some((row) => Number(row.is_primary_lineage) === 1)) {
                const fallback = otherLinks.find((row) => ['biological', 'unknown', 'adopted', 'heir'].includes(row.child_type));
                if (fallback) fallback.is_primary_lineage = 1;
                else link.is_primary_lineage = 1;
            }
        }
        this.touchFamily(family.id);
        this.touchPerson(child.id);
        return link;
    }

    // Thay toàn bộ danh sách con của một gia đình (giữ thứ tự, loại con).
    setFamilyChildren(familyId, items = []) {
        const family = this.family(familyId);
        if (!family) throw new RelationError(failure('Không tìm thấy gia đình cần cập nhật con.', 'FAMILY_NOT_FOUND'));
        const wanted = new Map();
        items.forEach((item, index) => {
            const personId = toId(item.personId ?? item.person_id ?? item.id ?? item);
            if (!personId || wanted.has(personId)) return;
            wanted.set(personId, {
                sortOrder: item.sortOrder ?? item.sort_order ?? index + 1,
                childType: item.childType ?? item.child_type,
            });
        });
        for (const link of this.childLinksOf(family.id)) {
            if (!wanted.has(link.person_id)) this.removeChildLink(family.id, link.person_id);
        }
        for (const [personId, item] of wanted.entries()) {
            const existing = this.rows.children.find((row) => row.family_id === family.id && row.person_id === personId);
            this.addChildLink(family.id, personId, {
                childType: item.childType || existing?.child_type || 'biological',
                sortOrder: item.sortOrder,
            });
        }
        this.touchFamily(family.id);
    }

    // ---------- Hôn nhân ----------

    rolesForCouple(personId, spouseId) {
        const person = this.person(personId);
        const spouse = spouseId ? this.person(spouseId) : null;
        const gender = core.normalizeGender(person?.gender);
        if (gender === core.FEMALE || (!gender && core.normalizeGender(spouse?.gender) === core.MALE)) {
            return { fatherId: spouse ? spouse.id : null, motherId: person.id };
        }
        return { fatherId: person.id, motherId: spouse ? spouse.id : null };
    }

    // Tạo hoặc cập nhật một cuộc hôn nhân. familyId: gia đình cần sửa (bắt buộc người phải là cha/mẹ trong đó).
    // spouseId = undefined: giữ nguyên vợ/chồng hiện có của gia đình đó.
    upsertUnion({ personId, spouseId, familyId = null, fields = {} } = {}) {
        const person = this.assertPerson(personId);
        const spouseProvided = spouseId !== undefined;
        const spouse = toId(spouseId);
        if (spouse) this.assertPerson(spouse, 'Vợ/chồng');
        if (spouse && spouse === person.id) {
            throw new RelationError(failure('Vợ/chồng không thể trùng với chính thành viên.', 'SAME_PERSON_AS_SPOUSE'));
        }
        let family = familyId ? this.family(familyId) : null;
        if (familyId && !family) throw new RelationError(failure('Không tìm thấy gia đình cần cập nhật.', 'FAMILY_NOT_FOUND'));
        if (family && family.father_id !== person.id && family.mother_id !== person.id) {
            throw new RelationError(failure('Thành viên không phải cha/mẹ trong gia đình này.', 'NOT_FAMILY_PARENT'));
        }

        if (!family && spouse) {
            family = this.rows.families.find((row) => (
                (row.father_id === person.id && row.mother_id === spouse) || (row.mother_id === person.id && row.father_id === spouse)
            )) || null;
        }

        if (family && spouseProvided) {
            const currentSpouse = family.father_id === person.id ? family.mother_id : family.father_id;
            if ((currentSpouse || null) !== (spouse || null)) {
                const roles = this.rolesForCouple(person.id, spouse);
                // Nếu cặp mới đã có gia đình riêng thì gộp con vào gia đình đó thay vì tạo trùng.
                const existingPair = this.rows.families.find((row) => row !== family
                    && (row.father_id || null) === (roles.fatherId || null)
                    && (row.mother_id || null) === (roles.motherId || null));
                if (existingPair) {
                    this.mergeFamilyInto(family, existingPair);
                    family = existingPair;
                } else {
                    family.father_id = roles.fatherId;
                    family.mother_id = roles.motherId;
                }
            }
        }

        if (!family) {
            const roles = this.rolesForCouple(person.id, spouse);
            family = this.findFamilyByParents(roles.fatherId, roles.motherId)
                || this.createFamilyRow(roles.fatherId, roles.motherId);
        }

        this.applyFamilyFields(family, fields);
        if (spouse && !Object.prototype.hasOwnProperty.call(fields, 'wife_rank') && !family.wife_rank && family.father_id && family.mother_id) {
            const fatherUnions = this.rows.families.filter((row) => row !== family && row.father_id === family.father_id && row.mother_id);
            if (fatherUnions.length) {
                const maxRank = fatherUnions.reduce((max, row) => Math.max(max, row.wife_rank || 0), 0);
                family.wife_rank = Math.max(maxRank, fatherUnions.length) + 1;
                fatherUnions.forEach((row, index) => { if (!row.wife_rank) row.wife_rank = index + 1; });
            }
        }
        if (spouse && !Object.prototype.hasOwnProperty.call(fields, 'husband_rank') && !family.husband_rank && family.father_id && family.mother_id) {
            const motherUnions = this.rows.families.filter((row) => row !== family && row.mother_id === family.mother_id && row.father_id);
            if (motherUnions.length) {
                const maxRank = motherUnions.reduce((max, row) => Math.max(max, row.husband_rank || 0), 0);
                family.husband_rank = Math.max(maxRank, motherUnions.length) + 1;
                motherUnions.forEach((row, index) => { if (!row.husband_rank) row.husband_rank = index + 1; });
            }
        }
        this.touchFamily(family.id);
        return family;
    }

    mergeFamilyInto(from, to) {
        for (const link of this.childLinksOf(from.id)) {
            if (!this.rows.children.some((row) => row.family_id === to.id && row.person_id === link.person_id)) {
                this.rows.children.push({ ...link, family_id: to.id });
            }
        }
        this.rows.children = this.rows.children.filter((row) => row.family_id !== from.id);
        this.rows.families = this.rows.families.filter((row) => row !== from);
        if (from.id > 0) this.deletedFamilies.add(from.id);
        this.touchFamily(to.id);
    }

    // Gỡ vợ/chồng khỏi một gia đình. Con vẫn giữ người cha/mẹ còn lại.
    unlinkSpouse({ personId, familyId }) {
        const family = this.family(familyId);
        if (!family) return null;
        const person = this.assertPerson(personId);
        if (family.father_id !== person.id && family.mother_id !== person.id) {
            throw new RelationError(failure('Thành viên không phải cha/mẹ trong gia đình này.', 'NOT_FAMILY_PARENT'));
        }
        const spouseId = family.father_id === person.id ? family.mother_id : family.father_id;
        if (spouseId) this.touchPerson(spouseId);
        this.touchFamily(family.id);
        const children = this.childLinksOf(family.id);
        if (!children.length) {
            this.rows.families = this.rows.families.filter((row) => row !== family);
            if (family.id > 0) this.deletedFamilies.add(family.id);
            return null;
        }
        const roles = this.rolesForCouple(person.id, null);
        const single = this.findFamilyByParents(roles.fatherId, roles.motherId);
        if (single && single !== family) {
            this.mergeFamilyInto(family, single);
            return single;
        }
        family.father_id = roles.fatherId;
        family.mother_id = roles.motherId;
        return family;
    }

    updateFamily(familyId, { fatherId, motherId, fields = {} } = {}) {
        const family = this.family(familyId);
        if (!family) throw new RelationError(failure('Không tìm thấy gia đình cần cập nhật.', 'FAMILY_NOT_FOUND'));
        if (fatherId !== undefined) {
            if (fatherId) this.assertPerson(fatherId, 'Cha');
            family.father_id = toId(fatherId);
        }
        if (motherId !== undefined) {
            if (motherId) this.assertPerson(motherId, 'Mẹ');
            family.mother_id = toId(motherId);
        }
        if (!family.father_id && !family.mother_id) {
            throw new RelationError(failure('Gia đình cần có ít nhất cha hoặc mẹ.', 'FAMILY_WITHOUT_PARENTS'));
        }
        this.applyFamilyFields(family, fields);
        this.touchFamily(family.id);
        return family;
    }
}

module.exports = { EditableTree, RelationError, failure };
