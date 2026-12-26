// Tải ảnh, video, ghi âm lên máy chủ. Mọi nơi tải tệp nên đi qua uploadImage: ảnh được thu nhỏ trước, tệp quá lớn báo ngay
// trước khi tải.
import { apiRequest, buildApiUrl } from "../services/api";
import i18n from "../i18n/i18n";
import { compressImage } from "../shared/utils/compressImage";
import { purposeOf } from "../shared/utils/imagePlan";
import { formatBytes, limitFor } from "../shared/utils/uploadLimits";

let limitsRequest = null;

export function loadUploadLimits() {
  limitsRequest ||= fetch(buildApiUrl("/api/media/limits"))
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error("limits"))))
    .then((data) => data.limits)
    .catch(() => { limitsRequest = null; return null; });
  return limitsRequest;
}

// status 4xx để friendlyErrorMessage giữ nguyên câu này.
const uploadError = (status, key, values) => Object.assign(new Error(i18n.t(key, values)), { status });

function tooLargeError(file, limit) {
  const language = i18n.language;
  return uploadError(413, "shared.upload.tooLarge", {
    size: formatBytes(file.size, { language }), limit: formatBytes(limit, { language, limit: true }),
  });
}

export async function assertUploadSize(file, usageType) {
  const limit = limitFor(await loadUploadLimits(), file.type, usageType);
  if (file.size > limit) throw tooLargeError(file, limit);
}

export async function prepareImage(file, options) {
  try {
    return await compressImage(file, options);
  } catch {
    throw uploadError(400, "shared.upload.unreadable");
  }
}

// onPhase nhận "compressing" rồi "uploading". Kết quả có thêm originalSize, uploadedSize để báo dung lượng trước–sau.
export async function uploadImage(file, options = {}) {
  const usageType = options.usageType || options.usage_type;
  let upload = file;
  if (file.type?.startsWith("image/")) {
    options.onPhase?.("compressing");
    const limits = await loadUploadLimits();
    upload = await prepareImage(file, { purpose: purposeOf(usageType), maxBytes: limitFor(limits, file.type, usageType) });
  }
  await assertUploadSize(upload, usageType);

  options.onPhase?.("uploading");
  const body = new FormData();
  body.append("image", upload);
  if (usageType) body.append("usage_type", usageType);
  let result;
  try {
    result = await apiRequest("/api/upload", { method: "POST", body });
  } catch (error) {
    if (error.status === 413 && error.data?.limit_bytes) throw tooLargeError(upload, error.data.limit_bytes);
    throw error;
  }
  const mediaId = result.mediaId || result.media_id || null;
  const imageUrl = result.url || result.imageUrl || (mediaId ? buildApiUrl(`/api/media/${mediaId}`) : "");
  return { ...result, mediaId, media_id: mediaId, imageUrl, url: imageUrl, originalSize: file.size, uploadedSize: upload.size };
}
