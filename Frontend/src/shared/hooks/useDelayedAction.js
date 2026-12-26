import { useCallback, useEffect, useRef } from "react";

// Hẹn một việc chạy sau ms (thường là chuyển trang sau khi hiện thông báo). Rời trang hoặc đóng hộp thoại (active = false)
// thì hủy, kể cả khi phản hồi máy chủ về sau lúc đó, để không kéo người dùng khỏi trang họ đang xem.
export default function useDelayedAction(active = true) {
  const session = useRef({ active: false, timer: null });
  useEffect(() => {
    const current = session.current;
    current.active = active;
    return () => {
      current.active = false;
      clearTimeout(current.timer);
    };
  }, [active]);
  return useCallback((action, ms) => {
    clearTimeout(session.current.timer);
    if (session.current.active) session.current.timer = setTimeout(action, ms);
  }, []);
}
