// Kiểm cấu trúc tối thiểu của tệp vừa tải lên (có đủ nội dung trong bộ nhớ), sau khi fileTypes.js đã nhận diện chữ ký:
// tệp chỉ có vài byte chữ ký mà không có dữ liệu ảnh thì không phải ảnh. Không giải nén, không thay trình đọc ảnh.
// Chỉ dùng lúc tải lên; tệp đã lưu từ trước vẫn mở bình thường.
const tag = (bytes, at) => bytes.toString('latin1', at, at + 4);

// IHDR đủ dài, hai cạnh > 0 và có khối dữ liệu ảnh IDAT.
function pngOk(bytes) {
    if (bytes.length < 33 || !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20)) return false;
    for (let at = 33; at + 12 <= bytes.length; at += 12 + bytes.readUInt32BE(at)) {
        if (tag(bytes, at + 4) === 'IDAT') return true;
    }
    return false;
}

// Đi qua các đoạn tới khung ảnh SOF (C0–CF trừ C4, C8, CC); chiều cao 0 là hợp lệ theo chuẩn (ghi sau bằng DNL) nên chỉ xét chiều rộng.
function jpegOk(bytes) {
    for (let at = 2; at + 9 <= bytes.length;) {
        if (bytes[at] !== 0xff) return false;
        const marker = bytes[at + 1];
        if (marker === 0xff) { at += 1; continue; } // byte đệm
        if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { at += 2; continue; }
        if (marker === 0xd9 || marker === 0xda) return false;
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return bytes.readUInt16BE(at + 7) > 0;
        at += 2 + bytes.readUInt16BE(at + 2);
    }
    return false;
}

// Có ít nhất một khung ảnh (0x2C) với hai cạnh > 0.
function gifOk(bytes) {
    if (bytes.length < 13) return false;
    let at = 13 + (bytes[10] & 0x80 ? 3 << ((bytes[10] & 7) + 1) : 0);
    while (at + 10 <= bytes.length) {
        if (bytes[at] === 0x2c) return bytes.readUInt16LE(at + 5) > 0 && bytes.readUInt16LE(at + 7) > 0;
        if (bytes[at] !== 0x21) return false;
        at += 2;
        while (at < bytes.length && bytes[at]) at += bytes[at] + 1;
        at += 1;
    }
    return false;
}

// Có khối ảnh VP8/VP8L đúng mã nhận diện và cạnh > 0, hoặc khung ảnh động ANMF.
function webpOk(bytes) {
    for (let at = 12; at + 13 <= bytes.length;) {
        const name = tag(bytes, at);
        const size = bytes.readUInt32LE(at + 4);
        if (name === 'ANMF') return size > 24;
        if (name === 'VP8L') return bytes[at + 8] === 0x2f;
        if (name === 'VP8 ') {
            return at + 18 <= bytes.length && bytes.toString('hex', at + 11, at + 14) === '9d012a'
                && (bytes.readUInt16LE(at + 14) & 0x3fff) > 0 && (bytes.readUInt16LE(at + 16) & 0x3fff) > 0;
        }
        at += 8 + size + (size % 2);
    }
    return false;
}

const CHECKS = { 'image/png': pngOk, 'image/jpeg': jpegOk, 'image/gif': gifOk, 'image/webp': webpOk };
const hasImageStructure = (type, bytes) => !CHECKS[type] || CHECKS[type](bytes);

// Các hộp MP4 nằm trong [start, end): { name, from, to } là phần ruột.
function* boxes(bytes, start, end) {
    for (let at = start; at + 8 <= end;) {
        let size = bytes.readUInt32BE(at);
        let header = 8;
        if (size === 1 && at + 16 <= end) { size = Number(bytes.readBigUInt64BE(at + 8)); header = 16; }
        if (size === 0) size = end - at; // hộp cuối kéo tới hết tệp
        if (size < header) return;
        yield { name: tag(bytes, at + 4), from: at + header, to: Math.min(at + size, end) };
        at += size;
    }
}

const inside = (bytes, parents, name) => parents.flatMap((box) => [...boxes(bytes, box.from, box.to)].filter((child) => child.name === name));

// MP4 có rãnh hình không (moov/trak/mdia/hdlr = 'vide'). Không thấy moov (tệp cụt, cấu trúc lạ) thì trả false: không đủ căn cứ để từ chối.
function hasVideoTrack(bytes) {
    let level = [{ from: 0, to: bytes.length }];
    for (const name of ['moov', 'trak', 'mdia', 'hdlr']) level = inside(bytes, level, name);
    return level.some((box) => tag(bytes, box.from + 8) === 'vide');
}

module.exports = { hasImageStructure, hasVideoTrack };
