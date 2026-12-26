import { serializeViewMemory, treeCenter } from "../model/viewMemory.js";

const SAVE_DELAY_MS = 500;

function atTarget({ positionX, positionY, scale }, target) {
  return target && Math.abs(positionX - target.x) < 0.01 && Math.abs(positionY - target.y) < 0.01
    && Math.abs(scale - target.scale) < 0.000001;
}

// onChange của thư viện zoom nhận cả thao tác kéo không đổi scale. Chỉ đo khung sau khi dừng tay.
export function observeTreeView({ key, accountId, clanId, autoFit, instance, viewport }) {
  if (!instance || !viewport) return null;
  let timer;
  let target;
  let pending;

  function flush(clear = false) {
    window.clearTimeout(timer);
    const state = pending;
    pending = null;
    try {
      if (clear) return window.localStorage.removeItem(key);
      if (!state || !(state.scale > 0) || !Number.isFinite(state.scale)) return;
      const { width, height } = viewport.getBoundingClientRect();
      if (!width || !height) return;
      const center = treeCenter(state, { width, height });
      if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) return;
      window.localStorage.setItem(key, serializeViewMemory({ accountId, clanId, scale: state.scale, center }));
    } catch {
      // Bộ nhớ trình duyệt bị chặn hoặc đầy, góc nhìn chỉ còn trong phiên này.
    }
  }

  const unsubscribe = instance.onChange(({ state }) => {
    if (!autoFit.isSettled() || instance.isAnimating || atTarget(state, target)) return;
    target = null;
    // Thư viện sửa trực tiếp state trong khung hình sau. Giữ riêng tọa độ cuối của người dùng.
    pending ??= {};
    pending.positionX = state.positionX;
    pending.positionY = state.positionY;
    pending.scale = state.scale;
    window.clearTimeout(timer);
    timer = window.setTimeout(flush, SAVE_DELAY_MS);
  });
  return {
    beforeFit(next, clear) {
      flush(clear);
      target = next;
    },
    dispose() {
      unsubscribe();
      flush();
    },
  };
}
