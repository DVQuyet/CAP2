import { useCallback, useEffect, useMemo, useRef } from "react";
import { buildViewMemoryKey, isDefaultScale, parseViewMemory, serializeViewMemory } from "../model/viewMemory.js";
import { MOBILE_MIN_ZOOM } from "../model/viewportFit.js";

const SAVE_DELAY_MS = 500;
const DESKTOP_MIN_ZOOM = 0.18;
const MAX_ZOOM = 2.6;

// Nhớ mức thu phóng của cây theo tài khoản + dòng họ (localStorage). Ghi có giãn nhịp: lắng nghe scaleStore (chỉ báo khi
// mức thu phóng đổi), chờ người dùng dừng tay rồi mới ghi, không ghi theo từng khung hình. Đọc lại một lần ở lần canh đầu.
// Chỉ nhớ mức do người dùng tự chỉnh: cây vừa tự canh (hoặc bấm nút vừa màn hình) thì xóa số đã nhớ, về mặc định.
export function useTreeViewMemory(editor, view) {
  const { clan, currentAccount } = editor;
  const { scaleStore, autoFit, isTreeMobile } = view;
  const accountId = currentAccount?.account_id ?? currentAccount?.accountId ?? currentAccount?.id;
  const clanId = clan?.id;
  const key = buildViewMemoryKey(accountId, clanId);
  const restoredKeyRef = useRef(null);
  const fitScaleRef = useRef(null);

  useEffect(() => {
    if (!key) return undefined;
    let timer = 0;
    const write = () => {
      timer = 0;
      // Chưa canh xong lần đầu thì mức thu phóng còn là số khởi tạo: không ghi đè số đã nhớ.
      if (!autoFit.isSettled()) return;
      restoredKeyRef.current = key;
      try {
        const scale = scaleStore.get();
        if (isDefaultScale(scale, fitScaleRef.current)) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, serializeViewMemory({ accountId, clanId, scale }));
      } catch {
        // localStorage bị chặn hoặc đầy: bỏ qua, mức thu phóng chỉ sống trong phiên.
      }
    };
    const unsubscribe = scaleStore.subscribe(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(write, SAVE_DELAY_MS);
    });
    return () => {
      unsubscribe();
      if (!timer) return;
      window.clearTimeout(timer);
      write();
    };
  }, [accountId, autoFit, clanId, key, scaleStore]);

  // Mức thu phóng đã nhớ cho lần canh đầu của khóa này; đã dùng (hoặc đã ghi số mới) thì trả null.
  const savedScale = useCallback(() => {
    if (!key || restoredKeyRef.current === key) return null;
    try {
      const minScale = isTreeMobile ? MOBILE_MIN_ZOOM : DESKTOP_MIN_ZOOM;
      return parseViewMemory(window.localStorage.getItem(key), { accountId, clanId, minScale, maxScale: MAX_ZOOM })?.scale ?? null;
    } catch {
      return null;
    }
  }, [accountId, clanId, isTreeMobile, key]);
  const markRestored = useCallback(() => { restoredKeyRef.current = key; }, [key]);
  // Mức thu phóng mà lần tự canh gần nhất tính ra (trước khi áp mức đã nhớ).
  const noteFit = useCallback((scale) => { fitScaleRef.current = scale; }, []);

  return useMemo(() => ({ savedScale, markRestored, noteFit }), [markRestored, noteFit, savedScale]);
}
