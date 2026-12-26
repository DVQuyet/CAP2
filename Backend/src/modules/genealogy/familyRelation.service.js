const {
    db,
    parseNullableId,
    hasDuplicateIds,
} = require('../manager/common.service');
const repository = require('./familyRelation.repository');
const { normalizeChildRelationItems, hasDuplicateChildRelationItems } = require('./familyRelationInput');
const { mapFamilyRelationRows, buildManagedFamilyTree } = require('./familyRelation.mapper');
const { ensureGenealogySchema } = require('./genealogySchema.service');
const {
    RelationDraft,
    RelationError,
    evaluateAndCommit,
    readOverrideOptions,
    withRelationTransaction,
    failure,
} = require('./relationCommand.service');

let hasEnsuredPeopleTreeLayoutColumns = false;

const ensurePeopleTreeLayoutColumns = async() => {
    if (hasEnsuredPeopleTreeLayoutColumns) return;

    const columns = await repository.listPeopleTreeLayoutColumns();
    const existing = new Set(columns.map((row) => row.COLUMN_NAME));
    const missing = [
        ['tree_x', 'INT DEFAULT 0'],
        ['tree_y', 'INT DEFAULT 0'],
        ['display_order', 'INT DEFAULT 0'],
    ].filter(([name]) => !existing.has(name));

    for (const [name, definition] of missing) {
        await repository.addPeopleColumn(name, definition);
    }

    hasEnsuredPeopleTreeLayoutColumns = true;
};

// Giữ tên cũ: đảm bảo toàn bộ cột của mô hình quan hệ (trạng thái, loại hôn nhân, loại con...).
const ensureFamilyRelationshipColumns = async(connection = db) => {
    await ensureGenealogySchema(connection);
};

const ensurePeopleExist = async(ids) => {
    if (!ids || ids.length === 0) return true;
    const rows = await repository.listPeopleIds(ids);
    return rows.length === ids.length;
};

const getFamiliesForPerson = async(personId, connection = db) => {
    if (!personId) return [];
    await ensureFamilyRelationshipColumns(connection);
    const familyRows = await repository.listFamiliesOfPerson(connection, personId);
    if (!familyRows.length) return [];

    const familyIds = familyRows.map((row) => row.family_id);
    const childRows = await repository.listChildrenOfFamilies(connection, familyIds);

    return mapFamilyRelationRows(familyRows, childRows);
};

const getActiveSpouseFamily = async(connection = db, clanId, personId, excludeFamilyId = null) => {
    if (!personId) return null;
    await ensureFamilyRelationshipColumns(connection);
    return repository.findActiveSpouseFamily(connection, clanId, personId, excludeFamilyId);
};

const getOwnedFamilyRelations = async(personId) => {
    if (!personId) {
        return { family_id: null, spouse_id: null, children_ids: [], families: [], marriages: [] };
    }

    const families = await getFamiliesForPerson(personId);
    const family =
        families.find((item) =>
            item.relationship_status === 'active' &&
            item.spouse_id &&
            Number(item.spouse_is_living) === 1 &&
            !item.spouse_death_date
        ) ||
        families[0] ||
        null;
    if (!family) {
        return { family_id: null, spouse_id: null, children_ids: [], families: [], marriages: [] };
    }

    return {
        family_id: family.family_id,
        spouse_id: family.spouse_id || null,
        spouse_name: family.spouse_name || null,
        relationship_status: family.relationship_status || 'active',
        union_type: family.union_type || 'marriage',
        marriage_date: family.marriage_date || null,
        ended_at: family.ended_at || null,
        relation_note: family.relation_note || null,
        children_ids: family.children_ids || [],
        children: family.children || [],
        families,
        marriages: families,
    };
};

// Cha mẹ của một người: ưu tiên cha mẹ ruột, kèm danh sách mọi gia đình cha mẹ (nuôi, thừa tự...).
const getChildBloodline = async(personId) => {
    if (!personId) return null;
    await ensureFamilyRelationshipColumns();
    const rows = await repository.listParentFamiliesOfPerson(personId);
    if (!rows.length) return null;
    return {
        ...rows[0],
        parent_families: rows,
    };
};

const relationFailureFromError = (error) => {
    if (error instanceof RelationError) return { ok: false, ...error.relationResult };
    throw error;
};

