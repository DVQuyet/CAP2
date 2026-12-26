const crypto = require('crypto');
const { verifiedType } = require('./fileTypes');
const { resolveLocalUploadPath } = require('./uploadPaths');
const fs = require('fs');
const path = require('path');
const db = require('../../config/db');

const API_MEDIA_PREFIX = '/api/media/';
const MAX_IMAGE_SIZE_BYTES = Number(process.env.MAX_IMAGE_UPLOAD_BYTES || 5 * 1024 * 1024);
const MAX_POST_MEDIA_SIZE_BYTES = Number(process.env.MAX_POST_MEDIA_UPLOAD_BYTES || 50 * 1024 * 1024);
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const ALLOWED_POST_MEDIA_MIME_TYPES = new Set([
  ...ALLOWED_IMAGE_MIME_TYPES,
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/aac', 'audio/flac',
]);

function isAllowedImageMimeType(mimeType) {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  return ALLOWED_IMAGE_MIME_TYPES.has(mime);
}

function isAllowedPostMediaMimeType(mimeType) {
  const mime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  return ALLOWED_POST_MEDIA_MIME_TYPES.has(mime);
}

// Giữ khóa trong URL cũ. Quyền tải file riêng luôn phụ thuộc vào người xem.
let mediaAccessKeyColumnReady = null;
function ensureMediaAccessKeyColumn() {
  if (!mediaAccessKeyColumnReady) {
    mediaAccessKeyColumnReady = (async () => {
      const [columns] = await db.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'media_files' AND COLUMN_NAME = 'access_key'`
      );
      if (!columns.length) {
        await db.query('ALTER TABLE media_files ADD COLUMN access_key CHAR(32) NULL');
      }
    })().catch((error) => {
      mediaAccessKeyColumnReady = null;
      throw error;
    });
  }
  return mediaAccessKeyColumnReady;
}

function getMediaPath(mediaId, accessKey = null) {
  if (!mediaId) return null;
  return `${API_MEDIA_PREFIX}${mediaId}${accessKey ? `?k=${accessKey}` : ''}`;
}

function getMediaUrl(req, mediaId, accessKey = null) {
  if (!mediaId) return null;
  const baseUrl = process.env.BACKEND_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  return `${String(baseUrl).replace(/\/$/, '')}${getMediaPath(mediaId, accessKey)}`;
}

async function getMediaUrlById(req, mediaId) {
  if (!mediaId) return null;
  await ensureMediaAccessKeyColumn();
  const [rows] = await db.query('SELECT access_key FROM media_files WHERE id = ? LIMIT 1', [mediaId]);
  return getMediaUrl(req, mediaId, rows[0]?.access_key || null);
}

function isValidMediaAccessKey(expectedKey, providedKey) {
  if (!expectedKey || !providedKey) return false;
  const expected = Buffer.from(String(expectedKey));
  const provided = Buffer.from(String(providedKey));
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided);
}

function normalizeMediaId(value) {
  if (value === undefined || value === null || value === '') return null;
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

function looksLikeMediaUrl(value) {
  return typeof value === 'string' && value.includes(API_MEDIA_PREFIX);
}

function extractMediaIdFromUrl(value) {
  if (!looksLikeMediaUrl(value)) return null;
  const match = String(value).match(/\/api\/media\/(\d+)/);
  return match ? normalizeMediaId(match[1]) : null;
}

async function createMediaFile({
  ownerAccountId = null,
  ownerPersonId = null,
  clanId = null,
  usageType = 'other',
  originalFilename = null,
  mimeType,
  fileSizeBytes,
  imageBuffer,
}) {
  if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    throw new Error('INVALID_IMAGE_BUFFER');
  }

  const safeUsageType = [
    'avatar',
    'pending_avatar',
    'post_image',
    'photo_restore_original',
    'photo_restore_result',
    'other',
  ].includes(usageType) ? usageType : 'other';

  await ensureMediaAccessKeyColumn();
  const accessKey = crypto.randomBytes(16).toString('hex');

  const [result] = await db.query(
    `INSERT INTO media_files (
       owner_account_id,
       owner_person_id,
       clan_id,
       usage_type,
       original_filename,
       mime_type,
       file_size_bytes,
       image_data,
       access_key
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ownerAccountId,
      ownerPersonId,
      clanId,
      safeUsageType,
      originalFilename,
      mimeType,
      fileSizeBytes,
      imageBuffer,
      accessKey,
    ]
  );

  return { mediaId: result.insertId, accessKey };
}

async function getUploadContext(accountId) {
  if (!accountId) return { ownerPersonId: null, clanId: null };
  const [rows] = await db.query(
    `SELECT a.person_id AS owner_person_id,
            COALESCE(p.clan_id, ac.clan_id) AS clan_id
     FROM accounts a
     LEFT JOIN people p ON p.id = a.person_id
     LEFT JOIN account_clans ac ON ac.account_id = a.id AND ac.status = 'active'
     WHERE a.id = ?
     ORDER BY ac.id ASC
     LIMIT 1`,
    [accountId]
  );
  return rows[0] || { ownerPersonId: null, clanId: null };
}

function detectMimeTypeFromFile(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

async function createMediaFromLocalFile({ rawUrlOrPath, usageType, ownerAccountId = null, ownerPersonId = null, clanId = null, backendRoot }) {
  const filePath = resolveLocalUploadPath(rawUrlOrPath, backendRoot);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_IMAGE_SIZE_BYTES) return null;
  const buffer = fs.readFileSync(filePath);
  const mimeType = verifiedType(path.basename(filePath), buffer);
  if (!isAllowedImageMimeType(mimeType)) return null;
  const { mediaId } = await createMediaFile({
    ownerAccountId,
    ownerPersonId,
    clanId,
    usageType,
    originalFilename: path.basename(filePath),
    mimeType,
    fileSizeBytes: buffer.length,
    imageBuffer: buffer,
  });
  return mediaId;
}

module.exports = {
  API_MEDIA_PREFIX,
  MAX_IMAGE_SIZE_BYTES,
  MAX_POST_MEDIA_SIZE_BYTES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_POST_MEDIA_MIME_TYPES,
  isAllowedImageMimeType,
  isAllowedPostMediaMimeType,
  getMediaUrl,
  getMediaPath,
  getMediaUrlById,
  ensureMediaAccessKeyColumn,
  isValidMediaAccessKey,
  normalizeMediaId,
  extractMediaIdFromUrl,
  looksLikeMediaUrl,
  createMediaFile,
  getUploadContext,
  resolveLocalUploadPath,
  detectMimeTypeFromFile,
  createMediaFromLocalFile,
};
