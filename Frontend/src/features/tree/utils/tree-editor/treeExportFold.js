// Vẽ các tờ của bố cục "gập theo nhánh" và tờ mục lục đi kèm (sơ đồ treo, danh sách khối).
import { CARD, CARD_KIND, wrapWords } from "../../model/export/foldCards.js";
import { PANEL } from "../../model/export/foldPlan.js";
import { createPen, mixColor } from "../../model/export/printOps.js";
import { WHITE, createPage, drawFoot, drawHeader, drawLegend, drawParagraph } from "./treeExportPrintParts.js";
import { genderColor } from "./treeExportTheme.js";

const BADGE = 9;
const STRIP = 4;
const DASHES = { adoptive: [7, 5], step: [1.5, 5] };
const INDEX_SIZE = 11.5;
const INDEX_LINE = 18;
const INDEX_COLUMN = 290;

const place = (t, target, single) => t(single ? "tree.export.compact.block" : "tree.export.compact.blockSheet", { number: target.number, sheet: target.sheet });

function drawPointer(pen, x, y, text, palette) {
  pen.lines([[[x, y - 4], [x + 9, y - 4]], [[x + 5.5, y - 7.5], [x + 9, y - 4], [x + 5.5, y - 0.5]]], { stroke: palette.accent, line: 1.4 });
  pen.text(x + 14, y, text, { size: CARD.meta, fill: palette.accent, bold: true });
}

function drawCard(pen, card, { palette, t, single }) {
  const pointer = card.kind !== CARD_KIND.MAIN;
  const fill = pointer ? mixColor(palette.gold, WHITE, 0.14) : WHITE;
  pen.rect({ x: card.x, y: card.y, width: card.width, height: card.height, radius: 5, fill, stroke: card.kind === CARD_KIND.STUB ? palette.accent : palette.line, line: 0.9, dash: card.kind === CARD_KIND.REF ? [5, 4] : undefined });
  let top = card.y + (card.height - card.rows.reduce((sum, row) => sum + row.height, 0)) / 2;
  card.rows.forEach((row, index) => {
    const color = genderColor(row.person, palette);
    pen.rect({ x: card.x + 1.5, y: top + 3, width: STRIP, height: row.height - 6, radius: 2, fill: index ? mixColor(color, WHITE, 0.45) : color });
    if (index) pen.lines([[[card.x + CARD.padX, top], [card.x + card.width - CARD.padX, top]]], { stroke: palette.border, line: 0.8 });
    let y = top + CARD.padY;
    row.names.forEach((name) => {
      pen.text(card.x + CARD.padX + 2, y + CARD.name * 0.93, name, { size: CARD.name, fill: palette.ink, bold: !index });
      y += CARD.nameLine;
    });
    row.metas.forEach((meta) => {
      if (meta.pointer) {
        if (card.target) drawPointer(pen, card.x + CARD.padX + 2, y + CARD.meta * 0.92, place(t, card.target, single), palette);
      } else pen.text(card.x + CARD.padX + 2, y + CARD.meta * 0.92, meta.text, { size: CARD.meta, fill: palette.muted });
      y += CARD.metaLine;
    });
    top += row.height;
  });
}

function drawBlock(ops, block, plan, drawing) {
  const { palette, t, single } = drawing;
  const { area, scale } = plan;
  const pen = createPen(ops, { x: area.x + block.x * scale, y: area.y + block.y * scale, scale });
  const panel = mixColor(palette.surface, WHITE, 0.6);
  pen.rect({ x: 0, y: 0, width: block.width, height: block.height, radius: 8, fill: panel, stroke: palette.border, line: 1 });
  pen.rect({ x: PANEL.pad, y: 8, width: BADGE * 2 + (block.number > 99 ? 8 : 0), height: BADGE * 2, radius: BADGE, fill: palette.accent });
  pen.text(PANEL.pad + BADGE + (block.number > 99 ? 4 : 0), 8 + BADGE + 4.3, block.number, { size: 12, fill: WHITE, bold: true, anchor: "middle" });
  const note = block.loose ? t("tree.export.compact.loose") : block.from ? t("tree.export.compact.from", { place: place(t, block.from, single) }) : t("tree.export.compact.root");
  pen.text(PANEL.pad + BADGE * 2 + (block.number > 99 ? 14 : 7), 8 + BADGE + 4.3, note, { size: CARD.meta, fill: palette.muted });
  const inner = createPen(ops, {
    x: area.x + (block.x + (block.width - block.innerWidth) / 2) * scale, y: area.y + (block.y + block.innerTop) * scale, scale,
  });
  const strong = block.lines.filter((line) => !line.variant);
  if (strong.length) inner.lines(strong.map((line) => line.points), { stroke: palette.lineStrong, line: 1.5 });
  block.lines.filter((line) => line.variant).forEach((line) => inner.lines([line.points], { stroke: palette.lineStrong, line: 1.6, dash: DASHES[line.variant] }));
  block.labels.forEach((label) => {
    inner.rect({ x: label.x, y: label.y - 8, width: label.width, height: 16, fill: panel });
    inner.text(label.x + 4, label.y + 4, label.text, { size: CARD.meta, fill: palette.accent, bold: true });
  });
  block.cards.forEach((card) => drawCard(inner, card, drawing));
}

