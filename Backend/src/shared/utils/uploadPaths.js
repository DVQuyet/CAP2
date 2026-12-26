const fs = require('node:fs');
const path = require('node:path');

function confinedPath(root, relative) {
    if (!relative || /[\\:\x00-\x1f]/.test(relative) || relative.includes('..')) return null;
    let file = root;
    for (const part of relative.split('/')) {
        if (!part || part.startsWith('.') || /[. ]$/.test(part) ||
            /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)) return null;
        file = path.join(file, part);
        // Không đi qua symlink/junction kể cả khi thư mục con trỏ ra ngoài.
        try {
            if (fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) return null;
        } catch { return null; }
    }
    return file;
}

function resolveLocalUploadPath(raw, backendRoot = path.resolve(__dirname, '../../..')) {
    if (typeof raw !== 'string' || /[\\\x00-\x1f]/.test(raw)) return null;
    const text = raw.split(/[?#]/, 1)[0];
    // Tách tiền tố trước khi giải mã, không để URL tự chuẩn hóa các đoạn ../
    const relative = text.replace(/^(?:https?:\/\/[^/]+\/|\/)?uploads\//i, '');
    try {
        return confinedPath(path.join(backendRoot, 'uploads'), decodeURIComponent(relative));
    } catch { return null; }
}

function recordingPath(root, raw) {
    if (typeof raw !== 'string') return null;
    const relative = raw.replace(/^(?:Backend\/)?storage\//, '');
    if (!/^recordings\/[^/]+$/.test(relative)) return null;
    return confinedPath(root, relative);
}

module.exports = { resolveLocalUploadPath, recordingPath };
