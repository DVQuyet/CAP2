// Hạn mức tệp của kỷ niệm riêng tư: máy chủ trả byte, giao diện hiện MB (một chữ số lẻ).
const MB = 1024 * 1024;
export const PRIVATE_MEMORY_QUOTA = "PRIVATE_MEMORY_QUOTA";

const toMb = (bytes) => Math.round(((Number(bytes) || 0) / MB) * 10) / 10;

// quota: { used_files, used_bytes, max_files, max_bytes } từ /api/member/memories/private-quota hoặc từ lỗi vượt hạn mức.
export function quotaNumbers(quota) {
  if (!quota || !Number(quota.max_files)) return null;
  return {
    files: Number(quota.used_files) || 0,
    maxFiles: Number(quota.max_files),
    mb: toMb(quota.used_bytes),
    maxMb: toMb(quota.max_bytes),
  };
}

// Câu báo khi máy chủ từ chối vì vượt hạn mức; lỗi khác trả "" để nơi gọi dùng câu chung.
export function privateQuotaError(error, t) {
  if (error?.code !== PRIVATE_MEMORY_QUOTA) return "";
  const numbers = quotaNumbers(error.data?.quota);
  return numbers ? t("timeCapsule.privateQuota.exceeded", numbers) : t("timeCapsule.privateQuota.exceededShort");
}
