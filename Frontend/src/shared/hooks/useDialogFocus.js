import { useCallback, useEffect, useRef } from "react";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "../utils/focusTrap.js";
import { lockPageScroll } from "../utils/scrollLock.js";

// Hành vi chung cho hộp thoại tự dựng (chưa dùng ui/Modal): mở thì khóa cuộn nền và đưa focus vào hộp,
// đóng thì trả focus về nút đã mở. Trả onKeyDown giữ Tab trong hộp. Esc do escapeCloseOverlay lo.
export default function useDialogFocus(dialogRef, { open = true, initialSelector = FOCUSABLE_SELECTOR } = {}) {
  const triggerRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    if (!dialog?.contains(document.activeElement)) triggerRef.current = document.activeElement;
    const unlock = lockPageScroll();
    dialog?.querySelector(initialSelector)?.focus();
    return () => {
      unlock();
      const trigger = triggerRef.current;
      // Hộp còn trên trang nghĩa là effect chỉ chạy lại (StrictMode): không kéo focus ra ngoài.
      setTimeout(() => {
        if (!dialog?.isConnected && trigger?.isConnected) trigger.focus();
      }, 0);
    };
  }, [dialogRef, open, initialSelector]);

  return useCallback((event) => {
    if (event.key !== "Tab") return;
    event.stopPropagation(); // hộp mở từ trong hộp khác: chỉ hộp trong cùng giữ Tab
    const nodes = Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE_SELECTOR) || []);
    const next = nextFocusIndex(nodes.length, nodes.indexOf(document.activeElement), event.shiftKey);
    if (next < 0) return;
    event.preventDefault();
    nodes[next].focus();
  }, [dialogRef]);
}