function drawMap(ops, plan, { x, y, width, height }, palette) {
  const { grid, page, sheets, scale, area } = plan;
  const size = Math.min(width / (grid.columns * page.width), height / (grid.rows * page.height));
  const left = x + (width - grid.columns * page.width * size) / 2;
  sheets.forEach((sheet, index) => {
    const pen = createPen(ops, { x: left + (index % grid.columns) * page.width * size, y: y + Math.floor(index / grid.columns) * page.height * size, scale: size });
    pen.rect({ x: 0, y: 0, width: page.width, height: page.height, stroke: palette.accent, fill: WHITE, line: 1 / size });
    sheet.blocks.forEach((block) => pen.rect({ x: area.x + block.x * scale, y: area.y + block.y * scale, width: block.width * scale, height: block.height * scale, fill: mixColor(palette.gold, WHITE, 0.35), stroke: palette.gold, line: 0.5 / size }));
    pen.text(page.width / 2, page.height * 0.565, sheet.number, { size: page.height * 0.18, fill: palette.accent, bold: true, anchor: "middle" });
  });
  return y + grid.rows * page.height * size;
}

// Mục lục khối: số khối, người đứng đầu, tờ. Nhiều khối quá thì chia cột; vẫn không đủ chỗ thì thu nhỏ chữ.
function drawIndex(ops, blocks, { x, y, width, bottom }, { palette, t, labels, measure }) {
  const fit = [1, 0.85, 0.7, 0.55, 0.42].find((unit) => Math.floor(width / (INDEX_COLUMN * unit)) * Math.floor((bottom - y) / (INDEX_LINE * unit)) >= blocks.length);
  if (!fit) return;
  const rows = Math.max(1, Math.floor((bottom - y) / (INDEX_LINE * fit)));
  const columns = Math.floor(width / (INDEX_COLUMN * fit));
  const perColumn = Math.min(rows, Math.max(Math.ceil(blocks.length / columns), 6));
  blocks.forEach((block, index) => {
    const pen = createPen(ops, { x: x + Math.floor(index / perColumn) * INDEX_COLUMN * fit, y: y + (index % perColumn) * INDEX_LINE * fit, scale: fit });
    const name = block.person ? labels.name(block.person) : t("tree.export.compact.loose");
    const generation = block.person ? ` (${labels.years({ generation: block.person.generation }, true)})` : "";
    const sheet = t("tree.export.compact.sheet", { number: block.page + 1 });
    const room = INDEX_COLUMN - 58 - measure(`${generation}${sheet}`, INDEX_SIZE, false);
    const [shown] = wrapWords(name, room, 1, (value) => measure(value, INDEX_SIZE, false));
    pen.text(18, 0, block.number, { size: INDEX_SIZE, fill: palette.accent, bold: true, anchor: "end" });
    pen.text(26, 0, `${shown}${generation}`, { size: INDEX_SIZE, fill: palette.ink });
    pen.text(INDEX_COLUMN - 24, 0, sheet, { size: INDEX_SIZE, fill: palette.muted, anchor: "end" });
  });
}

function indexSheet(plan, drawing) {
  const { palette, t, caption, measure, header, legend, options } = drawing;
  const { area, page, grid } = plan;
  const ops = [];
  createPage(ops, page, palette, false);
  drawHeader(ops, caption, { x: page.width / 2, y: area.y, scale: header.scale }, palette);
  const unit = Math.min(1.5, page.widthMm / 210);
  let y = drawMap(ops, plan, { x: area.x, y: area.y + header.height, width: area.width, height: area.height * 0.32 }, palette) + 30 * unit;
  const text = { x: area.x, width: area.width, size: 12.5 * unit, fill: palette.ink };
  [t("tree.export.compact.steps.read"), t("tree.export.compact.steps.wall", { ...grid, width: grid.widthCm, height: grid.heightCm })]
    .forEach((step) => { y = drawParagraph(ops, step, { ...text, y }, measure) + 4 * unit; });
  y += 14 * unit;
  y = drawParagraph(ops, t("tree.export.compact.indexTitle"), { ...text, y, bold: true, fill: palette.accent }, measure) + 6 * unit;
  const legendY = area.y + area.height - 4;
  drawIndex(ops, plan.blocks, { x: area.x, y, width: area.width, bottom: legendY - 16 }, drawing);
  if (options.includeFooter) drawLegend(ops, { x: area.x, y: legendY, width: area.width }, legend);
  return { page, ops };
}

// drawing: { palette, t, labels, caption, measure, header: { scale, height } | null, legend, options }.
export function foldPages(plan, drawing) {
  const single = plan.sheets.length === 1;
  const sheets = plan.sheets.map((sheet) => {
    const ops = [];
    createPage(ops, plan.page, drawing.palette, drawing.options.includeBackground !== false);
    if (sheet.number === 1 && drawing.options.includeTitle) drawHeader(ops, drawing.caption, { x: plan.page.width / 2, y: plan.area.y, scale: drawing.header.scale }, drawing.palette);
    sheet.blocks.forEach((block) => drawBlock(ops, block, plan, { ...drawing, single }));
    if (!single) drawFoot(ops, plan, drawing.caption.title, drawing.t("tree.export.compact.sheetOf", { number: sheet.number, total: plan.sheets.length }), drawing.palette);
    else if (drawing.options.includeFooter) drawLegend(ops, { x: plan.foot.x, y: plan.foot.y, width: plan.foot.width }, drawing.legend);
    return { page: plan.page, ops };
  });
  return single ? sheets : [indexSheet(plan, drawing), ...sheets];
}
