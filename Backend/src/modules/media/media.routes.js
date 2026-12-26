const express = require('express');
const { UPLOAD_LIMITS } = require('../../config/uploadLimits');
const { viewer, canRead, findMediaFile, publishedImage } = require('../../shared/utils/mediaAccess');
const { detectType, setFileHeaders } = require('../../shared/utils/fileTypes');
const { readFile, readHead, readPart } = require('./media.repository');
const router = express.Router();

// Giao diện báo lỗi trước khi tải dựa trên đúng số này (config/uploadLimits.js).
router.get('/limits', (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ success: true, limits: UPLOAD_LIMITS });
});

// Trả null khi phải gửi cả tệp: không xin đoạn, cú pháp lạ, xin nhiều đoạn (RFC 9110 cho phép bỏ qua),
// hoặc If-Range trỏ tới bản khác. Trả 'invalid' khi đoạn nằm ngoài tệp.
function requestedRange(req, size, etag) {
  if (req.method !== 'GET' || !req.headers.range) return null;
  const ifRange = req.headers['if-range'];
  if (ifRange && ifRange !== etag) return null;
  const [, first, last] = /^bytes=(\d*)-(\d*)$/i.exec(req.headers.range.trim()) || [];
  if (!first && !last) return null;
  if (first && last && Number(first) > Number(last)) return null;
  const start = first ? Number(first) : Math.max(0, size - Number(last)); // "-500" là 500 byte cuối
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start < size ? { start, end } : 'invalid';
}

// Khóa ?k= trong URL cũ không còn mở được file: quyền luôn theo người xem (quy tắc ở shared/utils/mediaAccess.js).
// Mọi trường hợp không được xem đều trả 404 để không xác nhận file tồn tại; chỉ đọc BLOB sau khi đã có quyền.
router.get('/:id', async (req, res) => {
  try {
    const mediaId = Number(req.params.id);
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0) return res.status(400).send('Invalid media id');

    const missing = () => res.status(404).send('Image not found');
    const resource = { mediaId };
    const user = await viewer(req);
    const file = user && await findMediaFile(mediaId);
    const allowed = Boolean(file) && await canRead(user, resource, file);
    if (!allowed && !await publishedImage(req, resource)) return missing();

    const data = await (req.headers.range ? readHead : readFile)(mediaId);
    if (!data) return missing();
    const type = detectType(data.name, data.bytes);
    if (!allowed && !type?.startsWith('image/')) return missing();

    const etag = `"media-${mediaId}-${data.size}"`; // nội dung theo id không đổi
    const range = requestedRange(req, data.size, etag);
    res.set({ 'Accept-Ranges': 'bytes', ETag: etag });
    if (range === 'invalid') {
      return res.status(416).set({ 'Content-Range': `bytes */${data.size}`, 'Cache-Control': 'private, no-store' }).end();
    }
    const body = range ? await readPart(mediaId, range.start, range.end - range.start + 1)
      : data.bytes.length === data.size ? data.bytes : (await readFile(mediaId))?.bytes;
    if (!body) return missing();
    setFileHeaders(res, data.name, type, body.length);
    if (range) res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${data.size}`);
    return res.send(body);
  } catch (error) {
    console.error('read media error:', error.code || error.message);
    return res.status(500).send('Cannot load image');
  }
});

module.exports = router;
