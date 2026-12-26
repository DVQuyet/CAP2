const { db } = require('./common.service');

const success = body => ({ body });
const created = body => ({ status: 201, body });
const failure = (status, message) => ({ status, body: { success: false, message } });

// release() cho nghiệp vụ trả kết nối sớm (sau commit, trước khi gửi thông báo); đã trả thì không rollback nữa.
async function withManagerConnection(run, onError) {
    let connection;
    const release = () => { connection?.release(); connection = null; };
    try {
        connection = await db.getConnection();
        return await run(connection, release);
    } catch (error) {
        if (connection) await connection.rollback().catch(err => console.error('manager rollback', err));
        return onError(error);
    } finally {
        release();
    }
}

module.exports = { success, created, failure, withManagerConnection };
