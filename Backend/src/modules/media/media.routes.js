const express = require('express');
const db = require('../../config/db');
const { viewer, canRead, publishedImage } = require('../../shared/utils/mediaAccess');
const { verifiedType, setFileHeaders } = require('../../shared/utils/fileTypes');
const router = express.Router();

router.get('/:id', async (req, res) => {
  try {
    const mediaId = Number(req.params.id);
    if (!Number.isSafeInteger(mediaId) || mediaId <= 0) return res.status(400).send('Invalid media id');

    const user = await viewer(req);
    const pathname = '/api/media/' + mediaId;
    // Không đọc BLOB cho người không có quyền. File không có access_key cũng kiểm như file mới.
    const missing = () => res.status(404).send('Image not found');
    if (!user && !await publishedImage(req, pathname)) return missing();
    const [[file]] = await db.query(
      'SELECT owner_account_id, clan_id, original_filename FROM media_files WHERE id = ? LIMIT 1',
      [mediaId]
    );
    if (!file) return missing();
    const allowed = await canRead(user, file);
    if (user && !allowed && !await publishedImage(req, pathname)) return missing();

    const [[data]] = await db.query('SELECT image_data FROM media_files WHERE id = ? LIMIT 1', [mediaId]);
    if (!data) return missing();
    const type = verifiedType(file.original_filename, data.image_data);
    if (!allowed && !type?.startsWith('image/')) return missing();
    setFileHeaders(res, file.original_filename, type, data.image_data.length);
    return res.send(data.image_data);
  } catch (error) {
    console.error('read media error:', error);
    return res.status(500).send('Cannot load image');
  }
});

module.exports = router;
