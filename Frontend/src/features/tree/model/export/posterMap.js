// Sơ đồ ghép thu nhỏ: hình cây với ô đánh số cho từng tờ. Dùng chung cho xem trước và cho tờ hướng dẫn. Hàm thuần.
const LINE_GAP = 14;
const MAX_LINES = 12;

const round = (value) => Math.round(value * 10) / 10;

// Cây rộng thường chỉ có một hàng tờ dài hàng chục tờ: vẽ liền một dải thì mỗi ô bé như sợi chỉ, nên ngắt dải
// thành nhiều dòng như ngắt dòng chữ. Tấm có từ hai hàng tờ trở lên thì giữ nguyên hình.
function splitLines({ frame, sheets, rows }, count) {
  const height = frame.height;
  if (rows.length > 2 || count === 1) return [{ x0: frame.x, x1: frame.x + frame.width, y0: frame.y, height, sheets }];
  const size = Math.ceil(sheets.length / count);
  const lines = [];
  for (let index = 0; index < sheets.length; index += size) {
    const part = sheets.slice(index, index + size);
    lines.push({ x0: part[0].x0, x1: part[part.length - 1].x1, y0: frame.y, height, sheets: part });
  }
  return lines;
}

const scaleFor = (lines, width, height) => Math.min(
  width / Math.max(...lines.map((line) => line.x1 - line.x0)),
  (height - LINE_GAP * (lines.length - 1)) / lines.reduce((sum, line) => sum + line.height, 0),
);

// width/height: khung dành cho sơ đồ. Trả { width, height, cards, cells }: cards là đường SVG gộp mọi thẻ,
// cells là ô của từng tờ kèm cỡ chữ số tờ.
export function posterMap({ poster, nodes, width, height }) {
  const options = Array.from({ length: Math.min(MAX_LINES, poster.sheets.length) }, (_, index) => splitLines(poster, index + 1))
    .map((lines) => ({ lines, scale: scaleFor(lines, width, height) }));
  const { lines, scale } = options.reduce((best, item) => (item.scale > best.scale * 1.001 ? item : best));
  let cards = "";
  let top = 0;
  const cells = [];
  lines.forEach((line) => {
    const left = lines.length === 1 ? (width - (line.x1 - line.x0) * scale) / 2 : 0;
    const x = (value) => round(left + (value - line.x0) * scale);
    const y = (value) => round(top + (value - line.y0) * scale);
    nodes.forEach((node) => {
      const middle = node.x + node.width / 2;
      if (middle < line.x0 || middle >= line.x1) return;
      const [w, h] = [round(node.width * scale), round(node.height * scale)];
      cards += `M${x(node.x)} ${y(node.y)}h${w}v${h}h${-w}z`;
    });
    line.sheets.forEach((sheet) => {
      const cell = { number: sheet.number, x: x(sheet.x0), y: y(sheet.y0), width: round((sheet.x1 - sheet.x0) * scale), height: round((sheet.y1 - sheet.y0) * scale) };
      cells.push({ ...cell, fontSize: round(Math.max(6, Math.min(30, cell.width / 2.4, cell.height * 0.6))) });
    });
    top += line.height * scale + LINE_GAP;
  });
  return { width, height: round(top - LINE_GAP), cards, cells };
}
