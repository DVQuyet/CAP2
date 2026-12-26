const db = require('../../config/db');
const { HEAD_BYTES } = require('../../shared/utils/fileTypes');

async function readFile(id) {
    const [[row]] = await db.query('SELECT original_filename, image_data FROM media_files WHERE id = ? LIMIT 1', [id]);
    return row ? { name: row.original_filename, bytes: row.image_data, size: row.image_data.length } : null;
}

// Phần đầu đủ để nhận diện loại tệp, không kéo cả tệp ra khỏi DB.
async function readHead(id, length = HEAD_BYTES) {
    const [[row]] = await db.query(
        `SELECT original_filename, LENGTH(image_data) AS size, SUBSTRING(image_data, 1, ?) AS head
         FROM media_files WHERE id = ? LIMIT 1`, [length, id]
    );
    return row ? { name: row.original_filename, bytes: row.head, size: Number(row.size) } : null;
}

async function readPart(id, start, length) {
    const [[row]] = await db.query('SELECT SUBSTRING(image_data, ?, ?) AS part FROM media_files WHERE id = ? LIMIT 1', [start + 1, length, id]);
    return row?.part || null;
}

module.exports = { readFile, readHead, readPart };
