// Lấy token ảnh cho đúng phiên đăng nhập. Phiên nhận bằng token đăng nhập lúc gửi: người A đăng xuất rồi người B đăng nhập
// trên cùng máy (kể cả ở thẻ khác) thì phản hồi về muộn của A bị bỏ, không thành token của B.
// request(session, signal) trả token ảnh hoặc null.
export function createMediaTokenLoader({ getSession, getToken, setToken, request, timeoutMs = 8000 }) {
  let current = null; // { session, controller, promise }

  // Không bao giờ ném lỗi: thất bại thì ảnh cần token không hiện, các chức năng khác vẫn chạy.
  return function load() {
    const session = getSession();
    if (current && current.session !== session) {
      current.controller.abort();
      current = null;
    }
    if (!session || getToken()) return Promise.resolve(session ? getToken() : null);
    if (current) return current.promise;

    const controller = new AbortController();
    const entry = { session, controller };
    entry.promise = (async () => {
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const token = await request(session, controller.signal);
        if (token && getSession() === session) setToken(token);
      } catch {
        // mạng lỗi, quá thời gian hoặc phiên đã đổi: bỏ qua
      } finally {
        clearTimeout(timer);
        if (current === entry) current = null;
      }
      return getSession() === session ? getToken() : null;
    })();
    current = entry;
    return entry.promise;
  };
}
