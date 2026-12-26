// Hình thu nhỏ của các trang in gọn cho phần xem trước: ô giấy đánh số, khung khối và vệt chữ. Hàm thuần.
const round = (value) => Math.round(value * 10) / 10;
const box = (x, y, width, height) => `M${round(x)} ${round(y)}h${round(width)}v${round(height)}h${round(-width)}z`;

function foldMarks(plan) {
  const { area, scale } = plan;
  return plan.sheets.map((sheet) => ({
    panels: sheet.blocks.map((block) => [area.x + block.x * scale, area.y + block.y * scale, block.width * scale, block.height * scale]),
    marks: sheet.blocks.flatMap((block) => block.cards.map((card) => [
      area.x + (block.x + (block.width - block.innerWidth) / 2 + card.x) * scale, area.y + (block.y + block.innerTop + card.y) * scale, card.width * scale, card.height * scale,
    ])),
  }));
}

// print: { plan } từ composePrint. Trả { width, height, cells, panels, marks } với panels, marks là đường SVG gộp.
export function printMap({ plan }, width, height) {
  const sheets = foldMarks(plan);
  const { page } = plan;
  const { columns, rows } = plan.grid;
  const scale = Math.min(width / (columns * page.width), height / (rows * page.height));
  const [w, h] = [page.width * scale, page.height * scale];
  const out = { width: round(columns * w), height: round(rows * h), cells: [], panels: "", marks: "" };
  sheets.forEach((sheet, index) => {
    const [x, y] = [(index % columns) * w, Math.floor(index / columns) * h];
    out.cells.push({ number: index + 1, x: round(x), y: round(y), width: round(w), height: round(h), fontSize: round(Math.max(7, Math.min(28, h * 0.3, w * 0.5))) });
    const draw = ([left, top, boxWidth, boxHeight]) => box(x + left * scale, y + top * scale, boxWidth * scale, boxHeight * scale);
    out.panels += sheet.panels.map(draw).join("");
    out.marks += sheet.marks.map(draw).join("");
  });
  return out;
}
