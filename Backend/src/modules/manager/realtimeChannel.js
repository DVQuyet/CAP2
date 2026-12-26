// Kênh realtime mà service dùng, để service không phải đụng tới req.
const { disconnectAccountSockets } = require('../../shared/utils/realtime');

function realtime(req) {
    return {
        emitToAccount(accountId, eventName, payload) {
            if (!req?.app?.locals?.emitToAccount || !accountId) return;
            req.app.locals.emitToAccount(accountId, eventName, payload);
        },
        emitToClan(clanId, eventName, payload) {
            if (!req?.app?.locals?.emitToClan || !clanId) return;
            req.app.locals.emitToClan(clanId, eventName, payload);
        },
        disconnectAccount: id => disconnectAccountSockets(req, id),
    };
}

module.exports = { realtime };
