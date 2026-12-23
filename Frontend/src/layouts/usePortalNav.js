import { useEffect, useLayoutEffect, useState } from "react";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "../shared/utils/focusTrap";

// Cùng mốc với useResponsiveSidebar: dưới mốc này thanh bên là ngăn kéo phủ lên trang.
const DRAWER_QUERY = "(max-width: 1100px)";
export const isDrawerMode = () => typeof window !== "undefined" && window.matchMedia(DRAWER_QUERY).matches;

// Mép mờ của vùng menu (PortalNav.css) cao 40px: mục đang chọn phải nằm ngoài mép này.
const FADE = 40;

function markHiddenEdges(nav) {
  nav.toggleAttribute("data-more-above", nav.scrollTop > 2);
  nav.toggleAttribute("data-more-below", nav.scrollTop + nav.clientHeight < nav.scrollHeight - 2);
}

// Như scrollIntoView({ block: "nearest" }) nhưng chỉ cuộn vùng menu, không kéo theo cả trang.
function revealActiveItem(nav) {
  const active = nav.querySelector('[aria-current="page"]');
  if (!active) return;
  const view = nav.getBoundingClientRect();
  const item = active.getBoundingClientRect();
  if (item.bottom > view.bottom - FADE) nav.scrollTop += item.bottom - view.bottom + FADE;
  else if (item.top < view.top + FADE) nav.scrollTop -= view.top + FADE - item.top;
}

// Báo còn mục bị khuất và đưa mục đang chọn vào vùng nhìn thấy khi đổi trang hoặc mở/thu thanh bên.
export function useNavScroll(navRef, pathname, open) {
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const mark = () => markHiddenEdges(nav);
    const observer = new ResizeObserver(mark);
    revealActiveItem(nav);
    mark();
    observer.observe(nav);
    nav.addEventListener("scroll", mark, { passive: true });
    return () => {
      observer.disconnect();
      nav.removeEventListener("scroll", mark);
    };
  }, [navRef, pathname, open]);
}

// Ngăn kéo: mở thì focus vào trong và Tab xoay vòng; Esc đóng; đóng xong trả focus về nút mở menu.
export function useDrawerFocus(navRef, open, setOpen) {
  useEffect(() => {
    if (!open || !isDrawerMode()) return undefined;
    const drawer = navRef.current?.closest("aside");
    if (!drawer) return undefined;
    const opener = document.querySelector(".portal-menu-button");
    drawer.querySelector("button")?.focus({ preventScroll: true });

    const onKeyDown = (event) => {
      // Hộp thoại mở từ trong ngăn kéo (hồ sơ) tự xử lý phím của nó.
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = Array.from(drawer.querySelectorAll(FOCUSABLE_SELECTOR));
      const next = nextFocusIndex(nodes.length, nodes.indexOf(document.activeElement), event.shiftKey);
      if (next < 0) return;
      event.preventDefault();
      nodes[next].focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (isDrawerMode()) opener?.focus({ preventScroll: true });
    };
  }, [navRef, open, setOpen]);
}

// true khi chỗ đặt nút menu trong thanh trên đã cuộn khuất lên trên.
export function useScrolledPast(slotRef) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      setPast(!entry.isIntersecting && entry.boundingClientRect.bottom < 1 && entry.boundingClientRect.height > 0);
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, [slotRef]);
  return past;
}
