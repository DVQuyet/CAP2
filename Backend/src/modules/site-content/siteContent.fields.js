const SECTION_KEYS = [
    'hero', 'about', 'features', 'stats', 'news', 'guide',
    // Đợt 12: phần còn lại của trang công khai
    'demo', 'benefits', 'benefits_why', 'news_latest', 'news_categories', 'news_subscribe',
    'guide_videos', 'faq', 'footer', 'footer_contact', 'footer_links', 'footer_social',
];
const SECTION_TEXT_FIELDS = ['tag', 'title', 'body', 'quote'];
const ITEM_TEXT_FIELDS = ['title', 'body', 'meta', 'link_label', 'content'];
const LANGS = ['vi', 'en'];
const NEWS_SECTION_KEY = 'news';
const CONTENT_COLUMNS = ['content_vi', 'content_en'];
const SOCIAL_ICONS = ['facebook', 'youtube', 'tiktok', 'zalo', 'instagram', 'x', 'linkedin', 'telegram', 'other'];
const CONTACT_ICONS = ['location_on', 'call', 'mail'];

const sectionTextColumns = SECTION_TEXT_FIELDS.flatMap((f) => LANGS.map((l) => `${f}_${l}`));
const itemTextColumns = ITEM_TEXT_FIELDS.flatMap((f) => LANGS.map((l) => `${f}_${l}`));

// Chỉ lưu văn bản thuần: <br> -> xuống dòng, bỏ thẻ HTML và ký tự điều khiển (giữ \n, \t).
function sanitizePlainText(value) {
    if (value === undefined || value === null) return '';
    return String(value)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?[a-z!][^>]*>/gi, '')
        .replace(/\r\n?/g, '\n')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim();
}

// Đường dẫn/URL an toàn: http(s) tuyệt đối hoặc đường dẫn nội bộ bắt đầu bằng "/" (không phải "//").
const SAFE_URL_RE = /^(https?:\/\/[^\s<>"']+|\/(?!\/)[^\s<>"']*)$/i;
function isSafeUrl(value) {
    return typeof value === 'string' && SAFE_URL_RE.test(value.trim());
}
function sanitizeUrl(value) {
    const text = String(value ?? '').trim();
    return text && isSafeUrl(text) ? text : '';
}

// Link chỉ https tuyệt đối (mạng xã hội).
function isHttpsUrl(value) {
    return typeof value === 'string' && /^https:\/\/[^\s<>"']+$/i.test(value.trim());
}

// Video hướng dẫn: chỉ https YouTube/Vimeo (watch, youtu.be, embed) hoặc https tới tệp .mp4; không cho nhúng nguồn tùy ý.
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be']);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
function isAllowedVideoUrl(value) {
    if (typeof value !== 'string') return false;
    let url;
    try { url = new URL(value.trim()); } catch { return false; }
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (YOUTUBE_HOSTS.has(host)) {
        if (host === 'youtu.be') return /^\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname);
        if (url.pathname === '/watch') return /^[A-Za-z0-9_-]{11}$/.test(url.searchParams.get('v') || '');
        return /^\/(embed|shorts)\/[A-Za-z0-9_-]{11}\/?$/.test(url.pathname);
    }
    if (VIMEO_HOSTS.has(host)) return /^\/(video\/)?\d{5,}\/?$/.test(url.pathname);
    return /\.mp4$/i.test(url.pathname);
}

class LandingValidationError extends Error {
    constructor(message) {
        super(message);
        this.name = 'LandingValidationError';
        this.status = 400;
    }
}

// Quy tắc riêng từng mục (ngoài schema chung): link video, link mạng xã hội, icon liên hệ/mạng xã hội.
function assertItemRules(sectionKey, fields) {
    if (sectionKey === 'guide_videos' && fields.link_url && !isAllowedVideoUrl(fields.link_url)) {
        throw new LandingValidationError('Video chỉ nhận liên kết https của YouTube, Vimeo hoặc tệp .mp4.');
    }
    if (sectionKey === 'footer_social') {
        if (fields.link_url && !isHttpsUrl(fields.link_url)) throw new LandingValidationError('Liên kết mạng xã hội chỉ nhận địa chỉ https://.');
        if (fields.icon && !SOCIAL_ICONS.includes(fields.icon.toLowerCase())) throw new LandingValidationError('Biểu tượng mạng xã hội không hợp lệ.');
    }
    if (sectionKey === 'footer_contact' && fields.icon && !CONTACT_ICONS.includes(fields.icon)) {
        throw new LandingValidationError('Biểu tượng liên hệ chỉ nhận location_on, call hoặc mail.');
    }
    if (sectionKey !== NEWS_SECTION_KEY && (fields.content_vi || fields.content_en)) {
        throw new LandingValidationError('Nội dung chi tiết chỉ dùng cho mục Tin tức.');
    }
}

const bool = (v) => v === true || v === 1 || v === '1' || v === 'true';

// Giữ chỉ các cột chữ/URL hợp lệ, đã làm sạch.
function pickSectionFields(input = {}) {
    const out = {};
    for (const c of sectionTextColumns) if (input[c] !== undefined) out[c] = sanitizePlainText(input[c]);
    if (input.image_url !== undefined) out.image_url = sanitizeUrl(input.image_url);
    if (input.is_visible !== undefined) out.is_visible = bool(input.is_visible) ? 1 : 0;
    if (input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))) out.sort_order = Number(input.sort_order);
    return out;
}

function pickItemFields(input = {}) {
    const out = {};
    for (const c of itemTextColumns) if (input[c] !== undefined) out[c] = sanitizePlainText(input[c]);
    if (input.image_url !== undefined) out.image_url = sanitizeUrl(input.image_url);
    if (input.link_url !== undefined) out.link_url = sanitizeUrl(input.link_url);
    if (input.icon !== undefined) out.icon = String(input.icon || '').replace(/[^a-z0-9_]/gi, '').slice(0, 60);
    if (input.is_visible !== undefined) out.is_visible = bool(input.is_visible) ? 1 : 0;
    if (input.sort_order !== undefined && Number.isFinite(Number(input.sort_order))) out.sort_order = Number(input.sort_order);
    return out;
}

module.exports = {
    SECTION_KEYS,
    SECTION_TEXT_FIELDS,
    ITEM_TEXT_FIELDS,
    NEWS_SECTION_KEY,
    CONTENT_COLUMNS,
    SOCIAL_ICONS,
    sectionTextColumns,
    itemTextColumns,
    bool,
    isSafeUrl,
    isHttpsUrl,
    isAllowedVideoUrl,
    LandingValidationError,
    sanitizePlainText,
    sanitizeUrl,
    assertItemRules,
    pickSectionFields,
    pickItemFields,
};
