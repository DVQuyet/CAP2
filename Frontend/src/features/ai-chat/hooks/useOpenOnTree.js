import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getStoredUser } from "../../../shared/utils/auth";
import { buildTreeFocusUrl, isTreePath, TREE_FOCUS_EVENT } from "../../../shared/utils/treeFocusParams";
import { FULLSCREEN_QUERY } from "./useVisualViewport";

const TREE_CANVAS_SELECTOR = ".fte-viewport";
const TREE_WAIT_STEP_MS = 200;
const TREE_WAIT_MAX_STEPS = 50;

// Trang cây có phần đầu trang phía trên khung vẽ; không cuộn thì trên điện thoại người vừa mở nằm ngoài màn hình.
// Trang cây tải chậm nên chờ khung vẽ hiện ra (tối đa 10 giây), rồi cuộn vừa đủ để thấy cả khung.
function revealTreeCanvas(step = 0) {
  const canvas = document.querySelector(TREE_CANVAS_SELECTOR);
  if (canvas) canvas.scrollIntoView({ block: "nearest" });
  else if (step < TREE_WAIT_MAX_STEPS) window.setTimeout(() => revealTreeCanvas(step + 1), TREE_WAIT_STEP_MS);
}

// Mở cây gia phả và đưa tới người (hoặc đường quan hệ) được nhắc. Đang ở trang cây thì báo bằng sự kiện, không tải lại trang.
// Điện thoại: khung chat phủ kín màn hình nên đóng lại để thấy cây.
export default function useOpenOnTree(onClose) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return useCallback((personIds, pathIds = []) => {
    const url = buildTreeFocusUrl(getStoredUser()?.role, personIds, pathIds);
    if (!url) return;
    if (isTreePath(pathname) && url.startsWith(pathname)) {
      window.dispatchEvent(new CustomEvent(TREE_FOCUS_EVENT, { detail: { focus: personIds[0], highlight: personIds, path: pathIds } }));
    } else navigate(url);
    if (window.matchMedia?.(FULLSCREEN_QUERY).matches) onClose?.();
    window.setTimeout(() => revealTreeCanvas(), TREE_WAIT_STEP_MS);
  }, [navigate, onClose, pathname]);
}
