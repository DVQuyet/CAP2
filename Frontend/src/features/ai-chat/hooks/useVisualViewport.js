import { useEffect } from "react";

const MOBILE_QUERY = "(max-width: 480px)";

// Trên điện thoại: đồng bộ chiều cao và vị trí cửa sổ chat theo visualViewport để bàn phím ảo không che ô nhập.
export default function useVisualViewport(windowRef) {
  useEffect(() => {
    const node = windowRef.current;
    const vv = window.visualViewport;
    if (!node || !vv) return undefined;

    const sync = () => {
      if (!window.matchMedia?.(MOBILE_QUERY).matches) {
        node.style.removeProperty("--ai-vvh");
        node.style.removeProperty("--ai-vv-top");
        return;
      }
      node.style.setProperty("--ai-vvh", `${Math.round(vv.height)}px`);
      node.style.setProperty("--ai-vv-top", `${Math.max(0, Math.round(vv.offsetTop))}px`);
    };

    sync();
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      node.style.removeProperty("--ai-vvh");
      node.style.removeProperty("--ai-vv-top");
    };
  }, [windowRef]);
}
