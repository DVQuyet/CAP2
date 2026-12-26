// Dựng dữ liệu gia đình trả cho API từ các dòng families / children / people; hàm thuần.
const personLabel = (person) => {
    if (!person) return null;
    const display = String(person.display_name || '').trim();
    if (display) return display;
    return [person.surname, person.middle_name, person.first_name]
        .map((value) => String(value || '').trim())
        .filter(Boolean)
        .join(' ') || `Ho so #${person.id}`;
};

const mapFamilyRelationRows = (familyRows, childRows) => {
    const childrenByFamily = new Map();
    for (const child of childRows) {
        const familyId = Number(child.family_id);
        if (!childrenByFamily.has(familyId)) childrenByFamily.set(familyId, []);
        childrenByFamily.get(familyId).push({
            id: child.person_id,
            person_id: child.person_id,
            sort_order: child.sort_order,
            child_order: child.sort_order,
            child_type: child.child_type || 'biological',
            is_primary_lineage: child.is_primary_lineage === undefined ? 1 : Number(child.is_primary_lineage),
            display_name: personLabel(child),
            name: personLabel(child),
        });
    }

    return familyRows.map((family) => {
        const children = childrenByFamily.get(Number(family.family_id)) || [];
        return {
            family_id: family.family_id,
            id: family.family_id,
            clan_id: family.clan_id,
            father_id: family.father_id,
            mother_id: family.mother_id,
            spouse_id: family.spouse_id || null,
            spouse_name: personLabel({
                id: family.spouse_id,
                display_name: family.spouse_display_name,
                surname: family.spouse_surname,
                middle_name: family.spouse_middle_name,
                first_name: family.spouse_first_name,
            }),
            spouse_is_living: family.spouse_is_living,
            spouse_death_date: family.spouse_death_date,
            relationship_status: family.relationship_status || 'active',
            union_type: family.union_type || 'marriage',
            wife_rank: family.wife_rank ?? null,
            husband_rank: family.husband_rank ?? null,
            marriage_date: family.marriage_date,
            marriage_date_precision: family.marriage_date_precision || 'exact',
            ended_at: family.ended_at,
            ended_at_precision: family.ended_at_precision || 'exact',
            relation_note: family.relation_note,
            source_type: family.source_type || null,
            source_note: family.source_note || null,
            visibility: family.visibility || 'public',
            children_ids: children.map((child) => child.person_id),
            children,
        };
    });
};

const buildManagedFamilyTree = (peopleRows, familyRows, childRows) => {
    const peopleMap = new Map(peopleRows.map((p) => [p.id, p]));
    const childrenByFamily = new Map();
    for (const row of childRows) {
        if (!childrenByFamily.has(row.family_id)) childrenByFamily.set(row.family_id, []);
        childrenByFamily.get(row.family_id).push(row.person_id);
    }

    const childrenByParent = new Map();
    const spouseByPrimary = new Map();
    for (const fam of familyRows) {
        const childIds = childrenByFamily.get(fam.id) || [];
        const parentId = fam.father_id || fam.mother_id;
        if (!parentId) continue;
        if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
        const list = childrenByParent.get(parentId);
        for (const childId of childIds) {
            if (!list.includes(childId)) list.push(childId);
        }
        if (childIds.length > 0 && fam.father_id && fam.mother_id) {
            spouseByPrimary.set(parentId, parentId === fam.father_id ? fam.mother_id : fam.father_id);
        }
    }

    const generations = peopleRows.map((p) => Number(p.generation)).filter((g) => Number.isFinite(g) && g > 0);
    const rootGeneration = generations.length ? Math.min(...generations) : 1;
    const rootCandidates = peopleRows.filter((p) => Number(p.generation || rootGeneration) === rootGeneration);
    const placed = new Set();

    const buildNode = (personId) => {
        const person = peopleMap.get(personId);
        if (!person || placed.has(personId)) return null;
        placed.add(personId);

        const spouseId = spouseByPrimary.get(personId);
        let spouse = null;
        if (spouseId && peopleMap.has(spouseId) && !placed.has(spouseId)) {
            spouse = peopleMap.get(spouseId);
            placed.add(spouseId);
        }

        const children = [];
        for (const childId of childrenByParent.get(personId) || []) {
            const childNode = buildNode(childId);
            if (childNode) children.push(childNode);
        }
        return { person, spouse, children };
    };

    const roots = [];
    for (const root of rootCandidates) {
        const node = buildNode(root.id);
        if (node) roots.push(node);
    }
    for (const person of peopleRows) {
        const node = buildNode(person.id);
        if (node) roots.push(node);
    }

    return { roots };
};

module.exports = { mapFamilyRelationRows, buildManagedFamilyTree };
