const { assertTreeMutationPermission, fmtSqlDate } = require('../manager/common.service');
const { MISSING_CLAN, assertCanManagePersonId, lacksTargetClan, resolveManagedClanId } = require('../manager/managerClan.service');
const { ensurePeopleTreeLayoutColumns } = require('./familyRelation.service');
const { RelationError, relationResultPayload, successExtras } = require('./relationCommand.service');
const { TreeInputError } = require('./treeInput');
const { hideFromLimitedEditor } = require('./limitedEditResult');
const people = require('./treePerson.service');
const { linkRelations, previewRelations, createFamily, updateFamily, addFamilyChild } = require('./treeRelations.controller');
const { updatePersonPosition, saveTreeLayout, saveTreeLayoutBatch } = require('./treeLayout.controller');
const { getMediaUrlById } = require('../../shared/utils/media');
const { refreshAccountSession } = require('../../shared/utils/accountSession');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { emitTreeUpdated } = require('../../socket/treeRealtime');

const asIs = (payload) => payload;
const PERSON_CREATED_MESSAGES = {
    1: 'Đã tạo người còn sống trong gia phả',
    0: 'Đã tạo người đã mất trong gia phả',
    null: 'Đã tạo người trong gia phả. Chưa rõ tình trạng sống.',
};

async function inputError(res, error, view = asIs) {
    if (error instanceof TreeInputError) return res.status(error.status).json(error.payload);
    return res.status(error.status).json(await view(relationResultPayload(error.relationResult)));
}

// Người dùng khóa sửa tạm chỉ nhận những gì cây của họ đang có: không email đăng nhập, không trạng thái tài khoản/kiểm duyệt.
const MANAGER_ONLY_FIELDS = ['account_email', 'account_status', 'pending_bio', 'moderation_status', 'moderation_reason'];

function personPayload(updated, scope) {
    if (!updated) return null;
    const person = { ...updated, birth_date: fmtSqlDate(updated.birth_date), death_date: fmtSqlDate(updated.death_date) };
    if (scope === 'limited') MANAGER_ONLY_FIELDS.forEach((field) => delete person[field]);
    return person;
}

const createPerson = async (req, res) => {
    try {
        const permission = await assertTreeMutationPermission(req, { action: 'create_person' });
        if (!permission.ok) return res.status(permission.status).json({ success: false, message: permission.message });

        const body = req.body || {};
        if (lacksTargetClan(req, body)) return res.status(400).json(MISSING_CLAN);
        await ensurePeopleTreeLayoutColumns();
        const clanId = await resolveManagedClanId(req, body);

        if (clanId == null) {
            return res.status(404).json({
                success: false,
                message: 'Không xác định được dòng họ cần quản lý',
            });
        }

        const { personId, accountId, shouldCreateAccount, livingStatus, relationResult } = await people.create(
            clanId, body, req.user, permission.scope, id => getMediaUrlById(req, id)
        );
        emitTreeUpdated(req, clanId, {
            action: 'person_created',
            person_id: personId,
        });

        return res.status(201).json({
            success: true,
            message: shouldCreateAccount
                ? 'Đã tạo người trong gia phả và tài khoản đăng nhập'
                : PERSON_CREATED_MESSAGES[livingStatus],
            person_id: personId,
            account_id: accountId,
            ...successExtras(relationResult),
        });
    } catch (error) {
        if (error instanceof TreeInputError || error instanceof RelationError) return inputError(res, error);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('createPerson error:', error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({
                success: false,
                message: 'Email hoặc liên kết tài khoản đã tồn tại',
            });
        }

        return res.status(error.status || 500).json({ success: false, message: 'Lỗi tạo người trong gia phả' });
    }
};

const updateTreePerson = async (req, res) => {
    let view = asIs;
    try {
        await ensurePeopleTreeLayoutColumns();
        const personId = Number(req.params.id);
        const permission = await assertTreeMutationPermission(req, {
            action: 'update_person',
            affectedPersonIds: [personId],
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }
        if (permission.scope === 'limited') view = (payload) => hideFromLimitedEditor(permission.clanId, req.user, payload);
        const gate = await assertCanManagePersonId(req, personId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });

        const { updated, clanIds, relationResult, roleChangedAccountId } = await people.update(
            personId, req.body || {}, req.user, permission.scope, id => getMediaUrlById(req, id)
        );
        refreshAccountSession(req, roleChangedAccountId);
        // Chuyển dòng họ thì cả cây cũ lẫn cây mới đều phải tải lại.
        clanIds.forEach((clanId) => emitTreeUpdated(req, clanId, { action: 'person_updated', person_id: personId }));

        return res.json({
            success: true,
            message: 'Da cap nhat thanh vien',
            person: personPayload(updated, permission.scope),
            ...(await view(successExtras(relationResult))),
        });
    } catch (error) {
        if (error instanceof TreeInputError || error instanceof RelationError) return inputError(res, error, view);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('updateTreePerson error:', error);
        res.status(500).json({ success: false, message: 'Loi cap nhat nguoi trong gia pha' });
    }
};

const deleteTreePerson = async (req, res) => {
    try {
        const personId = Number(req.params.id);
        const permission = await assertTreeMutationPermission(req, {
            action: 'delete_person',
            affectedPersonIds: [personId],
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }
        const gate = await assertCanManagePersonId(req, personId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });
        const { clanId, accountId } = await people.archive(personId, req.user);
        refreshAccountSession(req, accountId);

        emitTreeUpdated(req, clanId, {
            action: 'person_deleted',
            person_id: personId,
        });

        return res.json({
            success: true,
            person_id: personId,
            archived: true,
            message: 'Thành viên đã được tự động chuyển vào Kho lưu trữ thành viên để có thể phục hồi sau này.',
        });
    } catch (error) {
        if (error instanceof TreeInputError) return inputError(res, error);
        console.error('deleteTreePerson error:', error);
        res.status(500).json({ success: false, message: 'Loi xoa nguoi khoi gia pha' });
    }
};

module.exports = {
    createPerson,
    linkRelations,
    previewRelations,
    updateTreePerson,
    updatePersonPosition,
    saveTreeLayout,
    saveTreeLayoutBatch,
    createFamily,
    updateFamily,
    addFamilyChild,
    deleteTreePerson,
};
