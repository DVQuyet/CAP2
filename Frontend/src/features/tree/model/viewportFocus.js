import { centerX, centerY, toInt } from "./geometry.js";

export function findTopCard(nodes, top, center, preferCouple) {
  let closest;
  for (const node of nodes) {
    if (toInt(node.y) !== top) continue;
    const members = preferCouple ? node.personIds?.length ?? 1 : 1;
    const closestMembers = preferCouple ? closest?.personIds?.length ?? 1 : 1;
    if (!closest || members > closestMembers ||
      (members === closestMembers && Math.abs(centerX(node) - center) < Math.abs(centerX(closest) - center))) closest = node;
  }
  return closest;
}

// Điểm cần đưa vào giữa khi tới một người. Thẻ vợ chồng nằm ngang rộng hơn chỗ trống (điện thoại) thì lấy nửa thẻ của người đó.
export function focusPoint(node, personId, freeWidth) {
  const wide = node.husband && node.wife && node.width > node.height && node.width > freeWidth;
  const side = wide ? (Number(node.husband.id) === personId ? -0.25 : 0.25) : 0;
  return { x: centerX(node) + node.width * side, y: centerY(node) };
}

const MIN_FREE_WIDTH = 260;
const MIN_FREE_HEIGHT = 180;

// Phần khung cây còn nhìn thấy khi có một khung nổi che lên (trợ lý AI): lấy dải trống rộng nhất ở một trong bốn phía.
// Không giao nhau, hoặc dải nào cũng không đủ chỗ cho một thẻ thì dùng cả khung. x, y tính từ góc trái trên của khung cây.
export function visibleViewport(rect, cover) {
  const full = { x: 0, y: 0, width: rect.width, height: rect.height };
  if (!cover || !(cover.width > 0 && cover.height > 0)) return full;
  const left = Math.max(0, cover.left - rect.left);
  const top = Math.max(0, cover.top - rect.top);
  const right = Math.min(rect.width, cover.left + cover.width - rect.left);
  const bottom = Math.min(rect.height, cover.top + cover.height - rect.top);
  if (left >= right || top >= bottom) return full;
  const free = [
    { ...full, width: left },
    { ...full, x: right, width: rect.width - right },
    { ...full, height: top },
    { ...full, y: bottom, height: rect.height - bottom },
  ].filter((area) => area.width >= MIN_FREE_WIDTH && area.height >= MIN_FREE_HEIGHT);
  return free.reduce((best, area) => (best && best.width * best.height >= area.width * area.height ? best : area), null) || full;
}

// Khung cây cao hoặc rộng hơn cửa sổ thì một phần nằm ngoài màn hình: chỉ tính phần còn trong cửa sổ,
// kẻo thẻ được đưa vào giữa khung mà vẫn khuất dưới mép. Phần còn lại quá nhỏ thì giữ nguyên vùng cũ.
export function clipToScreen(area, rect, screen) {
  const left = Math.max(area.x, -rect.left);
  const top = Math.max(area.y, -rect.top);
  const right = Math.min(area.x + area.width, screen.width - rect.left);
  const bottom = Math.min(area.y + area.height, screen.height - rect.top);
  if (right - left < MIN_FREE_WIDTH || bottom - top < MIN_FREE_HEIGHT) return area;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Dữ liệu tải lại có thể xếp cây rộng ra (thêm người): đo xem người mốc đã dời bao nhiêu để kéo khung nhìn theo.
// Mốc là người đang chọn, không có thì thẻ gần tâm vùng nhìn nhất mà bản mới vẫn còn. Map: id người -> thẻ.
export function anchorShift(before, after, center, preferId) {
  let anchorId = before.has(preferId) && after.has(preferId) ? preferId : null;
  if (anchorId === null) {
    let nearest = Infinity;
    before.forEach((node, id) => {
      const distance = Math.hypot(node.x + node.width / 2 - center.x, node.y + node.height / 2 - center.y);
      if (distance < nearest && after.has(id)) {
        nearest = distance;
        anchorId = id;
      }
    });
  }
  if (anchorId === null) return { dx: 0, dy: 0 };
  return { dx: after.get(anchorId).x - before.get(anchorId).x, dy: after.get(anchorId).y - before.get(anchorId).y };
}
