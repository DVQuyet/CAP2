import { useLayoutEffect, useMemo, useRef } from "react";
import { buildViewMemoryKey, parseViewMemory, shouldClearView } from "../model/viewMemory.js";
import { MOBILE_MIN_ZOOM } from "../model/viewportFit.js";
import { observeTreeView } from "./observeTreeView.js";

const DESKTOP_MIN_ZOOM = 0.18;
const MAX_ZOOM = 2.6;

// Mỗi khóa chỉ khôi phục một lần. Đổi tài khoản hoặc họ thì dừng ghi vào khóa cũ.
export function useTreeViewMemory(editor, view, resetCollapse) {
  const { clan, currentAccount } = editor;
  const { autoFit, isTreeMobile, transformReady, transformApiRef, viewportRef } = view;
  const accountId = currentAccount?.account_id ?? currentAccount?.accountId ?? currentAccount?.id;
  const clanId = clan?.id ?? clan?.clan_id;
  const key = buildViewMemoryKey(accountId, clanId);
  const restoredKeyRef = useRef(null);
  const resetRef = useRef(undefined);
  const observer = useRef(null);

  useLayoutEffect(() => {
    if (!key || !transformReady) return undefined;
    const subscription = observeTreeView({ key, accountId, clanId, autoFit,
      instance: transformApiRef.current?.instance, viewport: viewportRef.current });
    observer.current = subscription;
    return () => {
      subscription?.dispose();
      observer.current = null;
    };
  }, [accountId, autoFit, clanId, key, transformApiRef, transformReady, viewportRef]);

  return useMemo(() => ({
    savedView() {
      if (!key || restoredKeyRef.current === key) return null;
      try {
        const minScale = isTreeMobile ? MOBILE_MIN_ZOOM : DESKTOP_MIN_ZOOM;
        return parseViewMemory(window.localStorage.getItem(key), { accountId, clanId, minScale, maxScale: MAX_ZOOM });
      } catch {
        return null;
      }
    },
    noteFit(target, fitAll) {
      const action = fitAll && resetRef.current !== key ? "fitScreen" : "autoFit";
      if (fitAll) {
        // Lệnh vừa màn hình thay thế cả lần kiểm tra hoạt ảnh canh trước đó.
        autoFit.hold();
        autoFit.release();
      }
      observer.current?.beforeFit(target, shouldClearView(action));
      restoredKeyRef.current = key;
      resetRef.current = undefined;
    },
    resetView() {
      // Chờ nhánh mặc định được vẽ lại rồi mới đo cây để canh vừa khung.
      observer.current?.beforeFit(null, shouldClearView("resetView"));
      restoredKeyRef.current = key;
      resetRef.current = key;
      resetCollapse();
    },
    needsReset: () => resetRef.current === key,
  }), [accountId, autoFit, clanId, isTreeMobile, key, resetCollapse]);
}
