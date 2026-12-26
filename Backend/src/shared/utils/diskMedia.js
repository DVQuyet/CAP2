const fs = require('node:fs/promises');
const path = require('node:path');
const { HEAD_BYTES, detectType, setFileHeaders } = require('./fileTypes');

async function readHead(location) {
    const handle = await fs.open(location, 'r');
    try {
        const stat = await handle.stat();
        if (!stat.isFile()) return null;
        const head = Buffer.alloc(Math.min(stat.size, HEAD_BYTES));
        const { bytesRead } = await handle.read(head, 0, head.length, 0);
        return { head: head.subarray(0, bytesRead), size: stat.size };
    } finally {
        await handle.close();
    }
}

// Gửi file trên đĩa sau khi nhận diện nội dung. sendFile lo Range (iPhone cần để phát video/ghi âm) và 304.
async function streamFile(res, location, { audioOnly = false, publicImage = false } = {}) {
    if (!location) return res.sendStatus(404);
    let file;
    try {
        file = await readHead(location);
    } catch (error) {
        if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) throw error;
    }
    if (!file) return res.sendStatus(404);
    const name = path.basename(location);
    const type = detectType(name, file.head, audioOnly);
    if ((publicImage && !type?.startsWith('image/')) || (audioOnly && !type)) return res.sendStatus(404);
    setFileHeaders(res, name, type, file.size);
    return new Promise((resolve, reject) => {
        res.sendFile(location, { cacheControl: false }, (error) => {
            // Người xem đóng trang giữa chừng không phải lỗi máy chủ.
            if (!error || res.headersSent || error.code === 'ECONNABORTED') return resolve();
            return reject(error);
        });
    });
}

module.exports = { streamFile };
