// Gắn token xem ảnh (scope 'media', không phải JWT đăng nhập) vào URL file lúc hiển thị; không lưu URL này vào dữ liệu.
// URL lưu trong DB có thể mang tên miền cũ của backend, http thay vì https hoặc localhost. Đường dẫn /api/media/<số>
// luôn là của ta nên đổi về đúng địa chỉ API: ảnh vẫn hiện và token không bao giờ gửi sang tên miền khác.
const MEDIA_PATH = /^\/api\/media\/\d+\/?$/;
const UPLOAD_PATH = /^\/uploads\//;

// URL ảnh/tệp lấy từ dữ liệu người dùng được đặt vào href và src: chỉ giữ http(s), blob, đường dẫn nội bộ và dữ liệu ảnh nhúng.
// Trả "" cho giao thức khác. Bản ghi cũ trong DB có thể có từ trước khi máy chủ kiểm.
export function safeMediaUrl(url) {
  if (typeof url !== "string") return url;
  // eslint-disable-next-line no-control-regex
  const text = url.replace(/[\u0000-\u0020\u007f-\u00a0]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)?.[1].toLowerCase();
  if (!scheme || scheme === "http" || scheme === "https" || scheme === "blob") return url;
  return /^data:(image|audio|video)\//i.test(text) ? url : "";
}

export function appendMediaToken(url, mediaToken, { api } = {}) {
  if (typeof url !== "string" || !mediaToken || !url) return url;
  try {
    const target = new URL(url, api);
    const home = new URL(api || target.origin);
    const ours = MEDIA_PATH.test(target.pathname) || (UPLOAD_PATH.test(target.pathname) && target.host === home.host);
    if (!ours || !/^https?:$/.test(target.protocol)) return url;
    target.protocol = home.protocol;
    target.host = home.host;
    if (!home.port) target.port = "";
    target.searchParams.set("token", mediaToken);
    return target.href.replace(target.search, target.search.replace(/\+/g, "%20"));
  } catch {
    return url;
  }
}
