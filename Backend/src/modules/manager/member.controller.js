const { isAdmin, isManager } = require('../../config/permissions');
const { disconnectAccountSockets } = require('../../shared/utils/realtime');
const { emitTreeUpdated } = require('../../socket/treeRealtime');
const { RelationError } = require('../genealogy/relationCommand.service');
const { withManagerConnection } = require('./managerOperation.service');
const members = require('./member.service');
const { MemberUpdateError } = members;
const relations = require('./memberRelations.service');
const archives = require('./memberArchive.service');
const { getManagerClanId, getManagedMemberFullContext } = require('./managerClan.service');

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
}

const saved = result => !result.status || result.status < 300;

// Ghi xong mới gọi: tăng số phiên bản cây và báo socket cho từng dòng họ liên quan.
// Tìm dòng họ lỗi thì chỉ ghi log, vì dữ liệu đã lưu và phản hồi vẫn phải là thành công.
async function treeChanged(req, action, findClanIds) {
    try {
        const ids = [].concat(await findClanIds()).map(Number).filter(id => Number.isInteger(id) && id > 0);
        [...new Set(ids)].forEach(clanId => emitTreeUpdated(req, clanId, { action }));
    } catch (error) {
        console.error('treeChanged error:', error);
    }
}

const clanOfAccount = async accountId => (await getManagedMemberFullContext(Number(accountId)))?.clan_id;

// Dòng họ của các bản ghi trong kho lưu trữ mà người gọi được thấy; archiveId rỗng là lấy cả kho.
async function archivedClanIds(user, archiveId = null) {
    const { body } = await archives.getArchivedMembers(user);
    return (body.items || [])
        .filter(item => archiveId === null || Number(item.id) === Number(archiveId))
        .map(item => item.clan_id);
}

async function getMemberRelations(req, res) {
    try {
        const result = await relations.getMemberRelations(req.user, req.params.id);
        return send(res, result);
    } catch (error) {
        console.error('getMemberRelations error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy quan hệ thành viên' });
    }
}

async function updateMemberRelations(req, res) {
    try {
        const result = await relations.updateMemberRelations(req.user, req.params.id, req.body);
        if (saved(result)) await treeChanged(req, 'relations_updated', () => clanOfAccount(req.params.id));
        return send(res, result);
    } catch (error) {
        if (error instanceof RelationError) return send(res, relations.relationFailure(error.relationResult));
        console.error('updateMemberRelations error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lưu quan hệ' });
    }
}

async function getAllMembers(req, res) {
    try {
        const result = await members.getAllMembers(req.user);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('getAllMembers error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy danh sách thành viên' });
    }
}

async function createTemporaryTreeEditKey(req, res) {
    try {
        const result = await members.createTemporaryTreeEditKey(req.user, req.body);
        return send(res, result);
    } catch (error) {
        console.error('createTemporaryTreeEditKey error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi tạo khóa chỉnh sửa tạm thời' });
    }
}

async function getActiveTreeEditKeys(req, res) {
    try {
        const result = await members.getActiveTreeEditKeys(req.user, req.params, req.query);
        return send(res, result);
    } catch (error) {
        console.error('getActiveTreeEditKeys error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lấy danh sách khóa chỉnh sửa tạm thời' });
    }
}

async function getArchivedMembers(req, res) {
    try {
        const result = await archives.getArchivedMembers(req.user);
        return send(res, result);
    } catch (error) {
        console.error('getArchivedMembers error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lấy kho lưu trữ thành viên' });
    }
}

async function archiveMember(req, res) {
    try {
        const result = await archives.archiveMember(req.user, req.params, req.body,
            id => disconnectAccountSockets(req, id));
        if (saved(result)) await treeChanged(req, 'person_archived', () => clanOfAccount(req.params.id));
        return send(res, result);
    } catch (error) {
        console.error('archiveMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lưu trữ thành viên' });
    }
}

async function deleteArchivedMemberPermanently(req, res) {
    return withManagerConnection(async conn => {
        const clanIds = await archivedClanIds(req.user, req.params.id);
        const result = await archives.deleteArchivedMemberPermanently(conn, req.user, req.params);
        if (saved(result)) await treeChanged(req, 'person_deleted', () => clanIds);
        return send(res, result);
    }, error => {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('deleteArchivedMemberPermanently error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa vĩnh viễn bản ghi lưu trữ' });
    });
}

async function deleteAllArchivedMembersPermanently(req, res) {
    return withManagerConnection(async conn => {
        const clanIds = await archivedClanIds(req.user);
        const result = await archives.deleteAllArchivedMembersPermanently(conn, req.user);
        if (saved(result)) await treeChanged(req, 'person_deleted', () => clanIds);
        return send(res, result);
    }, error => {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('deleteAllArchivedMembersPermanently error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa tất cả bản ghi lưu trữ' });
    });
}

async function restoreArchivedMember(req, res) {
    try {
        const result = await archives.restoreArchivedMember(req.user, req.params);
        if (saved(result)) await treeChanged(req, 'person_restored', () => clanOfAccount(result.body.account_id));
        return send(res, result);
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('restoreArchivedMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi phục hồi thành viên' });
    }
}

async function createMember(req, res) {
    try {
        const result = await members.createMember(req.user, req.body);
        // Cùng cách xác định dòng họ như members.createMember: quản lý thì họ của mình, admin thì họ gửi lên.
        if (saved(result)) {
            await treeChanged(req, 'person_created', () => (isManager(req.user) ? getManagerClanId(req.user.id) : req.body?.clan_id));
        }
        return send(res, result);
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('createMember error:', error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Email đã tồn tại trong hệ thống' });
        }
        return res.status(500).json({ success: false, message: 'Lỗi tạo thành viên' });
    }
}

async function getMemberDetail(req, res) {
    try {
        const result = await members.getMemberDetail(req.user, req.params.id);
        return send(res, result);
    } catch (error) {
        console.error('getMemberDetail error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy chi tiết thành viên' });
    }
}

async function updateMemberByManager(req, res) {
    try {
        // Admin chuyển người sang họ khác: cây của họ cũ cũng đổi, nên đọc họ cũ trước khi ghi.
        const moving = isAdmin(req.user) && Object.hasOwn(req.body || {}, 'clan_id');
        const clanBefore = moving ? await clanOfAccount(req.params.id) : null;
        const result = await members.updateMemberByManager(req.user, req.params.id, req.body,
            id => disconnectAccountSockets(req, id));
        if (saved(result)) await treeChanged(req, 'person_updated', () => [clanBefore, result.body.member?.clan_id]);
        return send(res, result);
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        if (error instanceof RelationError) {
            return send(res, relations.relationFailure(error.relationResult));
        }
        console.error('updateMemberByManager error:', error);
        res.status(500).json({ success: false, message: 'Lỗi cập nhật thành viên' });
    }
}

module.exports = {
    getMemberRelations,
    updateMemberRelations,
    getAllMembers,
    createTemporaryTreeEditKey,
    getActiveTreeEditKeys,
    getArchivedMembers,
    archiveMember,
    deleteArchivedMemberPermanently,
    deleteAllArchivedMembersPermanently,
    restoreArchivedMember,
    createMember,
    getMemberDetail,
    updateMemberByManager,
};
