// Giãn khoảng cách giữa các đời để cây lấp đầy trang giấy cao hơn cây. Hàm thuần.
// Chỉ kéo dài khe trống giữa các hàng thẻ; thẻ giữ nguyên cỡ nên chữ và ảnh không méo.

// Khe giữa hai đời không giãn quá mức này: xa quá thì khó dò cha mẹ với con.
export const MAX_GAP_STRETCH = 3;
const PAIR = /(-?\d+(?:\.\d+)?)([\s,]+)(-?\d+(?:\.\d+)?)/g;

// Các hàng thẻ (gộp thẻ chồng nhau theo chiều dọc) từ trên xuống.
function rowBands(nodes) {
  const bands = [];
  [...nodes].sort((a, b) => a.y - b.y).forEach(({ y, height }) => {
    const current = bands[bands.length - 1];
    if (current && y <= current.to) current.to = Math.max(current.to, y + height);
    else bands.push({ from: y, to: y + height });
  });
  return bands;
}

// extra: chiều cao muốn thêm (đơn vị của cây). Trả { nodes, lines, added }, added có thể ít hơn vì giới hạn giãn.
export function stretchRows({ nodes, lines, extra }) {
  const bands = rowBands(nodes);
  const gaps = bands.slice(1).map((band, index) => ({ from: bands[index].to, to: band.from }));
  const total = gaps.reduce((sum, gap) => sum + gap.to - gap.from, 0);
  if (extra <= 0 || total <= 0) return { nodes, lines, added: 0 };
  const factor = Math.min(MAX_GAP_STRETCH, 1 + extra / total);
  const move = (y) => gaps.reduce((sum, gap) => sum + (Math.min(Math.max(y, gap.from), gap.to) - gap.from) * (factor - 1), y);
  const round = (value) => Math.round(value * 100) / 100;
  return {
    nodes: nodes.map((node) => ({ ...node, y: round(move(node.y)) })),
    lines: lines.map((line) => ({ ...line, d: line.d.replace(PAIR, (_, x, space, y) => `${x}${space}${round(move(Number(y)))}`) })),
    added: total * (factor - 1),
  };
}
