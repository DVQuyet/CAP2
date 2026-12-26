const { invalidateAccountCache } = require('../../middleware/authMiddleware');
const { isAdmin, isManager } = require('../../config/permissions');
const { ensureArchivedMembersTable } = require('./archive.service');
const { deletePersonCompletely } = require('./common.service');
const { assertCanManageAccount, canManageTarget, getManagerClanId } = require('./managerClan.service');
const { withRelationTransaction } = require('../genealogy/relationCommand.service');
const { success, failure } = require('./managerOperation.service');
const { MemberUpdateError } = require('./member.service');
const archives = require('./memberArchive.repository');

const extractArchivedPersonId = (archived) => {
    if (archived?.person_id) return Number(archived.person_id);
    try {
        const obj = typeof archived?.person_json === 'string' ? JSON.parse(archived.person_json || 'null') : archived?.person_json;
        return obj?.id ? Number(obj.id) : null;
    } catch (_) {
        return null;
    }
};

const purgeArchivedMemberRows = async({ rows, connection, people }) => {
    let deletedArchives = 0;
    const deletedAccountIds = [];
    const deletedPersonIds = [];

    for (const row of rows) {
        const archiveId = Number(row.id);
        const accountId = Number(row.account_id);
        const personId = extractArchivedPersonId(row);

        if (people.delete(personId)) {
            await deletePersonCompletely(personId, { deleteAccounts: true, connection });
            deletedPersonIds.push(personId);
        }

        if (Number.isFinite(accountId) && accountId > 0) {
            const [accDelete] = await archives.purgeAccount(connection, accountId);
            if ((accDelete?.affectedRows || 0) > 0) deletedAccountIds.push(accountId);
        }

        const [archiveDelete] = await archives.deleteArchive(connection, archiveId);
        deletedArchives += archiveDelete?.affectedRows || 0;
    }

    return { deletedArchives, deletedAccountIds, deletedPersonIds };
};

async function getArchivedMembers(user) {
    await ensureArchivedMembersTable();
    let clanId = null;
    if (isManager(user)) {
        clanId = await getManagerClanId(user.id);
        if (clanId === null) {
            return failure(404, 'Không xác định được clan của manager');
        }
    }
    const [rows] = await archives.listArchives(clanId);
    const items = rows.map(({ person_id, display_name, ...row }) => ({
        ...row,
        account_json: row.email ? { email: row.email } : {},
        person_json: {
            id: person_id, display_name, surname: row.surname,
            middle_name: row.middle_name, first_name: row.first_name,
        },
    }));
    return success({ success: true, items });
}

async function archiveMember(user, params, body, disconnect) {
    await ensureArchivedMembersTable();
    const targetAccountId = Number(params.id);
    if (!Number.isFinite(targetAccountId)) {
        return failure(400, 'account_id không hợp lệ');
    }
    const reason = body?.reason ? String(body.reason).trim() : null;
    const gate = await withRelationTransaction(null, async conn => {
        const access = await assertCanManageAccount({ user }, targetAccountId, conn);
        if (!access.ok) return access;
        const { context } = access;
        const [personRows] = await archives.findPersonForArchive(conn, context.person_id);
        await archives.saveArchive(conn, targetAccountId, user.id, context, reason, personRows);

        return access;
    });
    if (!gate.ok) return failure(gate.status, gate.message);

    invalidateAccountCache(targetAccountId);
    disconnect(targetAccountId);
    return success({ success: true, message: 'Đã chuyển thành viên vào kho lưu trữ.' });
}

// Kho cũ có thể chứa tài khoản đã đổi vai trò hoặc người được cấp tài khoản sau lúc lưu.
async function checkArchiveAccess(user, rows, connection) {
    const personIds = rows.map(extractArchivedPersonId).filter(id => id > 0);
    const [people] = personIds.length ? await archives.lockPeople(connection, personIds) : [[]];
    const ids = new Set(people.map(person => Number(person.id)));
    if (isAdmin(user)) return ids;
    const clanId = await getManagerClanId(user.id, connection);
    if (clanId == null) throw new MemberUpdateError(404, { message: 'Không xác định được clan của manager' });
    if ([...rows, ...people].some(row => Number(row.clan_id) !== Number(clanId))) {
        throw new MemberUpdateError(403, { message: 'Chỉ được quản lý kho lưu trữ cùng dòng họ' });
    }
    const accountIds = rows.map(row => Number(row.account_id)).filter(id => id > 0);
    const [targets] = await archives.lockTargets(connection, accountIds, personIds);
    if (targets.some(target => !canManageTarget(user, target) || Number(target.clan_id) !== Number(clanId))) {
        throw new MemberUpdateError(403, { message: 'Manager chỉ được quản lý tài khoản thành viên cùng dòng họ.' });
    }
    return ids;
}

async function deleteArchivedMemberPermanently(connection, user, params) {
    await ensureArchivedMembersTable(connection);
    const archiveId = Number(params.id);
    if (!Number.isFinite(archiveId)) return failure(400, 'Mã lưu trữ không hợp lệ');

    await connection.beginTransaction();

    const [archivedRows] = await archives.lockForDeletion(connection, archiveId);
    if (!archivedRows.length) {
        await connection.rollback();
        return failure(404, 'Không tìm thấy bản ghi lưu trữ');
    }

    const people = await checkArchiveAccess(user, archivedRows, connection);
    const result = await purgeArchivedMemberRows({ people, rows: archivedRows, connection });
    await connection.commit();

    return success({
        success: true,
        message: 'Đã xóa vĩnh viễn khỏi kho lưu trữ và database.',
        deleted: result,
    });
}

async function deleteAllArchivedMembersPermanently(connection, user) {
    await ensureArchivedMembersTable(connection);
    let managerClanId = null;
    if (isManager(user)) {
        managerClanId = await getManagerClanId(user.id, connection);
        if (managerClanId == null) {
            return failure(404, 'Không xác định được clan của manager');
        }
    }

    await connection.beginTransaction();
    const [rows] = await archives.lockAllForDeletion(connection, managerClanId);
    if (!rows.length) {
        await connection.commit();
        return success({ success: true, message: 'Kho lưu trữ đã trống.', deleted: { deletedArchives: 0, deletedAccountIds: [], deletedPersonIds: [] } });
    }

    const people = await checkArchiveAccess(user, rows, connection);
    const result = await purgeArchivedMemberRows({ people, rows, connection });
    await connection.commit();

    return success({
        success: true,
        message: `Đã xóa vĩnh viễn ${result.deletedArchives} bản ghi khỏi kho lưu trữ và database.`,
        deleted: result,
    });
}

async function restoreArchivedMember(user, params) {
    await ensureArchivedMembersTable();
    const archiveId = Number(params.id);
    if (!Number.isFinite(archiveId)) return failure(400, 'Mã lưu trữ không hợp lệ');

    const accountId = await withRelationTransaction(null, async conn => {
        const [rows] = await archives.lockForRestore(conn, archiveId);
        if (!rows.length) throw new MemberUpdateError(404, { message: 'Không tìm thấy bản ghi lưu trữ' });
        await checkArchiveAccess(user, rows, conn);
        await archives.deleteArchive(conn, archiveId);
        return Number(rows[0].account_id);
    });
    invalidateAccountCache();
    return success({
        success: true,
        message: 'Phục hồi thành viên thành công.',
        account_id: accountId,
    });
}

module.exports = {
    getArchivedMembers,
    archiveMember,
    deleteArchivedMemberPermanently,
    deleteAllArchivedMembersPermanently,
    restoreArchivedMember,
};
