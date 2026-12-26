const { db } = require('./common.service');

const success = body => ({ body });
const created = body => ({ status: 201, body });
const failure = (status, message) => ({ status, body: { success: false, message } });

// Mỗi nghiệp vụ tự quyết định thời điểm bắt đầu và commit.
async function withManagerConnection(run, onError) {
    const connection = await db.getConnection();
    try {
        return await run(connection);
    } catch (error) {
        try { await connection.rollback(); } catch (_) {}
        return onError(error);
    } finally {
        connection.release();
    }
}

module.exports = { success, created, failure, withManagerConnection };
