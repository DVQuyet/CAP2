const path = require('node:path');
const { buildContentDisposition } = require('./contentDisposition');
const { hasImageStructure, hasVideoTrack } = require('./fileStructure');

const HEAD_BYTES = 65536;
// Đuôi được nhận khi tải lên, theo nhóm nội dung. Đuôi và nội dung phải cùng nhóm.
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.jfif', '.png', '.gif', '.webp']);
const PLAYABLE_EXTENSIONS = new Set(['.wav', '.ogg', '.oga', '.opus', '.flac', '.mp3', '.aac', '.webm', '.weba',
    '.mp4', '.m4v', '.mov', '.m4a']);
const AUDIO_ONLY_EXTENSIONS = new Set(['.m4a', '.weba']);

const tag = (bytes, offset, size = 4) => bytes.toString('latin1', offset, offset + size);
const startsWith = (bytes, hex) => bytes.subarray(0, hex.length / 2).toString('hex') === hex;

function imageType(bytes) {
    if (startsWith(bytes, 'ffd8ff') && bytes[3] >= 192) return 'image/jpeg';
    if (startsWith(bytes, '89504e470d0a1a0a0000000d49484452')) return 'image/png';
    if (['GIF87a', 'GIF89a'].includes(tag(bytes, 0, 6))) return 'image/gif';
    if (tag(bytes, 0) === 'RIFF' && tag(bytes, 8) === 'WEBP' && /^VP8[ LX]$/.test(tag(bytes, 12))) return 'image/webp';
    return null;
}

function soundType(bytes) {
    if (tag(bytes, 0) === 'RIFF' && tag(bytes, 8) === 'WAVE') return 'audio/wav';
    if (startsWith(bytes, '4f67675300')) return 'audio/ogg';
    if (tag(bytes, 0) === 'fLaC') return 'audio/flac';
    if (tag(bytes, 0, 3) === 'ID3' && bytes[3] >= 2 && bytes[3] <= 4 && bytes.length >= 10) return 'audio/mpeg';
    if (bytes.length >= 7 && bytes[0] === 255 && (bytes[1] & 246) === 240) return 'audio/aac';
    // Khung MPEG: layer III (hoặc II), bitrate và tần số lấy mẫu không phải giá trị dành riêng.
    if (bytes.length >= 4 && bytes[0] === 255 && (bytes[1] & 230) === 226 && (bytes[1] & 24) !== 8
        && (bytes[2] & 240) !== 240 && (bytes[2] & 12) !== 12) return 'audio/mpeg';
    return null;
}

function webmType(bytes, audioHint) {
    if (!startsWith(bytes, '1a45dfa3') || !bytes.subarray(0, 256).includes(Buffer.from('4282847765626d', 'hex'))) return null;
    const head = bytes.subarray(0, HEAD_BYTES);
    if (['V_VP', 'V_AV1', 'V_MPEG'].some((codec) => head.includes(codec))) return 'video/webm';
    return audioHint || head.includes('A_OPUS') || head.includes('A_VORBIS') ? 'audio/webm' : 'video/webm';
}

// HEIC/AVIF cũng là ftyp nhưng brand không nằm trong danh sách nên bị loại.
function isoMediaType(bytes, audioHint) {
    if (bytes.length < 16 || tag(bytes, 4) !== 'ftyp') return null;
    const size = bytes.readUInt32BE(0);
    if (size < 16 || size > bytes.length || size % 4) return null;
    const brand = tag(bytes, 8);
    if (brand === 'qt  ') return 'video/quicktime';
    if (/^M4[AB] $/.test(brand)) return 'audio/mp4';
    if (!/^(?:iso[m2-9]|mp4[12]|avc1|hvc1|dash|MSNV|M4V |3g[p2][0-9a-z])$/.test(brand)) return null;
    return audioHint ? 'audio/mp4' : 'video/mp4';
}

// Loại thật của file, chỉ dựa vào chữ ký trong nội dung. Tên file chỉ giúp phân biệt mp4/webm chỉ có tiếng;
// không dùng mimetype từ multipart hay từ bản ghi cũ. Không nhận ra thì trả null.
function detectType(name, bytes, audioOnly = false) {
    if (!Buffer.isBuffer(bytes) || !bytes.length) return null;
    const ext = path.extname(String(name || '')).toLowerCase();
    const audioHint = audioOnly || AUDIO_ONLY_EXTENSIONS.has(ext);
    const type = imageType(bytes) || soundType(bytes) || webmType(bytes, audioHint) || isoMediaType(bytes, audioHint)
        || (/^%PDF-[12]\.\d/.test(tag(bytes, 0, 8)) ? 'application/pdf' : null);
    return type && (!audioOnly || type.startsWith('audio/')) ? type : null;
}

// Kiểm file tải lên: đuôi phải nằm trong danh sách và cùng nhóm (ảnh / âm thanh, video) với nội dung.
// Không bắt đúng từng đuôi: ảnh lưu từ Zalo, Facebook hay tên .jpg mà nội dung WebP; Firefox ghi âm ra Ogg.
function uploadType(name, bytes, audioOnly = false) {
    const type = detectType(name, bytes, audioOnly);
    if (!type || type === 'application/pdf' || !hasImageStructure(type, bytes)) return null;
    // detectType coi mọi MP4 là âm thanh khi audioOnly; ở đây có đủ tệp nên xem được có rãnh hình không.
    if (audioOnly && type === 'audio/mp4' && hasVideoTrack(bytes)) return null;
    const ext = path.extname(String(name || '')).toLowerCase();
    return (type.startsWith('image/') ? IMAGE_EXTENSIONS : PLAYABLE_EXTENSIONS).has(ext) ? type : null;
}

function setFileHeaders(res, name, type, length) {
    const inline = /^(image|audio|video)\//.test(type);
    res.setHeader('Content-Type', type || 'application/octet-stream');
    res.setHeader('Content-Length', length);
    res.setHeader('Content-Disposition', buildContentDisposition(inline ? 'inline' : 'attachment', name));
    // Nội dung theo id không đổi. Chỉ trình duyệt của người xem được giữ, để mở lại cây không tải lại mọi ảnh từ DB.
    res.setHeader('Cache-Control', inline ? 'private, max-age=3600' : 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
}

module.exports = { HEAD_BYTES, detectType, uploadType, setFileHeaders };
