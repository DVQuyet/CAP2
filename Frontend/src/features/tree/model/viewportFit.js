import { MOBILE_TREE_NAME } from "./config.js";
import { centerX, centerY, clamp, toInt } from "./geometry.js";
import { findTopCard } from "./viewportFocus.js";

export const MOBILE_MIN_ZOOM = 0.12;

export function fitTreeViewport(nodes, { width, height }, { mobile, laneGutter = 0, fontSize, focusNode }) {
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
  const topPadding = readable ? MOBILE_TREE_NAME.titleClearance : verticalPadding;
  const horizontalPadding = mobile ? 16 : verticalPadding;
  const usableWidth = Math.max(1, width - horizontalPadding * 2);
  const usableHeight = Math.max(1, height - verticalPadding - topPadding);
  const centerScreenY = topPadding + usableHeight / 2;
  const widthScale = usableWidth / treeWidth;
  const fitScale = Math.min(widthScale, usableHeight / treeHeight);

  const floor = readable ? MOBILE_TREE_NAME.minPx / (fontSize * MOBILE_TREE_NAME.maxBoost) : MOBILE_MIN_ZOOM;
  if (mobile && (readable ? fitScale : widthScale) < floor) {
    const anchor = focusNode || findTopCard(nodes, bounds.top, treeCenterX, readable);
    const scale = clamp(Math.min(usableWidth / anchor.width, usableHeight / anchor.height), MOBILE_MIN_ZOOM, readable ? floor : 0.3);
    return { x: width / 2 - centerX(anchor) * scale, y: readable ? centerScreenY - centerY(anchor) * scale : 90 - bounds.top * scale, scale };
  }

  const scale = clamp(fitScale, mobile ? MOBILE_MIN_ZOOM : 0.2, 1);
  const x = width / 2 - treeCenterX * scale;
  const y = treeHeight * scale > usableHeight
    ? verticalPadding + (mobile ? 48 : 0) - bounds.top * scale
    : centerScreenY - (bounds.top + treeHeight / 2) * scale;
  return { x, y, scale };
}
