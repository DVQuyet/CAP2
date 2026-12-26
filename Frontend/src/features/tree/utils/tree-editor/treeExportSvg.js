// Dựng SVG (vector) cho cả trang ảnh xuất: nền, khung, tiêu đề, cây, chân ảnh.
// PNG cũng được rasterize từ chính SVG này nên nét như nhau ở mọi tỉ lệ.
import { computeContentBounds } from "../../model/export/exportMath.js";
import { exportNameSize, planExportPage } from "../../model/export/paper.js";
import { exportStats } from "../../model/export/scope.js";
import { AVATAR_GRAY_FILTER } from "./treeExportAvatars.js";
import { createCardContext, lineSvg, nodeSvg } from "./treeExportCards.js";
import { captionLines, footerSvg, frameSvg, headerSvg, legendItems, measureFooter, measureHeader } from "./treeExportFrame.js";
import { escapeXml, num } from "./treeExportPrimitives.js";
import { paletteFor } from "./treeExportTheme.js";

// Bóng mờ (filter) của từng thẻ rất chậm khi có hàng trăm thẻ; từ ngưỡng này dùng bóng phẳng.
const MAX_SOFT_SHADOWS = 150;
// Số thẻ vẽ liền một mạch trước khi nhường cho giao diện.
const NODES_PER_SLICE = 120;

// Bố cục trang của một lần xuất, dùng chung cho xem trước và cho ảnh thật.
// scene: { people, nodes, lines }; measure(font, text) -> px.
export function composeExportPage({ scene, options, treeStyle = {}, clanName, personName, t, date, measure }) {
  const palette = paletteFor(treeStyle.theme);
  const nodes = scene.nodes.filter((node) => node?.type);
  const lines = scene.lines.filter((line) => line?.d && line.type !== "route-control");
  const bounds = computeContentBounds(nodes, lines.map((line) => line.d), 4);
  const caption = captionLines({ t, clanName, personName, stats: exportStats(scene.people), scope: options.scope, date });
  const header = options.includeTitle ? measureHeader(caption, palette, measure) : null;
  const footer = options.includeFooter
    ? measureFooter(legendItems({ t, lines, people: scene.people, palette }), t("tree.export.caption.credit"), measure)
    : null;
  const request = { content: bounds, paper: options.paper, orientation: options.orientation, header, footer, frame: Boolean(options.includeFrame) };
  return {
    palette, nodes, lines, bounds, caption, footer, request,
    plan: planExportPage(request),
    nameSize: exportNameSize(treeStyle.fontSize),
    background: treeStyle.backgroundColor || palette.canvas,
  };
}

// Phần ruột SVG của trang. pause() được gọi giữa các đợt thẻ để giao diện không đứng với cây lớn.
export async function buildPageSvg(layout, { options, overview = false, directIds = new Set(), avatars = new Map(), t, measureCtx, pause = async () => {} }) {
  const { palette, nodes, lines, bounds, plan, caption, footer, nameSize, background } = layout;
  const ctx = createCardContext({ palette, nameSize, overview, directIds, avatars, t, measureCtx, softShadow: nodes.length <= MAX_SOFT_SHADOWS });
  const { width, height } = plan.page;
  const parts = [];
  if (options.includeBackground !== false) parts.push(`<rect width="${width}" height="${height}" fill="${escapeXml(background)}"/>`);
  if (options.includeFrame) parts.push(frameSvg(plan.page, plan, palette));
  if (plan.header) parts.push(headerSvg(caption, plan.header, palette));
  const { x, y, scale } = plan.tree;
  parts.push(`<g transform="translate(${num(x)} ${num(y)}) scale(${scale}) translate(${-bounds.x} ${-bounds.y})">`);
  const lineWidth = overview ? 2 : 2.4;
  lines.forEach((line) => parts.push(lineSvg(line, palette, lineWidth)));
  for (let index = 0; index < nodes.length; index += 1) {
    if (index && index % NODES_PER_SLICE === 0) await pause();
    parts.push(nodeSvg(nodes[index], ctx));
  }
  parts.push("</g>");
  if (plan.footer) parts.push(footerSvg(footer, plan.footer, palette));
  return parts.join("");
}

// Bọc phần ruột thành file SVG. size: cỡ hiển thị (điểm ảnh khi rasterize, mm khi in), page: hệ tọa độ của trang.
export function svgDocument(body, { page, size, fontCss = "" }) {
  const style = fontCss ? `<style><![CDATA[${fontCss}]]></style>` : "";
  const defs = `<defs>${style}${AVATAR_GRAY_FILTER}<filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="black" flood-opacity="0.12"/></filter></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.width}" height="${size.height}" viewBox="0 0 ${page.width} ${page.height}" preserveAspectRatio="none" text-rendering="geometricPrecision" shape-rendering="geometricPrecision">${defs}${body}</svg>`;
}
