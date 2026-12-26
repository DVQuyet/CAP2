import { useEffect, useState } from "react";
import { nextLauncherScroll } from "../model/launcherScroll.js";

const NARROW_QUERY = "(max-width: 768px)";

// true khi nên ẩn nút trợ lý: màn hẹp và người dùng đang cuộn trang xuống.
export function useLauncherAway(enabled) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    const narrow = window.matchMedia(NARROW_QUERY);
    let state = { away: false, last: window.scrollY };
    const handleScroll = () => {
      state = nextLauncherScroll(state, window.scrollY);
      setAway(narrow.matches && state.away);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      setAway(false);
    };
  }, [enabled]);
  return away;
}
