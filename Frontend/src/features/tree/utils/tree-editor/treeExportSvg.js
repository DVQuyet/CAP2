// Dựng SVG (vector) cho cả trang ảnh xuất: nền, khung, tiêu đề, cây, chân ảnh.
// PNG cũng được rasterize từ chính SVG này nên nét như nhau ở mọi tỉ lệ.
import { computeContentBounds } from "../../model/export/exportMath.js";
import { stretchRows } from "../../model/export/fillPage.js";
import { exportNameSize, isPaper, planExportPage } from "../../model/export/paper.js";
import { planPoster } from "../../model/export/posterPlan.js";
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

const BOUNDS_PAD = 4;

// Phần chung của mọi kiểu trang: thẻ, đường nối, khung bao, khối chữ tiêu đề và chân ảnh.
function composeTree({ scene, options, treeStyle = {}, clanName, personName, t, date, measure }) {
  const palette = paletteFor(treeStyle.theme);
  const nodes = scene.nodes.filter((node) => node?.type);
  // box: khung bao của từng đường, để bản in ghép biết đường nào đi qua tờ nào.
  const lines = scene.lines.filter((line) => line?.d && line.type !== "route-control").map((line) => ({ ...line, box: computeContentBounds([], [line.d], 1) }));
  const caption = captionLines({ t, clanName, personName, stats: exportStats(scene.people), scope: options.scope, date });
  return {
    palette, nodes, lines, caption,
    bounds: computeContentBounds(nodes, lines.map((line) => line.d), BOUNDS_PAD),
    header: measureHeader(caption, palette, measure),
    footer: measureFooter(legendItems({ t, lines, people: scene.people, palette }), t("tree.export.caption.credit"), measure),
    nameSize: exportNameSize(treeStyle.fontSize),
    background: treeStyle.backgroundColor || palette.canvas,
  };
}

// Bố cục của ảnh một trang, dùng chung cho xem trước và cho ảnh thật.
// scene: { people, nodes, lines }; measure(font, text) -> px.
export function composeExportPage(input) {
  const { options } = input;
  const tree = composeTree(input);
  const footer = options.includeFooter ? tree.footer : null;
  const request = {
    content: tree.bounds, paper: options.paper, orientation: options.orientation,
    header: options.includeTitle ? tree.header : null, footer, frame: Boolean(options.includeFrame), fill: options.fillPage !== false,
  };
  const plan = planExportPage(request);
  if (!isPaper(options.paper) || !request.fill || plan.slack <= 0) return { ...tree, footer, request, plan };
  // Trang cao hơn cây: giãn các đời ra cho đầy trang rồi tính lại vị trí, giữ nguyên chiều giấy đã chọn.
  const { nodes, lines, added } = stretchRows({ ...tree, extra: plan.slack });
  const bounds = { ...tree.bounds, height: tree.bounds.height + added };
  return { ...tree, footer, request, nodes, lines, bounds, plan: planExportPage({ ...request, content: bounds, orientation: plan.orientation }) };
}

// Bố cục khi chia cây ra nhiều tờ để ghép.
export function composePoster(input) {
  const { options } = input;
  const tree = composeTree(input);
  const { nodes, lines, bounds, nameSize } = tree;
  const poster = planPoster({
    nodes, lines, bounds, nameSize, header: options.includeTitle ? tree.header : null,
    paper: options.paper, orientation: options.orientation, namePt: options.namePt,
  });
  return { ...tree, poster };
}

// Lớp cây (đường nối rồi tới thẻ) đặt vào trang: điểm (origin) của cây nằm ở (x, y) trên trang.
export async function treeLayerSvg({ nodes, lines, palette }, { x, y, scale, origin }, { ctx, overview, pause }) {
  const parts = [`<g transform="translate(${num(x)} ${num(y)}) scale(${scale}) translate(${num(-origin.x)} ${num(-origin.y)})">`];
  const lineWidth = overview ? 2 : 2.4;
  lines.forEach((line) => parts.push(lineSvg(line, palette, lineWidth)));
  for (let index = 0; index < nodes.length; index += 1) {
    if (index && index % NODES_PER_SLICE === 0) await pause();
    parts.push(nodeSvg(nodes[index], ctx));
  }
  parts.push("</g>");
  return parts.join("");
}

// Phần ruột SVG của trang. pause() được gọi giữa các đợt thẻ để giao diện không đứng với cây lớn.
export async function buildPageSvg(layout, { options, overview = false, directIds = new Set(), avatars = new Map(), t, measureCtx, pause = async () => {} }) {
  const { palette, nodes, bounds, plan, caption, footer, nameSize, background } = layout;
  const ctx = createCardContext({ palette, nameSize, overview, directIds, avatars, t, measureCtx, softShadow: nodes.length <= MAX_SOFT_SHADOWS });
  const { width, height } = plan.page;
  const parts = [];
  if (options.includeBackground !== false) parts.push(`<rect width="${width}" height="${height}" fill="${escapeXml(background)}"/>`);
  if (options.includeFrame) parts.push(frameSvg(plan.page, plan, palette));
  if (plan.header) parts.push(headerSvg(caption, plan.header, palette));
  parts.push(await treeLayerSvg(layout, { ...plan.tree, origin: bounds }, { ctx, overview, pause }));
  if (plan.footer) parts.push(footerSvg(footer, plan.footer, palette));
  return parts.join("");
}

// Bọc phần ruột thành file SVG. size: cỡ hiển thị (điểm ảnh khi rasterize, mm khi in), page: hệ tọa độ của trang.
export function svgDocument(body, { page, size, fontCss = "" }) {
  const style = fontCss ? `<style><![CDATA[${fontCss}]]></style>` : "";
  const defs = `<defs>${style}${AVATAR_GRAY_FILTER}<filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="black" flood-opacity="0.12"/></filter></defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.width}" height="${size.height}" viewBox="0 0 ${page.width} ${page.height}" preserveAspectRatio="none" text-rendering="geometricPrecision" shape-rendering="geometricPrecision">${defs}${body}</svg>`;
}
