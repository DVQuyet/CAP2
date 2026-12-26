// Tính toán cho việc thu nhỏ ảnh trước khi tải lên (hàm thuần, không đụng canvas). Phần vẽ ở imageEncode.js.

// maxSide: cạnh dài sau khi thu nhỏ. targetBytes: đạt tới là dừng giảm chất lượng.
export const IMAGE_PURPOSES = {
  avatar: { maxSide: 768, targetBytes: 250 * 1024 },
  photo: { maxSide: 1920, targetBytes: 1536 * 1024 },
};

export const purposeOf = (usageType) => (/avatar/i.test(usageType || "") ? "avatar" : "photo");

export function fitWithin(width, height, maxSide, scale = 1) {
  const ratio = Math.min(1, maxSide / Math.max(width, height)) * scale;
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}

// Các lần thử, theo thứ tự: giảm chất lượng trước, rồi mới giảm kích thước.
const JPEG_STEPS = [[1, 0.85], [1, 0.75], [1, 0.65], [0.8, 0.65], [0.6, 0.6], [0.45, 0.55]]
  .map(([scale, quality]) => ({ type: "image/jpeg", scale, quality }));
// Ảnh trong suốt: PNG giữ nguyên nét; WebP khi PNG quá nặng; PNG thu nhỏ cho trình duyệt không xuất được WebP (Safari).
const ALPHA_STEPS = [
  { type: "image/png", scale: 1 },
  ...[[1, 0.85], [1, 0.7], [0.8, 0.7], [0.6, 0.6]].map(([scale, quality]) => ({ type: "image/webp", scale, quality })),
  ...[0.7, 0.5, 0.35, 0.25].map((scale) => ({ type: "image/png", scale })),
];
export const encodeSteps = (transparent) => (transparent ? ALPHA_STEPS : JPEG_STEPS);

// Ảnh nhỏ, đúng định dạng và không mang thông tin máy chụp (vị trí GPS, hướng xoay) thì tải nguyên bản.
export function needsEncoding(header, { width, height, size }, { maxSide, targetBytes }) {
  return !header.type || header.metadata || Math.max(width, height) > maxSide || size > targetBytes;
}

export function renameFor(name, type) {
  const extension = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[type] || "";
  return `${String(name || "").replace(/\.[^.]*$/, "") || "anh"}${extension}`;
}

const text = (bytes, start, length = 4) => String.fromCharCode(...bytes.subarray(start, start + length));
const uint32 = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;

function jpegMetadata(bytes) {
  for (let at = 2; at + 4 <= bytes.length && bytes[at] === 0xff;) {
    const marker = bytes[at + 1];
    if (marker === 0xda) return false;
    if (marker === 0xe1 || marker === 0xed) return true; // APP1: EXIF, XMP; APP13: IPTC
    at += 2 + (bytes[at + 2] << 8 | bytes[at + 3]);
  }
  return true; // chưa tới phần điểm ảnh: không chắc là sạch
}

// Khối chữ được phép nằm sau dữ liệu ảnh (IDAT) nên phải đọc tới IEND; không tới được thì coi như có thông tin kèm theo.
function pngFlags(bytes) {
  const flags = { metadata: false, animated: false };
  for (let at = 8; at + 8 <= bytes.length;) {
    const chunk = text(bytes, at + 4);
    if (chunk === "IEND") return flags;
    if (["eXIf", "iTXt", "tEXt", "zTXt"].includes(chunk)) flags.metadata = true;
    if (chunk === "acTL") flags.animated = true;
    at += 12 + uint32(bytes, at);
  }
  return { ...flags, metadata: true };
}

// Đọc tệp (hoặc phần đầu tệp): định dạng thật, có thông tin máy chụp không, có phải ảnh động không. type null: định dạng máy chủ không nhận (HEIC, BMP...).
export function readImageHeader(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { type: "image/jpeg", metadata: jpegMetadata(bytes), animated: false };
  if (uint32(bytes, 0) === 0x89504e47) return { type: "image/png", ...pngFlags(bytes) };
  if (/^GIF8/.test(text(bytes, 0))) return { type: "image/gif", metadata: false, animated: true };
  if (text(bytes, 0) === "RIFF" && text(bytes, 8) === "WEBP") {
    const flags = text(bytes, 12) === "VP8X" ? bytes[20] : 0;
    return { type: "image/webp", metadata: Boolean(flags & 0x0c), animated: Boolean(flags & 0x02) };
  }
  return { type: null, metadata: false, animated: false };
}
