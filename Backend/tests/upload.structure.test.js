// Tải lên: chỉ có chữ ký mà không có dữ liệu ảnh thì từ chối; đường chỉ nhận ghi âm từ chối MP4 có hình.
require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { detectType, uploadType } = require('../src/shared/utils/fileTypes');

const hex = (text) => Buffer.from(text.replace(/\s/g, ''), 'hex');
const image = (ext, bytes) => uploadType(`a.${ext}`, bytes);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const WEBP = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
const WEBP_LOSSLESS = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const APP0 = 'ffe000104a46494600010100000100010000';
const SOF = 'ffc0000b080001000101011100';

test('PNG: phải có IHDR đủ, cạnh > 0 và dữ liệu ảnh', () => {
    assert.equal(image('png', PNG), 'image/png');
    assert.equal(image('png', PNG.subarray(0, 16)), null, 'chỉ 16 byte đầu');
    assert.equal(image('png', PNG.subarray(0, 33)), null, 'không có IDAT');
    for (const at of [16, 20]) {
        const zero = Buffer.from(PNG);
        zero.writeUInt32BE(0, at);
        assert.equal(image('png', zero), null, 'cạnh bằng 0');
    }
    assert.equal(detectType('a.png', PNG.subarray(0, 16)), 'image/png', 'tệp đã lưu từ trước: cách nhận diện khi mở không đổi');
});

test('JPEG: phải có khung ảnh, kể cả khi nằm sau thông tin máy chụp dài', () => {
    assert.equal(image('jpg', hex('ffd8' + APP0 + SOF)), 'image/jpeg');
    const exif = Buffer.concat([hex('ffe1ea62'), Buffer.alloc(60000)]);
    assert.equal(image('jpg', Buffer.concat([hex('ffd8'), exif, exif, hex('ffff' + SOF.slice(2))])), 'image/jpeg');
    for (const bad of ['ffd8ffe0', 'ffd8' + APP0, 'ffd8' + APP0 + 'ffda000801010000', 'ffd8' + APP0 + '3c68746d6c3e3c68746d6c3e',
        'ffd8' + SOF.replace('00010001', '00010000')]) assert.equal(image('jpg', hex(bad)), null, bad);
});

test('GIF và WebP: phải có khung ảnh', () => {
    assert.equal(image('gif', GIF), 'image/gif');
    assert.equal(image('gif', GIF.subarray(0, 6)), null);
    assert.equal(image('gif', GIF.subarray(0, 27)), null, 'hết tệp trước khung ảnh');
    for (const bytes of [WEBP, WEBP_LOSSLESS]) assert.equal(image('webp', bytes), 'image/webp');
    const extended = Buffer.concat([hex('524946460000000057454250 565038580a00000010000000000000000000'), WEBP.subarray(12)]);
    assert.equal(image('webp', extended), 'image/webp');
    assert.equal(image('webp', extended.subarray(0, 30)), null, 'chỉ có phần khai báo');
    assert.equal(image('webp', WEBP.subarray(0, 16)), null);
});

const box = (name, ...parts) => {
    const body = Buffer.concat(parts);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length + 8);
    head.write(name, 4, 'latin1');
    return Buffer.concat([head, body]);
};
const track = (kind) => box('trak', box('tkhd', Buffer.alloc(84)), box('mdia', box('mdhd', Buffer.alloc(24)), box('hdlr', Buffer.alloc(8), Buffer.from(kind), Buffer.alloc(13))));
const ftyp = box('ftyp', Buffer.from('isom\0\0\0\0isommp42', 'latin1'));
const mdat = box('mdat', Buffer.alloc(100000, 1));

test('đường chỉ nhận ghi âm: từ chối MP4 có hình dù moov ở đầu hay cuối tệp, vẫn nhận MP4 chỉ có tiếng', () => {
    const sound = box('moov', box('mvhd', Buffer.alloc(100)), track('soun'));
    const video = box('moov', box('mvhd', Buffer.alloc(100)), track('soun'), track('vide'));
    for (const name of ['a.mp4', 'a.m4a']) {
        assert.equal(uploadType(name, Buffer.concat([ftyp, video, mdat]), true), null);
        assert.equal(uploadType(name, Buffer.concat([ftyp, mdat, video]), true), null);
        assert.equal(uploadType(name, Buffer.concat([ftyp, sound, mdat]), true), 'audio/mp4');
        assert.equal(uploadType(name, Buffer.concat([ftyp, mdat, sound]), true), 'audio/mp4');
    }
    assert.equal(uploadType('a.mp4', Buffer.concat([ftyp, video, mdat])), 'video/mp4', 'đường nhận video không đổi');
});

test('không xác định được rãnh (không có moov, kích thước hộp sai): giữ như cũ, không treo', () => {
    assert.equal(uploadType('a.mp4', ftyp, true), 'audio/mp4');
    assert.equal(uploadType('a.mp4', Buffer.concat([ftyp, hex('000000046d6f6f76'), track('vide')]), true), 'audio/mp4');
    assert.equal(uploadType('a.mp4', Buffer.concat([ftyp, hex('000000016d646174ffffffffffffffff')]), true), 'audio/mp4');
    const endless = Buffer.concat([hex('000000006d6f6f76'), track('vide')]); // moov kéo tới hết tệp
    assert.equal(uploadType('a.mp4', Buffer.concat([ftyp, endless]), true), null);
});
