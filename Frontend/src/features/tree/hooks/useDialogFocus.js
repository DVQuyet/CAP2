import { useEffect, useRef } from "react";
import { FOCUSABLE_SELECTOR, nextFocusIndex } from "../../../shared/utils/focusTrap";

// Focus cho bảng trượt / hộp thoại của cây: đưa focus vào MỘT lần khi mở (không giật lại khi cha vẽ lại, nếu không
// ô "Tìm người" mất focus sau mỗi chữ), Esc gọi onClose, Tab xoay vòng bên trong, đóng xong trả focus về nút đã mở.
// Trả về hàm onKeyDown gắn vào phần tử dialog (tabIndex={-1}).
export function useDialogFocus(sheetRef, onClose) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const trigger = document.activeElement;
    sheetRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (trigger instanceof HTMLElement && document.contains(trigger) && !trigger.closest("[aria-hidden='true']")) trigger.focus();
    };
  }, [sheetRef]);

  return (event) => {
    if (event.key !== "Tab" || !sheetRef.current) return;
    const nodes = Array.from(sheetRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
    const next = nextFocusIndex(nodes.length, nodes.indexOf(document.activeElement), event.shiftKey);
    if (next < 0) return;
    event.preventDefault();
    nodes[next].focus();
  };
}
