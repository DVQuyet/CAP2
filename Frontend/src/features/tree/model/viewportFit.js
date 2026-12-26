import { MOBILE_TREE_NAME } from "./config.js";
import { centerX, centerY, clamp, toInt } from "./geometry.js";
import { findTopCard } from "./viewportFocus.js";
import { mobileFocusPosition } from "./mobileViewport.js";

export const MOBILE_MIN_ZOOM = 0.12;

export function fitTreeViewport(nodes, { width, height }, { mobile, laneGutter = 0, fontSize, focusNode, fitAll = false }) {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const node of nodes) {
    const x = toInt(node.x);
    const y = toInt(node.y);
    bounds.left = Math.min(bounds.left, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.right = Math.max(bounds.right, x + node.width);
    bounds.bottom = Math.max(bounds.bottom, y + node.height);
  }

  bounds.left -= laneGutter;
  const treeWidth = Math.max(1, bounds.right - bounds.left);
  const treeHeight = Math.max(1, bounds.bottom - bounds.top);
  const treeCenterX = bounds.left + treeWidth / 2;
  const verticalPadding = mobile ? 42 : 92;
  const readable = mobile && fontSize > 0;
  const topPadding = mobile ? MOBILE_TREE_NAME.titleClearance : verticalPadding;
  const horizontalPadding = mobile ? 16 : verticalPadding;
  const usableWidth = Math.max(1, width - horizontalPadding * 2);
  const usableHeight = Math.max(1, height - (mobile ? MOBILE_TREE_NAME.dockClearance : verticalPadding) - topPadding);
  const centerScreenY = topPadding + usableHeight / 2;
  const fitScale = Math.min(usableWidth / treeWidth, usableHeight / treeHeight);

  const floor = readable ? MOBILE_TREE_NAME.minPx / (fontSize * MOBILE_TREE_NAME.maxBoost) : MOBILE_MIN_ZOOM;
  if (!fitAll && mobile && (readable ? fitScale : usableWidth / treeWidth) < floor) {
    const anchor = focusNode || findTopCard(nodes, bounds.top, treeCenterX, readable);
    const scale = clamp(Math.min(usableWidth / anchor.width, usableHeight / anchor.height), MOBILE_MIN_ZOOM, readable ? floor : 0.3);
    return readable ? mobileFocusPosition(nodes, anchor, { width, scale, padding: horizontalPadding, top: topPadding, usableHeight })
      : { x: width / 2 - centerX(anchor) * scale, y: topPadding - bounds.top * scale, scale };
  }

  // setTransform cho phép thu cả cây dưới minScale của cử chỉ và nút zoom tay.
  const scale = fitAll ? Math.min(fitScale, 1) : clamp(fitScale, mobile ? MOBILE_MIN_ZOOM : 0.2, 1);
  const tooTall = treeHeight * scale > usableHeight;
  // Cây rộng hơn khung ở mức thu nhỏ nhất: giữa cây có thể là khoảng trống giữa hai nhánh, nên căn vào một thẻ có thật.
  const anchor = treeWidth * scale > usableWidth + 1 ? focusNode || findTopCard(nodes, bounds.top, treeCenterX, true) : null;
  const y = tooTall
    ? topPadding - bounds.top * scale
    : centerScreenY - (bounds.top + treeHeight / 2) * scale;
  return {
    x: width / 2 - (anchor ? centerX(anchor) : treeCenterX) * scale,
    y: tooTall && anchor && focusNode ? centerScreenY - centerY(anchor) * scale : y,
    scale,
  };
}
