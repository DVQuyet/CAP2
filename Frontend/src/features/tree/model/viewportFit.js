import { centerX, clamp, toInt } from "./geometry.js";

export const MOBILE_MIN_ZOOM = 0.12;

export function fitTreeViewport(nodes, { width, height }, { mobile, laneGutter = 0 }) {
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
  const topPadding = verticalPadding + (mobile ? 48 : 0);
  const horizontalPadding = mobile ? 16 : verticalPadding;
  const usableWidth = Math.max(1, width - horizontalPadding * 2);
  const usableHeight = Math.max(1, height - verticalPadding * 2);
  const widthScale = usableWidth / treeWidth;
  const fitScale = Math.min(widthScale, usableHeight / treeHeight);

  // Cây quá rộng ở mức zoom tối thiểu: cho thấy thẻ trên cùng gần tâm cây nhất.
  if (mobile && widthScale < MOBILE_MIN_ZOOM) {
    let root;
    for (const node of nodes) {
      if (toInt(node.y) !== bounds.top) continue;
      if (!root || Math.abs(centerX(node) - treeCenterX) < Math.abs(centerX(root) - treeCenterX)) root = node;
    }
    const scale = clamp(usableWidth / root.width, MOBILE_MIN_ZOOM, 0.3);
    return { x: width / 2 - centerX(root) * scale, y: topPadding - bounds.top * scale, scale };
  }

  const scale = clamp(fitScale, mobile ? MOBILE_MIN_ZOOM : 0.2, 1);
  const x = width / 2 - treeCenterX * scale;
  const y = treeHeight * scale > usableHeight
    ? topPadding - bounds.top * scale
    : height / 2 - (bounds.top + treeHeight / 2) * scale;
  return { x, y, scale };
}
