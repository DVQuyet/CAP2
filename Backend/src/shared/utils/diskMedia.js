const fs = require('node:fs/promises');
const path = require('node:path');
const { verifiedType, setFileHeaders } = require('./fileTypes');

async function streamFile(res, location, { audioOnly = false, publicImage = false } = {}) {
    if (!location) return res.sendStatus(404);
    let handle;
    try {
        handle = await fs.open(location, 'r');
        const stat = await handle.stat();
        if (!stat.isFile()) return res.sendStatus(404);
        const header = Buffer.alloc(Math.min(stat.size, 65536));
        const { bytesRead } = await handle.read(header, 0, header.length, 0);
        const name = path.basename(location);
        const type = verifiedType(name, header.subarray(0, bytesRead), audioOnly);
        if ((publicImage && !type?.startsWith('image/')) || (audioOnly && !type)) return res.sendStatus(404);
        setFileHeaders(res, name, type, stat.size);
        const stream = handle.createReadStream({ start: 0 });
        handle = null; // Stream tự đóng file, kể cả khi người xem ngắt kết nối.
        res.once('close', () => stream.destroy());
        stream.on('error', () => res.destroy());
        return stream.pipe(res);
    } catch (error) {
        if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return res.sendStatus(404);
        throw error;
    } finally {
        await handle?.close();
    }
}

module.exports = { streamFile };
