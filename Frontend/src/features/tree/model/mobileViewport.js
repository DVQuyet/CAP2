import { centerX, centerY } from "./geometry.js";
import { MOBILE_TREE_NAME } from "./config.js";

export const mobileViewportStyle = Object.freeze({
  "--tc-mobile-name-min": `${MOBILE_TREE_NAME.minPx}px`,
  "--tc-mobile-name-boost": MOBILE_TREE_NAME.maxBoost,
  "--tc-meta-size": `${MOBILE_TREE_NAME.metaPx}px`,
  "--fte-dock-clearance": `${MOBILE_TREE_NAME.dockClearance}px`,
});

// Thẻ cao nhất (tọa độ khung vẽ firstCardY) đã trôi lên tới mép dưới chữ tiêu đề chưa.
export function titleOverlapsCards({ positionY = 0, scale = 1 }, firstCardY, titleBottom) {
  return positionY + firstCardY * scale < titleBottom;
}

export function mobileFocusPosition(nodes, anchor, { width, scale, padding, top, usableHeight }) {
  const x = width / 2 - centerX(anchor) * scale;
  const y = top + Math.max(anchor.height * scale / 2, usableHeight / 4) - centerY(anchor) * scale;
  const roomOnRight = width - padding - (x + (anchor.x + anchor.width) * scale);
  // Ưu tiên giữ đủ lề cho thẻ chỉ vừa chạm mép trái, trong phần còn lại phía phải thẻ trọng tâm.
  let nudge = 0;
  for (const node of nodes) {
    const left = x + node.x * scale;
    const row = y + node.y * scale;
    if (row >= top && row < top + usableHeight && left >= -padding && left < padding) {
      nudge = Math.max(nudge, padding - left);
    }
  }
  return { x: x + Math.max(0, Math.min(nudge, roomOnRight)), y, scale };
}
