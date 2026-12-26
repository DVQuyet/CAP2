import { MOBILE_TREE_NAME } from "./config.js";
import { centerX, centerY, clamp, toInt } from "./geometry.js";

// Mức thu nhỏ nhất mà tên trên thẻ còn đọc được (khoảng 11 px sau khi chữ đã bù zoom: máy tính tối đa ×3, điện thoại ×1,4).
export const PATH_MIN_SCALE = Object.freeze({ desktop: 0.22, mobile: 0.46 });
const PATH_MAX_SCALE = 1.4;
// Chừa chỗ cho dải "Đang tô sáng đường quan hệ" phía trên; điện thoại còn chừa tiêu đề và cụm nút nổi.
const PADDING = Object.freeze({
  desktop: { side: 90, top: 90, bottom: 90 },
  mobile: { side: 16, top: MOBILE_TREE_NAME.titleClearance, bottom: MOBILE_TREE_NAME.dockClearance },
});

// Khung nhìn chứa trọn các thẻ trên đường quan hệ. fits = false khi thu tới mức nhỏ nhất vẫn không trọn:
// lúc đó canh vào thẻ đầu đường, vì giữa khung bao có thể là khoảng trống giữa hai nhánh.
export function fitPathViewport(nodes, area, { mobile = false } = {}) {
  if (!nodes.length || !(area.width > 0) || !(area.height > 0)) return null;
  const pad = PADDING[mobile ? "mobile" : "desktop"];
  const width = Math.max(1, area.width - pad.side * 2);
  const height = Math.max(1, area.height - pad.top - pad.bottom);
  const left = Math.min(...nodes.map((node) => toInt(node.x)));
  const top = Math.min(...nodes.map((node) => toInt(node.y)));
  const right = Math.max(...nodes.map((node) => toInt(node.x) + node.width));
  const bottom = Math.max(...nodes.map((node) => toInt(node.y) + node.height));
  const wanted = Math.min(width / Math.max(1, right - left), height / Math.max(1, bottom - top));
  const minScale = PATH_MIN_SCALE[mobile ? "mobile" : "desktop"];
  const fits = wanted >= minScale;
  const scale = clamp(wanted, minScale, PATH_MAX_SCALE);
  const center = fits ? { x: (left + right) / 2, y: (top + bottom) / 2 } : { x: centerX(nodes[0]), y: centerY(nodes[0]) };
  return {
    x: area.x + pad.side + width / 2 - center.x * scale,
    y: area.y + pad.top + height / 2 - center.y * scale,
    scale, fits,
  };
}

// Người kế tiếp khi bấm nút trước/sau; ở hai đầu đường thì đứng yên.
export const stepPathIndex = (index, delta, count) => clamp(index + delta, 0, Math.max(0, count - 1));
