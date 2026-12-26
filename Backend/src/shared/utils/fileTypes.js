const path = require('node:path');
const { buildContentDisposition } = require('./contentDisposition');

// Đối chiếu chữ ký với phần mở rộng. Không dùng mimetype từ multipart hoặc bản ghi cũ.
function verifiedType(name, bytes, audioOnly = false) {
    if (!Buffer.isBuffer(bytes) || !bytes.length || !name || /[\\/\0:]/.test(name)) return null;
    const ext = path.extname(name).toLowerCase();
    const starts = (hex) => bytes.subarray(0, hex.length / 2).toString('hex') === hex;
    const tag = (offset, size = 4) => bytes.toString('latin1', offset, offset + size);
    const head = bytes.subarray(0, 65536);
    let type;
    switch (ext) {
        case '.jpg': case '.jpeg':
            type = starts('ffd8ff') && bytes[3] >= 192 && 'image/jpeg';
            break;
        case '.png':
            type = starts('89504e470d0a1a0a0000000d49484452') && 'image/png';
            break;
        case '.gif':
            type = ['GIF87a', 'GIF89a'].includes(tag(0, 6)) && 'image/gif';
            break;
        case '.webp':
            type = tag(0) === 'RIFF' && tag(8) === 'WEBP' && ['VP8 ', 'VP8L', 'VP8X'].includes(tag(12)) && 'image/webp';
            break;
        case '.pdf':
            type = /^%PDF-[12]\.\d/.test(tag(0, 8)) && 'application/pdf';
            break;
        case '.wav':
            type = tag(0) === 'RIFF' && tag(8) === 'WAVE' && 'audio/wav';
            break;
        case '.ogg': case '.oga': case '.opus':
            type = starts('4f67675300') && 'audio/ogg';
            break;
        case '.flac':
            type = tag(0) === 'fLaC' && 'audio/flac';
            break;
        case '.mp3':
            type = ((tag(0, 3) === 'ID3' && bytes[3] >= 2 && bytes[3] <= 4 && bytes.length >= 10)
                || (bytes.length >= 4 && bytes[0] === 255 && (bytes[1] & 230) === 226
                    && (bytes[1] & 24) !== 8 && (bytes[2] & 240) !== 240 && (bytes[2] & 12) !== 12)) && 'audio/mpeg';
            break;
        case '.aac':
            type = bytes.length >= 7 && bytes[0] === 255 && (bytes[1] & 246) === 240 && 'audio/aac';
            break;
        case '.webm': case '.weba':
            if (!starts('1a45dfa3') || !head.subarray(0, 256).includes(Buffer.from('4282847765626d', 'hex'))) return null;
            if (head.includes('V_VP') || head.includes('V_AV1')) type = 'video/webm';
            else type = audioOnly || ext === '.weba' || head.includes('A_OPUS') || head.includes('A_VORBIS')
                ? 'audio/webm' : 'video/webm';
            break;
        case '.mp4': case '.m4v': case '.mov': case '.m4a':
            type = isoMediaType(bytes, ext);
            break;
    }
    return type && (!audioOnly || type.startsWith('audio/')) ? type : null;
}

function isoMediaType(bytes, ext) {
    if (bytes.length < 16 || bytes.toString('latin1', 4, 8) !== 'ftyp') return null;
    const size = bytes.readUInt32BE(0);
    if (size < 16 || size > bytes.length || size % 4) return null;
    const brand = bytes.toString('latin1', 8, 12);
    if (ext === '.mov') return brand === 'qt  ' && 'video/quicktime';
    if (!/^(?:iso[m2-9]|mp4[12]|avc1|dash|MSNV|M4[AV] )$/.test(brand)) return null;
    if (ext === '.m4a') return brand !== 'M4V ' && 'audio/mp4';
    if (brand === 'M4A ') return ext === '.mp4' && 'audio/mp4';
    return ext === '.m4v' ? 'video/x-m4v' : 'video/mp4';
}

function setFileHeaders(res, name, type, length) {
    const inline = /^(image|audio|video)\//.test(type);
    res.setHeader('Content-Type', type || 'application/octet-stream');
    res.setHeader('Content-Length', length);
    res.setHeader('Content-Disposition', buildContentDisposition(inline ? 'inline' : 'attachment', name));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

module.exports = { verifiedType, setFileHeaders };
