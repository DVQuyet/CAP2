const { assertTreeMutationPermission, parseNullableId } = require('../manager/common.service');
const { MISSING_CLAN, getManagerClanId, lacksTargetClan, resolveManagedClanId } = require('../manager/managerClan.service');
const { ensureFamilyRelationshipColumns } = require('./familyRelation.service');
const { isManager } = require('../../config/permissions');
const { RelationError, readOverrideOptions, relationResultPayload, successExtras } = require('./relationCommand.service');
const { emitTreeUpdated } = require('../../socket/treeRealtime');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const service = require('./treeRelations.service');

function respondRelationError(res, error) {
    return res.status(error.status).json(relationResultPayload(error.relationResult));
}

const loadLinkTarget = async (req, res, body) => {
    const personId = parseNullableId(body.person_id ?? body.id);
    if (!personId) {
        res.status(400).json({ success: false, message: 'person_id không hợp lệ' });
        return null;
    }

    const permission = await assertTreeMutationPermission(req, {
        action: 'link_relations',
        affectedPersonIds: [personId],
    });
    if (!permission.ok) {
        res.status(permission.status).json({ success: false, message: permission.message });
        return null;
    }

    const person = await service.linkTarget(personId);
    if (!person) {
        res.status(404).json({ success: false, message: 'Không tìm thấy người trong gia phả' });
        return null;
    }

    if (isManager(req.user)) {
        const managerClanId = await getManagerClanId(req.user.id);
        if (managerClanId == null) {
            res.status(404).json({ success: false, message: 'Không xác định được dòng họ của manager' });
            return null;
        }
        if (Number(person.clan_id) !== Number(managerClanId)) {
            res.status(403).json({ success: false, message: 'Chỉ được liên kết người trong cùng dòng họ' });
            return null;
        }
    }
    return { person: { ...person, id: Number(person.id) }, permission };
};

const linkRelations = async (req, res) => {
    try {
        const body = req.body || {};
        const target = await loadLinkTarget(req, res, body);
        if (!target) return undefined;
        const { person, permission } = target;

        const result = await service.link(person, body, readOverrideOptions(body, req.user, permission.scope));

        emitTreeUpdated(req, person.clan_id, {
            action: 'relations_updated',
            person_id: person.id,
        });

        return res.json({ success: true, message: 'Đã lưu liên kết gia phả', ...successExtras(result) });
    } catch (error) {
        if (error instanceof RelationError) return respondRelationError(res, error);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('linkRelations error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi liên kết quan hệ' });
    }
};

// Xem trước một thay đổi quan hệ: trả về lỗi/cảnh báo/thông báo và các thay đổi đời, không ghi gì.
const previewRelations = async (req, res) => {
    try {
        const body = req.body || {};
        const target = await loadLinkTarget(req, res, body);
        if (!target) return undefined;
        const { person, permission } = target;

        const evaluation = await service.link(person, body, readOverrideOptions(body, req.user, permission.scope), true);

        const publicList = (items = []) => successExtras({ notices: items }).notices;
        return res.json({
            success: true,
            preview: true,
            can_save: evaluation.ok || Boolean(evaluation.requiresConfirmation),
            requires_confirmation: Boolean(evaluation.requiresConfirmation),
            reason_required: Boolean(evaluation.reasonRequired),
            message: evaluation.message || null,
            blocking: publicList(evaluation.blocking),
            confirm: publicList(evaluation.confirm),
            notices: publicList(evaluation.notices),
            generation_changes: successExtras(evaluation).generation_changes,
        });
    } catch (error) {
        if (error instanceof RelationError) {
            const result = error.relationResult;
            return res.json({
                success: true,
                preview: true,
                can_save: false,
                requires_confirmation: false,
                message: result?.message,
                blocking: [{ code: result?.code, severity: 'error', message: result?.message }],
                confirm: [],
                notices: [],
                generation_changes: [],
            });
        }
        console.error('previewRelations error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi kiểm tra quan hệ' });
    }
};

