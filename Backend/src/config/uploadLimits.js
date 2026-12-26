// Giới hạn dung lượng mỗi tệp tải lên: khai báo duy nhất ở đây. Giao diện đọc cùng số qua GET /api/media/limits.
//
// Tệp nằm trong media_files.image_data (LONGBLOB, tự nó chứa được 4 GB). Mức thật do TiDB quyết: mỗi dòng (cả các cột
// khác) tối đa txn-entry-size-limit = 6.291.456 byte, vượt thì lỗi 8025. Đo trên TiDB 8.5.3 serverless ngày 26/12/2026:
// tệp lớn nhất lưu được 6.290.526 byte khi tên tệp dài nhất. Lấy 5,9 MB để còn khoảng trống và để số báo cho người dùng đúng.
// Tệp trên khoảng 32 MB còn vượt max_allowed_packet (64 MB, dữ liệu gửi dạng hex gấp đôi) làm DB ngắt kết nối.
const MB = 1024 * 1024;

const positive = (value, fallback) => (Number(value) >= 1 ? Math.floor(Number(value)) : fallback);

// Biến môi trường chỉ hạ được giới hạn. Muốn nâng phải khai MEDIA_DB_MAX_BYTES theo DB thật sự nhận (vd. MySQL).
function readLimits(env = process.env) {
    const database = positive(env.MEDIA_DB_MAX_BYTES, Math.ceil(5.9 * MB));
    const media = Math.min(positive(env.MAX_POST_MEDIA_UPLOAD_BYTES, database), database);
    return Object.freeze({
        avatar: Math.min(positive(env.MAX_IMAGE_UPLOAD_BYTES, 5 * MB), database),
        image: media,
        audio: media,
        video: media,
        file: media,
        voice: positive(env.VOICE_MAX_FILE_MB, 25) * MB, // ghi âm giọng nói nằm trên đĩa, không vào DB
        spreadsheet: 5 * MB,
    });
}

const UPLOAD_LIMITS = readLimits();

// Bộ đọc multipart dừng ở một mức duy nhất trước khi biết loại tệp, nên phải lấy mức lớn nhất; mức riêng kiểm sau bằng limitFor.
const receiveLimit = ({ avatar, image, audio, video, file }) => Math.max(avatar, image, audio, video, file);
const RECEIVE_LIMIT = receiveLimit(UPLOAD_LIMITS);

function limitFor(mimeType, usageType, limits = UPLOAD_LIMITS) {
    if (/^(pending_)?avatar$/.test(usageType || '')) return limits.avatar;
    return limits[String(mimeType || '').split('/')[0]] || limits.file;
}

// Làm tròn xuống để số báo ra không bao giờ lớn hơn mức thật nhận.
const formatLimit = (bytes) => (bytes >= MB
    ? `${String(Math.floor((bytes / MB) * 10) / 10).replace('.', ',')} MB`
    : `${Math.max(1, Math.floor(bytes / 1024))} KB`);

function tooLargeBody(limit) {
    return {
        success: false,
        code: 'FILE_TOO_LARGE',
        limit_bytes: limit,
        message: `Tệp quá lớn: máy chủ chỉ nhận mỗi tệp tối đa ${formatLimit(limit)}. Vui lòng chọn tệp nhỏ hơn hoặc cắt ngắn video, ghi âm.`,
    };
}

module.exports = { UPLOAD_LIMITS, RECEIVE_LIMIT, readLimits, receiveLimit, limitFor, formatLimit, tooLargeBody };
