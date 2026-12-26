const express = require('express');
const db = require('../../config/db');
const { viewer, canRead, findMediaFile, publishedImage } = require('../../shared/utils/mediaAccess');
const { detectType, setFileHeaders } = require('../../shared/utils/fileTypes');
const router = express.Router();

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

    const [[data]] = await db.query('SELECT original_filename, image_data FROM media_files WHERE id = ? LIMIT 1', [mediaId]);
    if (!data) return missing();
    const type = detectType(data.original_filename, data.image_data);
    if (!allowed && !type?.startsWith('image/')) return missing();
    setFileHeaders(res, data.original_filename, type, data.image_data.length);
    return res.send(data.image_data);
  } catch (error) {
    console.error('read media error:', error);
    return res.status(500).send('Cannot load image');
  }
});

module.exports = router;
