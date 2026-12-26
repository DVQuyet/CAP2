const { parseNullableId } = require('../manager/common.service');
const { applyMarriageToDraft } = require('./familyRelation.service');
const { normalizeChildType } = require('./core');
const { RelationDraft, RelationError, evaluateAndCommit, withRelationTransaction } = require('./relationCommand.service');
const repository = require('./treeRelations.repository');

// Áp quan hệ "người mới tạo là X của người nguồn" lên bản nháp (tạo người và liên kết trong cùng một transaction).
const applyCreateRelation = (draft, newPersonId, relation = {}) => {
    const type = String(relation.type || relation.relation || '').toLowerCase();
    const sourceId = parseNullableId(relation.source_person_id ?? relation.sourcePersonId);
    if (!type || !sourceId) return;
    if (type === 'spouse') {
        draft.upsertUnion({ personId: sourceId, spouseId: newPersonId, fields: relation.union || {} });
        return;
    }
    if (type === 'child') {
        const familyId = parseNullableId(relation.family_id);
        const family = familyId
            ? draft.upsertUnion({ personId: sourceId, familyId })
            : draft.upsertUnion({ personId: sourceId, spouseId: parseNullableId(relation.other_parent_id) });
        draft.addChildLink(family.id, newPersonId, {
            childType: normalizeChildType(relation.child_type),
            sortOrder: relation.sort_order ?? relation.child_order,
        });
        return;
    }
    if (type === 'father' || type === 'mother') {
        const childType = normalizeChildType(relation.child_type);
        const current = draft.parentLinksOf(sourceId).find((link) => (
            childType === 'biological' ? ['biological', 'unknown'].includes(link.child_type) : link.child_type === childType
        ));
        const currentFamily = current ? draft.family(current.family_id) : null;
        draft.setParents(sourceId, {
            fatherId: type === 'father' ? newPersonId : currentFamily?.father_id || null,
            motherId: type === 'mother' ? newPersonId : currentFamily?.mother_id || null,
            childType,
        });
    }
};

const MARRIAGE_BODY_KEYS = ['family_id', 'spouse_id', 'spouse_person_id', 'children_ids', 'children_person_ids'];

// Áp các thay đổi quan hệ của một người (từ body liên kết) lên bản nháp.
const applyLinkBodyToDraft = (draft, person, body = {}) => {
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    const hasBloodline =
        has('parent_father_id') || has('parent_mother_id') || has('father_person_id') || has('mother_person_id');
    if (hasBloodline) {
        draft.setParents(person.id, {
            fatherId: parseNullableId(body.parent_father_id ?? body.father_person_id),
            motherId: parseNullableId(body.parent_mother_id ?? body.mother_person_id),
            childType: normalizeChildType(body.parent_child_type),
            sortOrder: body.sort_order ?? body.child_order,
            isPrimary: has('is_primary_lineage') ? Number(body.is_primary_lineage) === 1 : undefined,
        });
    }
    const hasMarriage = MARRIAGE_BODY_KEYS.some(has);
    if (hasMarriage) {
        applyMarriageToDraft(draft, { person_id: person.id }, body);
    }
    return hasBloodline || hasMarriage;
};

async function link(person, body, options, preview = false) {
    return withRelationTransaction(null, async (conn) => {
        const draft = await RelationDraft.load(conn, person.clan_id);
        applyLinkBodyToDraft(draft, person, body);
        if (preview) return draft.evaluate({ ...options, force: false });
        return evaluateAndCommit(draft, options, 'link_relations');
    });
}

const FAMILY_BODY_FIELDS = [
    'marriage_date', 'marriage_date_precision', 'relationship_status', 'ended_at', 'ended_at_precision',
    'relation_note', 'union_type', 'wife_rank', 'husband_rank', 'source_type', 'source_note',
];

const pickFamilyFields = (body = {}) => {
    const fields = {};
    FAMILY_BODY_FIELDS.forEach((key) => {
        if (Object.prototype.hasOwnProperty.call(body, key)) fields[key] = body[key];
    });
    return fields;
};

async function createFamily(clanId, fatherId, motherId, body, options) {
    let familyId = null;
    const result = await withRelationTransaction(null, async (conn) => {
        const draft = await RelationDraft.load(conn, clanId);
        const anchorId = fatherId || motherId;
        const spouseId = fatherId && motherId ? motherId : null;
        if (draft.findFamilyByParents(fatherId, motherId)) {
            throw new RelationError({
                ok: false,
                level: 'error',
                code: 'DUPLICATE_SPOUSE_FAMILY',
                message: 'Cặp cha mẹ này đã có gia đình. Hãy cập nhật gia đình hiện có.',
            });
        }
        const family = draft.createFamilyRow(fatherId, motherId, pickFamilyFields(body));
        draft.assertPerson(anchorId, 'Cha/mẹ');
        if (spouseId) draft.assertPerson(spouseId, 'Vợ/chồng');
        const committed = await evaluateAndCommit(draft, options, 'create_family');
        familyId = committed.realFamilyId(family.id);
        return committed;
    });
    return { familyId, result };
}

async function updateFamily(clanId, familyId, body, options) {
    const has = (key) => Object.prototype.hasOwnProperty.call(body, key);
    return withRelationTransaction(null, async (conn) => {
        const draft = await RelationDraft.load(conn, clanId);
        draft.updateFamily(familyId, {
            fatherId: has('father_id') || has('father_person_id') ? parseNullableId(body.father_id ?? body.father_person_id) : undefined,
            motherId: has('mother_id') || has('mother_person_id') ? parseNullableId(body.mother_id ?? body.mother_person_id) : undefined,
            fields: pickFamilyFields(body),
        });
        if (has('children') || has('children_ids')) {
            const items = Array.isArray(body.children) ? body.children : body.children_ids;
            draft.setFamilyChildren(familyId, Array.isArray(items) ? items : []);
        }
        return evaluateAndCommit(draft, options, 'update_family');
    });
}

async function addChild(clanId, familyId, childId, body, options) {
    return withRelationTransaction(null, async (conn) => {
        const draft = await RelationDraft.load(conn, clanId);
        draft.addChildLink(familyId, childId, {
            childType: normalizeChildType(body.child_type),
            sortOrder: body.sort_order,
            isPrimary: Object.prototype.hasOwnProperty.call(body, 'is_primary_lineage')
                ? Number(body.is_primary_lineage) === 1
                : undefined,
        });
        return evaluateAndCommit(draft, options, 'add_family_child');
    });
}

module.exports = {
    linkTarget: repository.linkTarget,
    familyContext: repository.familyContext,
    link, createFamily, updateFamily, addChild,
    applyCreateRelation, applyLinkBodyToDraft, MARRIAGE_BODY_KEYS,
};
