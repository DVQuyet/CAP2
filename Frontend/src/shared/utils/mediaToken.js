// Chỉ gắn token khi hiển thị, không lưu token vào URL gửi lên máy chủ.
export function appendMediaToken(url, mediaToken, { api, requirePath = "/api/media/" } = {}) {
  if (typeof url !== "string" || !mediaToken || !url) return url;
  try {
    const target = new URL(url, api);
    if (api && target.origin !== new URL(api).origin) return url;
    if (requirePath && !/^\/(?:api\/media\/\d+\/?$|uploads\/)/.test(target.pathname)) return url;
    target.searchParams.set("token", mediaToken);
    return target.href.replace(target.search, target.search.replace(/\+/g, "%20"));
  } catch { return url; }
}
