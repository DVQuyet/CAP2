// Vẽ các tờ của bản in ghép: từng tờ có mép dán, vạch cắt, số tờ; và tờ hướng dẫn có sơ đồ ghép.
import { posterMap } from "../../model/export/posterMap.js";
import { posterSizeCm, sheetNeighbours } from "../../model/export/posterPlan.js";
import { createCardContext } from "./treeExportCards.js";
import { footerSvg, headerSvg } from "./treeExportFrame.js";
import { escapeXml, num, textEl } from "./treeExportPrimitives.js";
import { treeLayerSvg } from "./treeExportSvg.js";
import { BODY_FONT, wrapText } from "./treeExportTheme.js";

const TICK = 14;
const LABEL_SIZE = 11;
const FLAP_TEXT_SIZE = 10;
const STEP_SIZE = 14;
const STEP_LINE = 21;
const MAP_SHARE = 0.5;
const SHADOW_PAD = 12; // bóng thẻ lem ra ngoài khung thẻ

const path = (d, stroke, extra = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1"${extra}/>`;
const DASHED = ' stroke-dasharray="6 4"';

const inside = ({ x, y, width = 0, height = 0 }, view) => x < view.x1 && x + width > view.x0 && y < view.y1 && y + height > view.y0;

// Vùng vẽ của một tờ trên giấy: phần của tờ (cell) cộng mép dán ở cạnh có tờ kế tiếp.
function sheetView(poster, sheet) {
  const near = sheetNeighbours(sheet, poster.sheets);
  const { area, overlap, scale } = poster;
  const width = (sheet.x1 - sheet.x0) * scale;
  const height = (sheet.y1 - sheet.y0) * scale;
  // Tờ đứng riêng theo một chiều thì đặt giữa giấy; tờ có ghép thì sát mép trái, trên để cắt thẳng một đường.
  const x = near.left || near.right ? area.x : area.x + Math.max(0, (area.width - width) / 2);
  const y = poster.rows.length > 2 ? area.y : area.y + Math.max(0, (area.height - height) / 2);
  return { near, x, y, width, height, flapX: near.right ? overlap : 0, flapY: near.bottom ? overlap : 0 };
}

function cutMarks(view, palette, t) {
  const { near, x, y, width, height, flapX, flapY } = view;
  const right = x + width;
  const bottom = y + height;
  const farX = right + flapX;
  const farY = bottom + flapY;
  const wash = (d) => `<path d="${d}" fill="${palette.surface}" fill-opacity="0.6"/>`;
  const label = (cx, cy, text, turn = "") => `<g transform="translate(${num(cx)} ${num(cy)})${turn}">${textEl(0, 0, text, { size: FLAP_TEXT_SIZE, weight: 700, fill: palette.accent, anchor: "middle" })}</g>`;
  let out = "";
  if (near.right) {
    out += wash(`M${num(right)} ${num(y)}H${num(farX)}V${num(farY)}H${num(right)}Z`)
      + path(`M${num(right)} ${num(y - TICK)}V${num(farY + TICK)}`, palette.accent, DASHED)
      + label(right + flapX / 2, y + height / 2, t("tree.export.poster.glueSheet", { number: near.right.number }), " rotate(-90)");
  }
  if (near.bottom) {
    out += wash(`M${num(x)} ${num(bottom)}H${num(right)}V${num(farY)}H${num(x)}Z`)
      + path(`M${num(x - TICK)} ${num(bottom)}H${num(farX + TICK)}`, palette.accent, DASHED)
      + label(x + width / 2, bottom + flapY / 2, t("tree.export.poster.glueRow", { row: view.row + 2 }));
  }
  // Cạnh trái và trên: cắt bỏ lề theo vạch này rồi đặt lên mép dán của tờ trước.
  if (near.left) out += path(`M${num(x)} ${num(y - TICK)}V${num(farY + TICK)}`, palette.muted, DASHED);
  if (near.top) out += path(`M${num(x - TICK)} ${num(y)}H${num(farX + TICK)}`, palette.muted, DASHED);
  return out;
}

function sheetLabel({ label }, sheet, total, caption, palette, t) {
  const y = label.y + label.height / 2;
  const style = { size: LABEL_SIZE, weight: 700, fill: palette.muted };
  return textEl(label.x, y, `${caption.title} · ${t("tree.export.poster.position", { row: sheet.row + 1, column: sheet.column + 1 })}`, style)
    + textEl(label.x + label.width, y, t("tree.export.poster.sheetOf", { number: sheet.number, total }), { ...style, anchor: "end" });
}

// Sơ đồ ghép dạng chuỗi SVG; hộp thoại vẽ cùng số liệu này bằng React.
function mapSvg(map, { x, y }, palette) {
  const cells = map.cells.map((cell) => (
    `<rect x="${cell.x}" y="${cell.y}" width="${cell.width}" height="${cell.height}" fill="none" stroke="${palette.accent}" stroke-width="1"/>`
    + textEl(cell.x + cell.width / 2, cell.y + cell.height / 2, cell.number, { size: cell.fontSize, weight: 800, fill: palette.accent, anchor: "middle" })
  )).join("");
  return `<g transform="translate(${num(x)} ${num(y)})"><path d="${map.cards}" fill="${palette.gold}" fill-opacity="0.55"/>${cells}</g>`;
}

function guideSteps({ poster }, t) {
  const size = posterSizeCm(poster);
  const paper = `${t(`tree.export.papers.${poster.paper}`)} ${t(`tree.export.orientations.${poster.orientation}`).toLocaleLowerCase()}`;
  const joined = poster.sheets.length > 1;
  return [
    t("tree.export.poster.steps.print", { paper }),
    joined && t("tree.export.poster.steps.trim"),
    joined && t("tree.export.poster.steps.glue"),
    poster.rows.length > 2 && t("tree.export.poster.steps.rows"),
    t("tree.export.poster.steps.result", { count: poster.sheets.length, ...size }),
  ].filter(Boolean);
}

// Tờ đầu tiên của bản in: tiêu đề, sơ đồ ghép, cách làm, chú thích.
export function guideSheetSvg(layout, { t, measureCtx }) {
  const { poster, palette, caption, header, footer } = layout;
  const { page, area } = poster;
  const unit = Math.min(1.6, page.widthMm / 210, area.width / header.width);
  const top = area.y + 8 + header.height * unit + 26;
  const map = posterMap({ poster, nodes: layout.nodes, width: area.width, height: area.height * MAP_SHARE });
  let y = top + map.height + 40;
  let out = `<rect width="${page.width}" height="${page.height}" fill="${palette.surface}"/>`
    + headerSvg(caption, { x: page.width / 2, y: area.y + 8, scale: unit }, palette)
    + mapSvg(map, { x: area.x, y: top }, palette)
    + textEl(area.x, y, t("tree.export.poster.guideTitle"), { size: STEP_SIZE + 3, weight: 800, fill: palette.accent });
  y += STEP_LINE * 1.4;
  measureCtx.font = `600 ${STEP_SIZE}px ${BODY_FONT}`;
  guideSteps(layout, t).forEach((step, index) => {
    wrapText(measureCtx, `${index + 1}. ${step}`, area.width, 4).forEach((line) => {
      out += textEl(area.x, y, line, { size: STEP_SIZE, weight: 600, fill: palette.ink });
      y += STEP_LINE;
    });
  });
  const footerScale = Math.min(1.3, area.width / footer.width);
  return out + footerSvg(footer, { x: area.x, y: area.y + area.height - footer.height * footerScale, scale: footerScale, width: area.width / footerScale }, palette);
}

// Một tờ của tấm ghép. Chỉ dựng thẻ và đường nối chạm vào tờ này nên mỗi tờ là một SVG nhỏ.
export async function posterSheetSvg(layout, sheet, { options, overview, directIds, avatars, t, measureCtx, pause }) {
  const { poster, palette, caption, nameSize, background, nodes, lines } = layout;
  const view = { ...sheetView(poster, sheet), row: sheet.row };
  const { scale, page, title } = poster;
  const seen = { x0: sheet.x0, y0: sheet.y0, x1: sheet.x1 + view.flapX / scale, y1: sheet.y1 + view.flapY / scale };
  const padded = { x0: seen.x0 - SHADOW_PAD, y0: seen.y0 - SHADOW_PAD, x1: seen.x1 + SHADOW_PAD, y1: seen.y1 + SHADOW_PAD };
  const part = {
    palette,
    nodes: nodes.filter((node) => inside(node, padded)),
    lines: lines.filter((line) => line.box && inside(line.box, padded)),
  };
  const ctx = createCardContext({ palette, nameSize, overview, directIds, avatars, t, measureCtx });
  const area = `x="${num(view.x)}" y="${num(view.y)}" width="${num(view.width + view.flapX)}" height="${num(view.height + view.flapY)}"`;
  let out = `<clipPath id="sheet"><rect ${area}/></clipPath><g clip-path="url(#sheet)">`;
  if (options.includeBackground !== false) out += `<rect ${area} fill="${escapeXml(background)}"/>`;
  out += await treeLayerSvg(part, { x: view.x, y: view.y, scale, origin: { x: sheet.x0, y: sheet.y0 } }, { ctx, overview, pause });
  if (title) {
    out += headerSvg(caption, { x: view.x + (title.x - sheet.x0) * scale, y: view.y + (title.y - sheet.y0) * scale, scale: title.scale * scale }, palette);
  }
  out += `</g>${cutMarks(view, palette, t)}${sheetLabel(poster, sheet, poster.sheets.length, caption, palette, t)}`;
  return { page, body: out };
}
