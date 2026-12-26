const { realtime } = require('./realtimeChannel');
const moderation = require('./moderation.service');
const { getPrivateMemoryUsage: loadPrivateMemoryUsage } = require('./memoryUsage.service');

function send(res, { status, body }) {
    return status ? res.status(status).json(body) : res.json(body);
}

async function getPendingUsers(req, res) {
    try {
        const result = await moderation.getPendingUsers(req.user);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('getPendingUsers error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy danh sách chờ' });
    }
}

async function approveUser(req, res) {
    const accountId = req.params.id;

    try {
        const result = await moderation.approveUser(req.user, accountId, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('approveUser error:', error);
        return res.status(error.status || 500).json({
            success: false,
            message: 'Lỗi phê duyệt',
        });
    }
}

async function rejectUser(req, res) {
    const accountId = req.params.id;
    const { reason } = req.body || {};

    try {
        const result = await moderation.rejectUser(req.user, accountId, reason, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('rejectUser error:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi từ chối',
        });
    }
}

async function getPendingPosts(req, res) {
    try {
        const result = await moderation.getPendingPosts(req.user);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('getPendingPosts error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy danh sách bài viết chờ duyệt' });
    }
}

async function approvePost(req, res) {
    const postId = req.params.id;

    try {
        const result = await moderation.approvePost(req.user, postId, req.body?.review_version, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('approvePost error:', error);
        return res.status(500).json({ success: false, message: 'Lỗi phê duyệt bài viết' });
    }
}

async function rejectPost(req, res) {
    const postId = req.params.id;
    const { reason } = req.body || {};

    try {
        const result = await moderation.rejectPost(req.user, postId, reason, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('rejectPost error:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi từ chối bài viết',
        });
    }
}

async function getPendingProfileUpdates(req, res) {
    try {
        const result = await moderation.getPendingProfileUpdates(req.user);
        if (result.status) return send(res, result);
        res.json(result.body);
    } catch (error) {
        console.error('getPendingProfileUpdates error:', error);
        res.status(500).json({ success: false, message: 'Lỗi lấy danh sách profile chờ duyệt' });
    }
}

async function approveProfileUpdate(req, res) {
    const personId = req.params.id;

    try {
        const result = await moderation.approveProfileUpdate(req.user, personId, req.body?.review_version, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('approveProfileUpdate error:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi phê duyệt hồ sơ',
        });
    }
}

async function rejectProfileUpdate(req, res) {
    const personId = req.params.id;
    const { reason } = req.body || {};

    try {
        const result = await moderation.rejectProfileUpdate(req.user, personId, reason, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('rejectProfileUpdate error:', error);
        return res.status(500).json({
            success: false,
            message: 'Lỗi từ chối hồ sơ',
        });
    }
}

async function getPendingMemories(req, res) {
    try {
        const result = await moderation.getPendingMemories(req.user, req.query, req.body);
        return send(res, result);
    } catch (error) {
        console.error('getPendingMemories error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải kỉ niệm chờ duyệt' });
    }
}

async function approveMemory(req, res) {
    try {
        const result = await moderation.approveMemory(req.user, req.params, req.body?.review_version, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('approveMemory error:', error);
        return res.status(500).json({ success: false, message: 'Không thể duyệt kỉ niệm' });
    }
}

async function rejectMemory(req, res) {
    try {
        const result = await moderation.rejectMemory(req.user, req.params, req.body, realtime(req));
        return send(res, result);
    } catch (error) {
        console.error('rejectMemory error:', error);
        return res.status(500).json({ success: false, message: 'Không thể từ chối kỉ niệm' });
    }
}

async function getPrivateMemoryUsage(req, res) {
    try {
        return send(res, await loadPrivateMemoryUsage(req.user, req.query));
    } catch (error) {
        console.error('getPrivateMemoryUsage error:', error);
        return res.status(500).json({ success: false, message: 'Không thể tải mức dùng kỷ niệm riêng tư' });
    }
}

module.exports = {
    getPrivateMemoryUsage,
    getPendingUsers,
    approveUser,
    rejectUser,
    getPendingPosts,
    approvePost,
    rejectPost,
    getPendingProfileUpdates,
    approveProfileUpdate,
    rejectProfileUpdate,
    getPendingMemories,
    approveMemory,
    rejectMemory,
};
