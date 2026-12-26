const fs = require('node:fs');
const path = require('node:path');

const BACKEND_ROOT = path.resolve(__dirname, '../../..');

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

// Đường dẫn con trong /uploads của một URL (đã giải mã), hoặc null khi URL không trỏ vào /uploads.
// Tách tiền tố trước khi giải mã, không để URL tự chuẩn hóa các đoạn ../
function uploadRelativePath(raw) {
    if (typeof raw !== 'string' || /[\\\x00-\x1f]/.test(raw)) return null;
    const match = /^(?:https?:\/\/[^/]+\/|\/)?uploads\/(.+)$/i.exec(raw.trim().split(/[?#]/, 1)[0]);
    try { return match && decodeURIComponent(match[1]); } catch { return null; }
}

function resolveLocalUploadPath(raw, backendRoot = BACKEND_ROOT) {
    const relative = uploadRelativePath(raw);
    return relative ? confinedPath(path.join(backendRoot, 'uploads'), relative) : null;
}

function recordingPath(root, raw) {
    if (typeof raw !== 'string') return null;
    const relative = raw.replace(/^(?:Backend\/)?storage\//, '');
    if (!/^recordings\/[^/]+$/.test(relative)) return null;
    return confinedPath(root, relative);
}

module.exports = { resolveLocalUploadPath, uploadRelativePath, recordingPath };