const createFamily = async (req, res) => {
    try {
        await ensureFamilyRelationshipColumns();
        const permission = await assertTreeMutationPermission(req, {
            action: 'create_family',
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }
        const body = req.body || {};
        if (lacksTargetClan(req, body)) return res.status(400).json(MISSING_CLAN);
        const clanId = await resolveManagedClanId(req, body);
        if (clanId == null) {
            return res.status(404).json({ success: false, message: 'Không xác định được dòng họ.' });
        }
        const fatherId = parseNullableId(body.father_id ?? body.father_person_id);
        const motherId = parseNullableId(body.mother_id ?? body.mother_person_id);
        if (!fatherId && !motherId) {
            return res.status(400).json({ success: false, message: 'Cần có cha hoặc mẹ để tạo gia đình.' });
        }

        const { familyId, result } = await service.createFamily(
            clanId, fatherId, motherId, body, readOverrideOptions(body, req.user, permission.scope)
        );

        emitTreeUpdated(req, clanId, {
            action: 'family_created',
            family_id: familyId,
        });

        return res.status(201).json({ success: true, family_id: familyId, ...successExtras(result) });
    } catch (error) {
        if (error instanceof RelationError) return respondRelationError(res, error);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('createFamily error:', error);
        return res.status(500).json({ success: false, message: 'Không tạo được gia đình.' });
    }
};

const updateFamily = async (req, res) => {
    try {
        await ensureFamilyRelationshipColumns();
        const familyId = Number(req.params.familyId);
        if (!Number.isFinite(familyId)) {
            return res.status(400).json({ success: false, message: 'Mã gia đình không hợp lệ.' });
        }

        const current = await service.familyContext(familyId);
        if (!current) return res.status(404).json({ success: false, message: 'Không tìm thấy gia đình.' });

        const permission = await assertTreeMutationPermission(req, {
            action: 'update_family',
            affectedPersonIds: [current.father_id, current.mother_id].filter(Boolean),
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }

        if (isManager(req.user)) {
            const managerClanId = await getManagerClanId(req.user.id);
            if (Number(current.clan_id) !== Number(managerClanId)) {
                return res.status(403).json({ success: false, message: 'Chỉ được sửa gia đình trong cùng dòng họ.' });
            }
        }

        const body = req.body || {};
        const result = await service.updateFamily(
            current.clan_id, familyId, body, readOverrideOptions(body, req.user, permission.scope)
        );

        emitTreeUpdated(req, current.clan_id, {
            action: 'family_updated',
            family_id: familyId,
        });

        return res.json({ success: true, family_id: familyId, ...successExtras(result) });
    } catch (error) {
        if (error instanceof RelationError) return respondRelationError(res, error);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('updateFamily error:', error);
        return res.status(500).json({ success: false, message: 'Không cập nhật được gia đình.' });
    }
};

const addFamilyChild = async (req, res) => {
    try {
        await ensureFamilyRelationshipColumns();
        const familyId = Number(req.params.familyId);
        const body = req.body || {};
        const childId = parseNullableId(body.person_id ?? body.child_id);
        if (!Number.isFinite(familyId) || !childId) {
            return res.status(400).json({ success: false, message: 'Mã gia đình hoặc mã người không hợp lệ.' });
        }
        const permission = await assertTreeMutationPermission(req, {
            action: 'add_family_child',
            affectedPersonIds: [childId],
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }

        const family = await service.familyContext(familyId);
        if (!family) return res.status(404).json({ success: false, message: 'Không tìm thấy gia đình.' });
        if (isManager(req.user)) {
            const managerClanId = await getManagerClanId(req.user.id);
            if (Number(family.clan_id) !== Number(managerClanId)) {
                return res.status(403).json({ success: false, message: 'Chỉ được sửa gia đình trong cùng dòng họ.' });
            }
        }

        const result = await service.addChild(
            family.clan_id, familyId, childId, body, readOverrideOptions(body, req.user, permission.scope)
        );

        emitTreeUpdated(req, family.clan_id, {
            action: 'family_child_added',
            family_id: familyId,
            person_id: childId,
        });
        return res.status(201).json({ success: true, family_id: familyId, person_id: childId, ...successExtras(result) });
    } catch (error) {
        if (error instanceof RelationError) return respondRelationError(res, error);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('addFamilyChild error:', error);
        return res.status(500).json({ success: false, message: 'Không thêm được con vào gia đình.' });
    }
};

module.exports = { linkRelations, previewRelations, createFamily, updateFamily, addFamilyChild };
