const { disconnectAccountSockets } = require('../../shared/utils/realtime');
const { RelationError } = require('../genealogy/relationCommand.service');
const { withManagerConnection } = require('./managerOperation.service');
const members = require('./member.service');
const { MemberUpdateError } = members;
const relations = require('./memberRelations.service');
const archives = require('./memberArchive.service');

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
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
        return send(res, result);
    } catch (error) {
        console.error('archiveMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi lưu trữ thành viên' });
    }
}

async function deleteArchivedMemberPermanently(req, res) {
    return withManagerConnection(async conn => {
        const result = await archives.deleteArchivedMemberPermanently(conn, req.user, req.params);
        return send(res, result);
    }, error => {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('deleteArchivedMemberPermanently error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi xóa vĩnh viễn bản ghi lưu trữ' });
    });
}

async function deleteAllArchivedMembersPermanently(req, res) {
    return withManagerConnection(async conn => {
        const result = await archives.deleteAllArchivedMembersPermanently(conn, req.user);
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
        return send(res, result);
    } catch (error) {
        if (error instanceof MemberUpdateError) return res.status(error.status).json(error.body);
        console.error('restoreArchivedMember error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi phục hồi thành viên' });
    }
}

async function createMember(req, res) {
    try {
        return send(res, await members.createMember(req.user, req.body));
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
        const result = await members.updateMemberByManager(req.user, req.params.id, req.body,
            id => disconnectAccountSockets(req, id));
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
