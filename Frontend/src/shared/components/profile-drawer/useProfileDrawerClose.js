import { useCallback, useEffect, useMemo, useRef } from "react";
import useDismissable from "../../hooks/useDismissable";
import { buildDrawerForms } from "../../utils/profileDrawerForms.js";
import { isProfileDrawerDirty } from "../../utils/profileDrawerDirty.js";

// Mọi đường đóng ngăn hồ sơ (bấm nền, nút X, Esc) đi qua requestClose: đang gõ dở thì hỏi "Bỏ thay đổi?" trước.
// Mốc so là form dựng từ hồ sơ đã lưu, nên phần vừa lưu xong không còn tính là gõ dở.
export default function useProfileDrawerClose({ open, onClose, profile, forms, avatarPending, discard }) {
  const { requestClose: closeWithCheck } = useDismissable();
  const askingRef = useRef(false);
  const savedForms = useMemo(() => buildDrawerForms(profile), [profile]);
  const dirty = avatarPending || isProfileDrawerDirty(savedForms, forms);

  const requestClose = useCallback(async () => {
    // Hộp hỏi đang mở thì không hỏi chồng thêm lần nữa.
    if (askingRef.current) return;
    askingRef.current = true;
    try {
      await closeWithCheck(() => {
        if (dirty) discard(savedForms);
        onClose?.();
      }, dirty);
    } finally {
      askingRef.current = false;
    }
  }, [closeWithCheck, dirty, discard, savedForms, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, requestClose]);

  return requestClose;
}
