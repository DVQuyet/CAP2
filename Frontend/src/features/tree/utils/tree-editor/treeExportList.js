// Vẽ các trang của bố cục "danh sách phả hệ": chữ theo dòng, đường nối dạng cây thư mục.
import { TONE } from "../../model/export/listRows.js";
import { createPen } from "../../model/export/printOps.js";
import { createPage, drawFoot, drawHeader } from "./treeExportPrintParts.js";

const BASELINE = 1.08; // chân chữ của dòng đầu, tính từ đỉnh dòng (em)

function drawRails(pen, row, { indent, line, size }, palette) {
  if (!row.depth) return;
  const middle = row.y + line * 0.5;
  const bottom = row.y + row.height;
  const at = (level) => (level - 1) * indent + size * 0.55;
  const parts = row.rails.flatMap((open, index) => (open ? [[[at(index + 1), row.y], [at(index + 1), bottom]]] : []));
  const own = at(row.depth);
  parts.push([[own, row.y], [own, row.last ? middle : bottom]]);
  if (row.kind !== "group") parts.push([[own, middle], [row.depth * indent - size * 0.1, middle]]);
  pen.lines(parts, { stroke: palette.line, line: Math.max(0.6, size * 0.06) });
}

function drawRow(pen, row, plan, palette) {
  const { size, line, indent } = plan;
  const tones = { [TONE.INK]: palette.ink, [TONE.MUTED]: palette.muted, [TONE.ACCENT]: palette.accent };
  drawRails(pen, row, plan, palette);
  if (row.kind !== "group") {
    pen.text(row.depth * indent + size * 0.75, row.y + size * BASELINE, row.generation, { size: size * 0.78, fill: palette.accent, bold: true, anchor: "middle" });
  }
  row.lines.forEach((parts, index) => parts.forEach((part) => {
    if (part.text) pen.text(row.textX + part.x, row.y + index * line + size * BASELINE, part.text, { size, fill: tones[part.tone], bold: part.bold });
  }));
}

// drawing: như foldPages.
export function listPages(plan, { palette, t, caption, header, options }) {
  const { page, area, size, columnWidth, columnGap, pages } = plan;
  return pages.map((sheet) => {
    const ops = [];
    createPage(ops, page, palette, options.includeBackground !== false);
    if (sheet.number === 1) {
      if (options.includeTitle) drawHeader(ops, caption, { x: page.width / 2, y: area.y, scale: header.scale }, palette);
      if (options.includeFooter) createPen(ops).text(page.width / 2, area.y + plan.titleHeight - size, t("tree.export.compact.listHint"), { size: size * 0.85, fill: palette.muted, anchor: "middle" });
    }
    sheet.columns.forEach((column) => {
      const x = area.x + column.index * (columnWidth + columnGap);
      const pen = createPen(ops, { x, y: area.y });
      if (column.index) pen.lines([[[-columnGap / 2, sheet.number === 1 ? plan.titleHeight : 0], [-columnGap / 2, area.height]]], { stroke: palette.border, line: 0.8 });
      if (column.crumb) pen.text(0, column.rows[0].y - size * 0.75, column.crumb, { size, fill: palette.muted });
      column.rows.forEach((row) => drawRow(pen, row, plan, palette));
    });
    drawFoot(ops, plan, caption.title, t("tree.export.compact.pageOf", { number: sheet.number, total: pages.length }), palette);
    return { page, ops };
  });
}
