// Dựng SVG (vector) cho cây gia phả từ dữ liệu bố cục, giống thẻ và đường nối trên màn hình.
// PNG cũng được rasterize từ chính SVG này nên nét như nhau ở mọi tỉ lệ.
import { widenBoundsToFit } from "../../model/export/exportMath.js";
import { AVATAR_GRAY_FILTER } from "./treeExportAvatars.js";
import { createCardContext, lineSvg, nodeSvg } from "./treeExportCards.js";
import { escapeXml, textEl } from "./treeExportPrimitives.js";
import { paletteFor } from "./treeExportTheme.js";

function frameSvg(bounds, palette) {
  const { x, y, width, height } = bounds;
  const outer = 18;
  const inner = 30;
  let out = `<rect x="${x + outer}" y="${y + outer}" width="${width - outer * 2}" height="${height - outer * 2}" rx="18" fill="none" stroke="${palette.accent}" stroke-width="3"/>`;
  out += `<rect x="${x + inner}" y="${y + inner}" width="${width - inner * 2}" height="${height - inner * 2}" rx="12" fill="none" stroke="${palette.gold}" stroke-width="1.2"/>`;
  [[x + inner, y + inner, 1, 1], [x + width - inner, y + inner, -1, 1], [x + inner, y + height - inner, 1, -1], [x + width - inner, y + height - inner, -1, -1]].forEach(([cx, cy, dx, dy]) => {
    out += `<g transform="translate(${cx} ${cy}) scale(${dx} ${dy})"><path d="M22 0A22 22 0 0 1 0 22M12 0A12 12 0 0 1 0 12" fill="none" stroke="${palette.gold}" stroke-width="1.6"/><path d="M30 0L36 6L30 12L24 6ZM0 30L6 36L12 30L6 24Z" fill="${palette.accent}"/></g>`;
  });
  return out;
}

export function buildTreeSvg({ nodes = [], lines = [], bounds, treeStyle = {}, options = {}, clan, overview = false, directIds = new Set(), t, fontCss = "", measureCtx, avatars = new Map() }) {
  const palette = paletteFor(treeStyle.theme);
  const background = treeStyle.backgroundColor || palette.canvas;
  const nameSize = Math.round((Number(treeStyle.fontSize) || 17) * 0.88);
  const ctx = createCardContext({ palette, nameSize, overview, directIds, avatars, t, measureCtx });
  const lineWidth = overview ? 2 : 2.4;
  const body = lines.map((line) => lineSvg(line, palette, lineWidth)).join("") + nodes.map((node) => nodeSvg(node, ctx)).join("");

  const inset = options.includeFrame ? 30 : 0;
  const clanTitle = String(clan?.clan_name || "Dòng họ").toLocaleUpperCase("vi-VN");
  const frame = options.includeTitle ? widenBoundsToFit(bounds, ctx.width(`800 36px ${palette.titleFont}`, clanTitle), inset + 42) : bounds;
  const { x, y, width, height } = frame;
  const titleX = options.includeFrame ? x + width / 2 : x + inset + 42;
  const titleAnchor = options.includeFrame ? "middle" : "start";
  const title = options.includeTitle
    ? textEl(titleX, y + inset + 54, ctx.tr("tree.title", undefined, "Gia phả").toLocaleUpperCase("vi-VN"), { size: 15, weight: 700, fill: palette.muted, anchor: titleAnchor, family: palette.titleFont, baseline: "alphabetic" })
      + textEl(titleX, y + inset + 96, clanTitle, { size: 36, weight: 800, fill: palette.accent, anchor: titleAnchor, family: palette.titleFont, baseline: "alphabetic" })
    : "";
  const backgroundRect = options.includeBackground === false ? "" : `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${escapeXml(background)}"/>`;
  const style = fontCss ? `<style><![CDATA[${fontCss}]]></style>` : "";
  const defs = `<defs>${style}${avatars.size ? AVATAR_GRAY_FILTER : ""}<filter id="sh" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#000" flood-opacity="0.12"/></filter></defs>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}" text-rendering="geometricPrecision" shape-rendering="geometricPrecision">${defs}${backgroundRect}${options.includeFrame ? frameSvg(frame, palette) : ""}${title}${body}</svg>`;
  return { svg, width, height };
}
