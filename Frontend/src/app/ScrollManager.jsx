import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const WAIT_TARGET_MS = 5000; // trang tải chậm: chờ phần tử đích xuất hiện
const SETTLE_MS = 1500; // ảnh/font tải xong làm xô bố cục: giữ đích đúng chỗ trong khoảng này
const USER_SCROLL_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"];

function targetOf(hash) {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

// Cuộn tới phần tử của hash, chờ nếu trang chưa vẽ xong. Người dùng tự cuộn thì dừng ngay. Trả hàm hủy.
function scrollToHash(hash, smooth) {
  const observers = [];
  let timer = 0;
  const stop = () => {
    window.clearTimeout(timer);
    observers.forEach((observer) => observer.disconnect());
    USER_SCROLL_EVENTS.forEach((name) => window.removeEventListener(name, stop));
  };
  const reach = () => {
    const target = targetOf(hash);
    if (!target) return false;
    target.scrollIntoView({ block: "start", behavior: smooth ? "auto" : "instant" });
    if (smooth) return true;
    const settle = new ResizeObserver(() => target.scrollIntoView({ block: "start", behavior: "instant" }));
    settle.observe(document.body);
    observers.push(settle);
    window.clearTimeout(timer);
    timer = window.setTimeout(stop, SETTLE_MS);
    return true;
  };

  if (!reach()) {
    const waiting = new MutationObserver(() => {
      if (targetOf(hash)) {
        waiting.disconnect();
        reach();
      }
    });
    waiting.observe(document.body, { childList: true, subtree: true });
    observers.push(waiting);
    timer = window.setTimeout(stop, WAIT_TARGET_MS);
  }
  USER_SCROLL_EVENTS.forEach((name) => window.addEventListener(name, stop, { passive: true }));
  return stop;
}

// Đổi trang thì về đầu trang; có hash thì tới đúng mục (kể cả bấm lại cùng một mục).
// Nút Lùi/Tiến để trình duyệt tự khôi phục vị trí cũ. Chỉ đổi ?tham-số thì không đụng tới cuộn.
export default function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const visit = useRef({ from: null, at: null });

  useEffect(() => {
    // StrictMode chạy effect hai lần cho cùng một lượt vào trang: giữ nguyên "from" ở lần sau.
    if (visit.current.at?.key !== key) visit.current = { from: visit.current.at, at: { pathname, hash, key } };
    const before = visit.current.from;
    if (before && navigationType === "POP") return undefined;

    const samePage = before?.pathname === pathname;
    if (hash) return scrollToHash(hash, samePage);
    if (before && (!samePage || before.hash)) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    return undefined;
  }, [pathname, hash, key, navigationType]);

  return null;
}
