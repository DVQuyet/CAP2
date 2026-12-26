// URL ảnh/tệp do người dùng gửi sẽ được giao diện đặt vào thẻ ảnh và liên kết mở tệp, nên chỉ nhận:
// http(s), đường dẫn nội bộ (không có giao thức) và dữ liệu ảnh/âm thanh/video nhúng sẵn.
// Trình duyệt bỏ khoảng trắng và ký tự điều khiển khi đọc giao thức, nên bỏ chúng trước khi kiểm.
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;

function isSafeMediaUrl(value) {
    // eslint-disable-next-line no-control-regex
    const text = String(value ?? '').replace(/[\u0000-\u0020\u007f-\u00a0]/g, '');
    const scheme = SCHEME.exec(text)?.[1].toLowerCase();
    if (!scheme) return true;
    if (scheme === 'data') return /^data:(image|audio|video)\//i.test(text);
    return scheme === 'http' || scheme === 'https';
}

module.exports = { isSafeMediaUrl };
