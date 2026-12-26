// Giới hạn dung lượng tệp lấy từ máy chủ (GET /api/media/limits, khai ở Backend/src/config/uploadLimits.js), không viết cứng ở đây.
const MB = 1024 * 1024;

export function limitFor(limits, mimeType, usageType) {
  if (!limits) return Infinity; // chưa hỏi được máy chủ: cứ gửi, máy chủ tự kiểm và trả 413
  if (/^(pending_)?avatar$/.test(usageType || "")) return limits.avatar ?? Infinity;
  return limits[usageType] ?? limits[String(mimeType || "").split("/")[0]] ?? limits.file ?? Infinity;
}

// Dung lượng tệp làm tròn lên, giới hạn làm tròn xuống: không bao giờ hiện "5,9 MB vượt giới hạn 5,9 MB".
export function formatBytes(bytes, { language = "vi", limit = false } = {}) {
  const round = limit ? Math.floor : Math.ceil;
  if (bytes < MB) return `${Math.min(1023, Math.max(1, round(bytes / 1024)))} KB`;
  const value = round((bytes / MB) * 10) / 10;
  return `${language.startsWith("en") ? value : String(value).replace(".", ",")} MB`;
}
