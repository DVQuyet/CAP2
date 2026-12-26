// Địa chỉ người gọi dùng làm khóa giới hạn lượt gọi.
// - IPv4 giữ nguyên; IPv4 bọc trong IPv6 (::ffff:1.2.3.4) đưa về IPv4.
// - IPv6 gom theo /64: một thuê bao được cấp cả dải /64 nên đếm theo từng địa chỉ là vô nghĩa.
// - Số lớp proxy tin cậy lấy từ TRUST_PROXY (mặc định 1). Sai số này thì mọi người dùng chung một khóa
//   (thiếu lớp) hoặc giả được X-Forwarded-For (thừa lớp); kiểm bằng describeClientAddress trên máy chủ thật.

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

function expandIpv6(address) {
    const [head, tail = ''] = address.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    if (!address.includes('::')) return left.length === 8 ? left : null;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    return [...left, ...Array(missing).fill('0'), ...right];
}

function normalizeIp(raw) {
    const text = String(raw || '').trim().toLowerCase().replace(/%.*$/, '');
    if (!text) return 'anonymous';
    if (IPV4.test(text)) return text;
    const mapped = text.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped) return mapped[1];
    if (!text.includes(':')) return text.slice(0, 64);
    const groups = expandIpv6(text);
    if (!groups) return text.slice(0, 64);
    return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

function clientKey(req) {
    return normalizeIp(req?.ip);
}

// TRUST_PROXY: số lớp proxy (vd 1, 2), 'true'/'false', hoặc danh sách mạng con theo cú pháp của Express.
function trustProxySetting(value = process.env.TRUST_PROXY) {
    const text = String(value ?? '').trim();
    if (!text) return 1;
    if (/^\d+$/.test(text)) return Number(text);
    if (text === 'true') return true;
    if (text === 'false') return false;
    return text;
}

// Cho quản trị viên xem máy chủ đang nhận mình là địa chỉ nào (để chỉnh TRUST_PROXY cho đúng).
function describeClientAddress(req) {
    const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',').map((part) => part.trim()).filter(Boolean);
    return {
        ip: req.ip || null,
        rateLimitKey: clientKey(req),
        forwardedFor: forwarded,
        forwardedHops: forwarded.length,
        trustProxy: trustProxySetting(),
    };
}

module.exports = { normalizeIp, clientKey, trustProxySetting, describeClientAddress };
