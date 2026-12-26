// Máy chủ miễn phí có thể ngủ 30-60 giây, máy người dùng có thể ngủ hoặc mất mạng: thử lại mãi, giãn dần tới 30 giây.
export const RECONNECT_OPTIONS = {
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 30000,
};

// Nối ngay thay vì đợi hết quãng chờ. disconnect() bỏ lượt thử đang hẹn giờ; listener và gói đang đợi gửi vẫn còn.
export function reconnectNow(socket) {
  if (!socket || socket.connected) return;
  socket.disconnect();
  socket.connect();
}

// Tab hiện lại hoặc có mạng lại thì nối ngay. canReconnect() = false (đã đăng xuất) thì thôi. Trả hàm gỡ listener.
export function watchWake(socket, canReconnect, { doc = document, win = window } = {}) {
  const wake = () => {
    if (doc.visibilityState !== "hidden" && canReconnect()) reconnectNow(socket);
  };
  doc.addEventListener("visibilitychange", wake);
  win.addEventListener("online", wake);
  return () => {
    doc.removeEventListener("visibilitychange", wake);
    win.removeEventListener("online", wake);
  };
}
