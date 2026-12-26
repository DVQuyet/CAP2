const { refreshAccountSession } = require('../../shared/utils/accountSession');
const { treeChanged } = require('../../shared/treeUpdate.controller');
const { disconnectAccountSockets } = require('../../shared/utils/realtime');

// Chỉ hồ sơ đã gắn với người trên cây mới có person_clan_id. Tài khoản mới sẽ
// làm cây thay đổi ở bước hoàn thiện hồ sơ. Gọi sau commit, không gửi dữ liệu tài khoản.
function notifyActivation(req, treeClanId) {
    if (treeClanId) return treeChanged(req, 'person_updated', () => treeClanId);
}

function finishPasswordInvite(req, accountId, treeClanId) {
    refreshAccountSession(req, accountId);
    return notifyActivation(req, treeClanId);
}

function finishSocialLink(req, result) {
    disconnectAccountSockets(req, result.user.id);
    return notifyActivation(req, result.treeClanId);
}

module.exports = { finishPasswordInvite, finishSocialLink };