// Đặt cha mẹ cho một người (mặc định là cha mẹ ruột; options.child_type để chọn con nuôi/thừa tự...).
// fatherId và motherId cùng rỗng: gỡ cha mẹ thuộc loại đó.
async function applyBloodlineForPerson(targetPersonId, clanId, parentFatherId, parentMotherId, connection = db, options = {}) {
    const personId = parseNullableId(targetPersonId);
    if (!personId) return failure('Không xác định được thành viên.');
    try {
        return await withRelationTransaction(connection, async (conn) => {
            const draft = await RelationDraft.load(conn, clanId);
            draft.setParents(personId, {
                fatherId: parentFatherId,
                motherId: parentMotherId,
                childType: options.child_type || 'biological',
                sortOrder: options.sort_order ?? options.child_order,
                isPrimary: options.is_primary_lineage === undefined || options.is_primary_lineage === null || options.is_primary_lineage === ''
                    ? undefined
                    : Number(options.is_primary_lineage) === 1 || options.is_primary_lineage === true,
            });
            const result = await evaluateAndCommit(
                draft,
                { ...readOverrideOptions(options, options.user, options.permissionScope), dryRun: options.dryRun },
                'set_parents'
            );
            return { ok: true, ...result };
        });
    } catch (error) {
        return relationFailureFromError(error);
    }
}

const MARRIAGE_FIELD_KEYS = [
    'marriage_date', 'marriage_date_precision', 'relationship_status', 'ended_at', 'ended_at_precision',
    'relation_note', 'union_type', 'wife_rank', 'husband_rank', 'source_type', 'source_note',
];

// Áp các thay đổi hôn nhân/con cho một người lên bản nháp (dùng chung cho các API).
const applyMarriageToDraft = (draft, context, body = {}) => {
    const has = (key) => Object.prototype.hasOwnProperty.call(body || {}, key);
    const personId = parseNullableId(context?.person_id);
    if (!personId) throw new RelationError(failure('Không xác định được thành viên hoặc dòng họ.'));
    const familyIdInput = parseNullableId(body.family_id);
    const spouseProvided = has('spouse_id') || has('spouse_person_id');
    const spouseId = spouseProvided ? parseNullableId(body.spouse_id ?? body.spouse_person_id) : undefined;
    const childrenProvided = has('children_ids') || has('children_person_ids');
    const childrenValue = body.children_ids ?? body.children_person_ids;
    const childItems = normalizeChildRelationItems(childrenValue, body.child_orders ?? body.children_orders, body.child_types);
    const fields = {};
    MARRIAGE_FIELD_KEYS.forEach((key) => { if (has(key)) fields[key] = body[key]; });

    if (childrenProvided && (hasDuplicateIds(childItems.map((item) => item.person_id)) || hasDuplicateChildRelationItems(childrenValue))) {
        throw new RelationError(failure('Không được thêm trùng con trong cùng một gia đình.', 'DUPLICATE_CHILD_IN_FAMILY'));
    }

    const unlinkOnly = spouseProvided && spouseId === null && !Object.keys(fields).length && (!childrenProvided || !childItems.length);
    if (unlinkOnly) {
        const family = familyIdInput
            ? draft.family(familyIdInput)
            : draft.rows.families
                .filter((row) => (row.father_id === personId || row.mother_id === personId) && row.father_id && row.mother_id)
                .sort((a, b) => (b.relationship_status === 'active') - (a.relationship_status === 'active') || b.id - a.id)[0];
        if (!family) return null;
        return draft.unlinkSpouse({ personId, familyId: family.id });
    }

    const needsFamily = spouseProvided || Object.keys(fields).length || (childrenProvided && childItems.length) || familyIdInput;
    if (!needsFamily) return null;

    const family = draft.upsertUnion({
        personId,
        spouseId,
        familyId: familyIdInput,
        fields,
    });
    if (childrenProvided) {
        draft.setFamilyChildren(family.id, childItems.map((item) => ({
            personId: item.person_id,
            sortOrder: item.sort_order,
            childType: item.child_type,
        })));
    }
    return family;
};

async function applyMarriageRelationsForPerson(context, body = {}) {
    const connection = context?.connection || db;
    if (!parseNullableId(context?.person_id) || !context?.clan_id) {
        return failure('Không xác định được thành viên hoặc dòng họ.');
    }
    try {
        return await withRelationTransaction(connection, async (conn) => {
            const draft = await RelationDraft.load(conn, context.clan_id);
            const family = applyMarriageToDraft(draft, context, body);
            const options = readOverrideOptions(
                { ...body, forceSaveHistoricalRelation: body?.forceSaveHistoricalRelation ?? context?.forceSaveHistoricalRelation },
                context?.user,
                context?.permissionScope
            );
            const result = await evaluateAndCommit(draft, { ...options, dryRun: context?.dryRun }, 'set_marriage');
            return {
                ok: true,
                ...result,
                family_id: family ? (result.realFamilyId ? result.realFamilyId(family.id) : family.id) : null,
            };
        });
    } catch (error) {
        return relationFailureFromError(error);
    }
}

module.exports = {
    hasEnsuredPeopleTreeLayoutColumns,
    ensurePeopleTreeLayoutColumns,
    ensureFamilyRelationshipColumns,
    ensurePeopleExist,
    getFamiliesForPerson,
    getActiveSpouseFamily,
    getOwnedFamilyRelations,
    getChildBloodline,
    buildManagedFamilyTree,
    normalizeChildRelationItems,
    applyMarriageToDraft,
    applyBloodlineForPerson,
    applyMarriageRelationsForPerson,
};
