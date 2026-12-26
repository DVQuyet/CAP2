// Hình thu nhỏ của các trang in gọn cho phần xem trước: ô giấy đánh số, khung khối và vệt chữ. Hàm thuần.
const GAP = 6;
const round = (value) => Math.round(value * 10) / 10;
const box = (x, y, width, height) => `M${round(x)} ${round(y)}h${round(width)}v${round(height)}h${round(-width)}z`;

// Trang đọc rời: xếp thành lưới lấp khung xem trước tốt nhất.
function readingGrid(count, page, width, height) {
  const scaleOf = (columns) => Math.min((width - GAP * (columns - 1)) / columns / page.width, (height - GAP * (Math.ceil(count / columns) - 1)) / Math.ceil(count / columns) / page.height);
  return Array.from({ length: count }, (_, index) => index + 1).reduce((best, columns) => (scaleOf(columns) > scaleOf(best) ? columns : best), 1);
}

function foldMarks(plan) {
  const { area, scale } = plan;
  return plan.sheets.map((sheet) => ({
    panels: sheet.blocks.map((block) => [area.x + block.x * scale, area.y + block.y * scale, block.width * scale, block.height * scale]),
    marks: sheet.blocks.flatMap((block) => block.cards.map((card) => [
      area.x + (block.x + (block.width - block.innerWidth) / 2 + card.x) * scale, area.y + (block.y + block.innerTop + card.y) * scale, card.width * scale, card.height * scale,
    ])),
  }));
}

function listMarks({ pages, area, size, line, columnWidth, columnGap }) {
  return pages.map((sheet) => ({
    panels: [],
    marks: sheet.columns.flatMap((column) => column.rows.flatMap((row) => row.lines.filter((parts) => parts.length).map((parts, index) => {
      const last = parts[parts.length - 1];
      const width = Math.min(columnWidth - row.textX, last.x + last.text.length * size * 0.55);
      return [area.x + column.index * (columnWidth + columnGap) + row.textX, area.y + row.y + index * line + size * 0.4, width, size * 0.7];
    }))),
  }));
}

// print: { list, plan } từ composePrint. Trả { width, height, cells, panels, marks } với panels, marks là đường SVG gộp.
export function printMap({ list, plan }, width, height) {
  const sheets = list ? listMarks(plan) : foldMarks(plan);
  const { page } = plan;
  const columns = list ? readingGrid(sheets.length, page, width, height) : plan.grid.columns;
  const rows = Math.ceil(sheets.length / columns);
  const gap = list ? GAP : 0;
  const scale = Math.min((width - gap * (columns - 1)) / (columns * page.width), (height - gap * (rows - 1)) / (rows * page.height));
  const [w, h] = [page.width * scale, page.height * scale];
  const out = { width: round(columns * (w + gap) - gap), height: round(rows * (h + gap) - gap), cells: [], panels: "", marks: "" };
  sheets.forEach((sheet, index) => {
    const [x, y] = [(index % columns) * (w + gap), Math.floor(index / columns) * (h + gap)];
    out.cells.push({ number: index + 1, x: round(x), y: round(y), width: round(w), height: round(h), fontSize: round(Math.max(7, Math.min(28, h * 0.3, w * 0.5))) });
    const draw = ([left, top, boxWidth, boxHeight]) => box(x + left * scale, y + top * scale, boxWidth * scale, boxHeight * scale);
    out.panels += sheet.panels.map(draw).join("");
    out.marks += sheet.marks.map(draw).join("");
  });
  return out;
}
