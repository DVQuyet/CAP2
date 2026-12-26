const { fetchPeopleLabelsMap, fmtSqlDate, parseNullableId } = require('./common.service');
const { assertCanManageAccount } = require('./managerClan.service');
const { success, failure } = require('./managerOperation.service');
const {
    applyBloodlineForPerson,
    applyMarriageRelationsForPerson,
    getChildBloodline,
    getOwnedFamilyRelations,
} = require('../genealogy/familyRelation.service');
const { RelationError, withRelationTransaction, relationResultPayload, successExtras } = require('../genealogy/relationCommand.service');

function relationFailure(result) {
    return { status: result?.requiresConfirmation ? 409 : 400, body: relationResultPayload(result) };
}

async function getMemberRelations(user, id) {
    const targetAccountId = Number(id);
    const gate = await assertCanManageAccount({ user }, targetAccountId);
    if (!gate.ok) return failure(gate.status, gate.message);
    const { context } = gate;
    const bloodline = await getChildBloodline(context.person_id);
    const marriage = await getOwnedFamilyRelations(context.person_id);

    const labelIds = [];
    if (bloodline?.parent_father_id) labelIds.push(bloodline.parent_father_id);
    if (bloodline?.parent_mother_id) labelIds.push(bloodline.parent_mother_id);
    if (marriage.spouse_id) labelIds.push(marriage.spouse_id);
    if (Array.isArray(marriage.children_ids)) labelIds.push(...marriage.children_ids);
    for (const family of marriage.families || marriage.marriages || []) {
        if (family.spouse_id) labelIds.push(family.spouse_id);
        if (Array.isArray(family.children_ids)) labelIds.push(...family.children_ids);
    }
    const labelMap = await fetchPeopleLabelsMap(labelIds);

    const bloodlineOut = bloodline ? {
            family_id: bloodline.family_id,
            parent_father_id: bloodline.parent_father_id,
            parent_mother_id: bloodline.parent_mother_id,
            parent_father_name: bloodline.parent_father_id ?
                labelMap.get(bloodline.parent_father_id) || null : null,
            parent_mother_name: bloodline.parent_mother_id ?
                labelMap.get(bloodline.parent_mother_id) || null : null,
        } :
        null;

    const children_ids = marriage.children_ids || [];
    const children = children_ids.map((cid) => ({
        person_id: cid,
        name: labelMap.get(cid) || `Hồ sơ #${cid}`,
    }));

    return success({
        success: true,
        account_id: context.account_id,
        person_id: context.person_id,
        clan_id: context.clan_id,
        gender: context.gender,
        bloodline: bloodlineOut,
        marriage: {
            family_id: marriage.family_id,
            spouse_id: marriage.spouse_id,
            spouse_name: marriage.spouse_id ? labelMap.get(marriage.spouse_id) || null : null,
            relationship_status: marriage.relationship_status || 'active',
            marriage_date: fmtSqlDate(marriage.marriage_date),
            ended_at: fmtSqlDate(marriage.ended_at),
            relation_note: marriage.relation_note || null,
            children_ids,
            children,
            families: (marriage.families || marriage.marriages || []).map((family) => ({
                ...family,
                spouse_name: family.spouse_id ? labelMap.get(family.spouse_id) || family.spouse_name || null : null,
                marriage_date: fmtSqlDate(family.marriage_date),
                ended_at: fmtSqlDate(family.ended_at),
                children: (family.children_ids || []).map((cid) => ({
                    person_id: cid,
                    id: cid,
                    name: labelMap.get(cid) || `Hồ sơ #${cid}`,
                    display_name: labelMap.get(cid) || `Hồ sơ #${cid}`,
                })),
            })),
            is_married: Boolean(marriage.spouse_id),
        },
    });
}

async function updateMemberRelations(user, id, body) {
    const targetAccountId = Number(id);
    const mode = String(body.mode || '').toLowerCase();
    if (!['bloodline', 'marriage'].includes(mode)) return failure(400, 'mode phải là bloodline hoặc marriage');
    const saved = await withRelationTransaction(null, async connection => {
        const gate = await assertCanManageAccount({ user }, targetAccountId, connection);
        if (!gate.ok) return failure(gate.status, gate.message);
        const { context } = gate;
        const options = { user, permissionScope: 'all' };
        const relationResult = mode === 'bloodline'
            ? await applyBloodlineForPerson(context.person_id, context.clan_id,
                parseNullableId(body.parent_father_id), parseNullableId(body.parent_mother_id),
                connection, { ...body, ...options })
            : await applyMarriageRelationsForPerson({ ...context, ...options, connection }, body);
        if (!relationResult.ok) throw new RelationError(relationResult);
        return { context, relationResult };
    });
    if (saved.status) return saved;
    const { context, relationResult } = saved;
    const bloodline = await getChildBloodline(context.person_id);
    const marriage = await getOwnedFamilyRelations(context.person_id);
    return success({
        success: true,
        message: 'Đã lưu quan hệ',
        ...successExtras(relationResult),
        bloodline: bloodline ? {
            family_id: bloodline.family_id,
            parent_father_id: bloodline.parent_father_id,
            parent_mother_id: bloodline.parent_mother_id,
        } : null,
        marriage: {
            family_id: marriage.family_id,
            spouse_id: marriage.spouse_id,
            children_ids: marriage.children_ids,
            families: marriage.families || marriage.marriages || [],
        },
    });
}

module.exports = { getMemberRelations, updateMemberRelations, relationFailure };
