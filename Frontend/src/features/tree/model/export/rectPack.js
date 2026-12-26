// Xếp các hình chữ nhật vào nhiều tờ giấy cùng cỡ, không xoay, không chồng (thuật toán "maxrects"). Hàm thuần.
const EPSILON = 0.01;
const contains = (outer, inner) => inner.x >= outer.x - EPSILON && inner.y >= outer.y - EPSILON
  && inner.x + inner.width <= outer.x + outer.width + EPSILON && inner.y + inner.height <= outer.y + outer.height + EPSILON;

// Các phần trống còn lại của `free` sau khi đặt `used` vào.
function splitFree(free, used) {
  const right = free.x + free.width;
  const bottom = free.y + free.height;
  if (used.x >= right || used.x + used.width <= free.x || used.y >= bottom || used.y + used.height <= free.y) return [free];
  return [
    { ...free, width: used.x - free.x },
    { ...free, x: used.x + used.width, width: right - used.x - used.width },
    { ...free, height: used.y - free.y },
    { ...free, y: used.y + used.height, height: bottom - used.y - used.height },
  ].filter(({ width, height }) => width > 1 && height > 1);
}

// Chỗ cao nhất rồi tới trái nhất: đọc tờ giấy từ trên xuống.
function findSpot(page, { width, height }) {
  return page.free.filter((free) => free.width + EPSILON >= width && free.height + EPSILON >= height)
    .sort((a, b) => a.y - b.y || a.x - b.x)[0] || null;
}

function occupy(page, rect) {
  const pieces = page.free.flatMap((free) => splitFree(free, rect));
  page.free = pieces.filter((piece, index) => !pieces.some((other, at) => at !== index && contains(other, piece) && (at < index || !contains(piece, other))));
}

// items: [{ width, height }] theo thứ tự muốn đọc; mỗi hình vào tờ sớm nhất còn chỗ, nhưng không lùi quá lookBack tờ
// so với tờ mới nhất để thứ tự đọc không xáo trộn. firstTop: phần đầu tờ thứ nhất chừa cho tiêu đề.
// Trả { pages, spots }: số tờ và [{ page, x, y }] cùng thứ tự với items.
export function packRects(items, { width, height, gap = 0, firstTop = 0, lookBack = Infinity }) {
  const pages = [];
  const spots = items.map((item) => {
    const size = { width: Math.min(item.width, width), height: Math.min(item.height, height) };
    for (let index = Math.max(0, pages.length - 1 - lookBack); ; index += 1) {
      if (!pages[index]) {
        const top = index ? 0 : firstTop;
        pages.push({ free: [{ x: 0, y: top, width: width + gap, height: height + gap - top }] });
      }
      const spot = findSpot(pages[index], { width: size.width + gap, height: size.height + gap });
      if (spot) {
        occupy(pages[index], { x: spot.x, y: spot.y, width: size.width + gap, height: size.height + gap });
        return { page: index, x: spot.x, y: spot.y };
      }
    }
  });
  return { pages: pages.length, spots };
}
