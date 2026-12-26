class TreeInputError extends Error {
    constructor(status, payload) {
        super(payload.message);
        this.status = status;
        this.payload = payload;
    }
}

function reject(status, message) {
    throw new TreeInputError(status, { success: false, message });
}

function checkLimit({ ok, status, code, message, billing }) {
    if (!ok) throw new TreeInputError(status, { success: false, code, message, billing });
}

module.exports = { TreeInputError, reject, checkLimit };
