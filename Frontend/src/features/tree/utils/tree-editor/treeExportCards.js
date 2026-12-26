// Vẽ từng thẻ của cây thành chuỗi SVG, giống thẻ trên màn hình.
// `ctx` (createCardContext) giữ bảng màu, cỡ chữ và bộ đo chữ dùng chung cho mọi thẻ của một lần xuất.
import { TREE_CARD_ORIENTATION } from "./treeDisplayConfig.js";
import { avatarSvg } from "./treeExportAvatars.js";
import { escapeXml, num, textEl } from "./treeExportPrimitives.js";
import { BODY_FONT, fitText, genderColor, hexToRgba, initialOf, lifeYears, wrapText } from "./treeExportTheme.js";

const CARD_RADIUS = 12;
const REFERENCE_RADIUS = 14;
const AVATAR_RADIUS = 23;
const PAD_LEFT = 16;

const fullName = (person, fallback) => person?.display_name
  || [person?.surname, person?.middle_name, person?.first_name].filter(Boolean).join(" ").trim()
  || fallback;

export function createCardContext({ palette, nameSize, overview, directIds, avatars, t, measureCtx, softShadow = true }) {
  let uid = 0;
  return {
    palette, nameSize, overview, directIds, avatars, softShadow,
    tr: (key, params, fallback) => (t ? t(key, params) : fallback),
    nextId: (prefix) => `${prefix}${uid++}`,
    width: (font, text) => {
      measureCtx.font = font;
      return measureCtx.measureText(text).width;
    },
    wrap: (font, text, width, maxLines) => {
      measureCtx.font = font;
      return wrapText(measureCtx, text, width, maxLines);
    },
    fit: (font, text, width) => {
      measureCtx.font = font;
      return fitText(measureCtx, text, width);
    },
  };
}

// Nền thẻ và bóng. Bóng phẳng là một hình lệch xuống 3px, thay cho filter khi có quá nhiều thẻ.
function shell({ x, y, width, height }, { palette, softShadow }) {
  const area = `x="${x}" width="${width}" height="${height}" rx="${CARD_RADIUS}"`;
  const flat = softShadow ? "" : `<rect ${area} y="${y + 3}" fill="black" fill-opacity="0.08"/>`;
  return `${flat}<rect ${area} y="${y}" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.2"${softShadow ? ' filter="url(#sh)"' : ""}/>`;
}

// Cắt theo viền của cả thẻ (box.card) nên nửa trong của thẻ vợ chồng không bị bo góc.
function halfBackground(person, box, deceased, color, ctx) {
  const { x, y, width, height, card } = box;
  const clipId = ctx.nextId("c");
  let out = `<clipPath id="${clipId}"><rect x="${card.x}" y="${card.y}" width="${card.width}" height="${card.height}" rx="${CARD_RADIUS}"/></clipPath>`;
  out += `<g clip-path="url(#${clipId})">`;
  if (deceased) out += `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${hexToRgba(ctx.palette.surface2, 0.6)}"/>`;
  return `${out}<rect x="${x}" y="${y}" width="5" height="${height}" fill="${color}" opacity="${ctx.directIds.has(Number(person?.id)) ? 1 : 0.38}"/></g>`;
}

function portrait(person, name, { cx, cy, color, deceased }, ctx) {
  const { palette } = ctx;
  const ring = deceased ? hexToRgba(palette.muted, 0.8) : color;
  const photo = ctx.avatars.get(Number(person?.id));
  if (photo) {
    return avatarSvg({ href: photo, cx, cy, radius: AVATAR_RADIUS, clipId: ctx.nextId("a"), deceased })
      + `<circle cx="${cx}" cy="${cy}" r="${AVATAR_RADIUS}" fill="none" stroke="${ring}" stroke-width="2"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="${AVATAR_RADIUS}" fill="${hexToRgba(color, 0.14)}" stroke="${ring}" stroke-width="2"/>`
    + textEl(cx, cy + 1, initialOf(name), { size: 19, weight: 800, fill: deceased ? palette.muted : color, anchor: "middle", family: palette.titleFont });
}

function deceasedTag({ x, y, width }, ctx) {
  const label = ctx.tr("tree.card.deceased", undefined, "Đã mất");
  const tagWidth = ctx.width(`700 10px ${BODY_FONT}`, label) + 12;
  const tagX = x + width - tagWidth - 8;
  return `<rect x="${num(tagX)}" y="${y + 6}" width="${num(tagWidth)}" height="16" rx="8" fill="${hexToRgba(ctx.palette.ink, 0.09)}"/>`
    + textEl(tagX + tagWidth / 2, y + 14.5, label, { size: 10, weight: 700, fill: ctx.palette.muted, anchor: "middle" });
}

// Một người trong khung box: cả thẻ đơn hoặc nửa thẻ vợ chồng.
function personContent(person, box, ctx) {
  const { x, y, width, height } = box;
  const { palette, nameSize, overview } = ctx;
  const deceased = person?.is_living == null || person.is_living === "" ? Boolean(person?.death_date) : Number(person.is_living) === 0;
  const color = genderColor(person, palette);
  const name = fullName(person, ctx.tr("tree.card.fallbackName", undefined, "Thành viên"));
  const centerY = y + height / 2;
  let out = halfBackground(person, box, deceased, color, ctx);
  let textX = x + PAD_LEFT;
  if (!overview) {
    const cx = x + PAD_LEFT + AVATAR_RADIUS;
    out += portrait(person, name, { cx, cy: centerY, color, deceased }, ctx);
    textX = cx + AVATAR_RADIUS + 10;
  }
  const textWidth = x + width - 12 - textX;
  const generation = person?.generation ? ctx.tr("tree.card.generation", { count: person.generation }, `Đời ${person.generation}`) : "";
  const meta = [lifeYears(person), generation].filter(Boolean).join(" · ");
  const nameLines = ctx.wrap(`800 ${nameSize}px ${BODY_FONT}`, name, textWidth, 2);
  const lineHeight = Math.round(nameSize * 1.2);
  const blockHeight = nameLines.length * lineHeight + (overview || !meta ? 0 : 16);
  const firstY = centerY - blockHeight / 2 + lineHeight / 2;
  const anchorX = overview ? x + width / 2 : textX;
  nameLines.forEach((line, index) => {
    out += textEl(anchorX, firstY + index * lineHeight, line, { size: nameSize, weight: 800, fill: palette.ink, anchor: overview ? "middle" : "start" });
  });
  if (!overview && meta) {
    out += textEl(anchorX, firstY + nameLines.length * lineHeight - lineHeight / 2 + 10, ctx.fit(`600 12px ${BODY_FONT}`, meta, textWidth), { size: 12, weight: 600, fill: palette.muted });
  }
  return !overview && deceased ? out + deceasedTag(box, ctx) : out;
}

function referenceCard(node, ctx) {
  const { x, y, width, height, person } = node;
  const { palette, nameSize } = ctx;
  const name = fullName(person, ctx.tr("tree.card.fallbackName", undefined, "Thành viên"));
  const typeKey = ["adopted", "heir", "step", "foster"].includes(node.childType) ? node.childType : "elsewhere";
  const sub = ctx.tr(`tree.reference.types.${typeKey}`, undefined, "");
  const textX = x + 14 + 18 + 10;
  const textWidth = x + width - 14 - textX;
  const cy = y + height / 2;
  let out = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${REFERENCE_RADIUS}" fill="${hexToRgba(palette.surface, 0.82)}" stroke="${palette.border}" stroke-width="1.5" stroke-dasharray="6 4"/>`;
  // Mũi tên chỉ xuống thay cho biểu tượng "move_down" trên màn hình.
  const ax = x + 14 + 9;
  out += `<path d="M${ax} ${cy - 7}V${cy + 6}M${ax - 5} ${cy + 1}L${ax} ${cy + 7}L${ax + 5} ${cy + 1}" fill="none" stroke="${palette.muted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  out += textEl(textX, cy - (sub ? 9 : 0), ctx.fit(`700 ${nameSize}px ${BODY_FONT}`, name, textWidth), { size: nameSize, weight: 700, fill: palette.ink });
  if (sub) out += textEl(textX, cy + 11, ctx.fit(`500 12px ${BODY_FONT}`, sub, textWidth), { size: 12, weight: 500, fill: palette.muted });
  return out;
}

function coupleCard(node, ctx) {
  const { palette } = ctx;
  const vertical = node.cardOrientation === TREE_CARD_ORIENTATION.VERTICAL;
  const halfW = vertical ? node.width : node.width / 2;
  const halfH = vertical ? node.height / 2 : node.height;
  let out = shell(node, ctx);
  [node.husband, node.wife].forEach((person, index) => {
    const x = vertical ? node.x : node.x + index * halfW;
    const y = vertical ? node.y + index * halfH : node.y;
    out += personContent(person, { x, y, width: halfW, height: halfH, card: node }, ctx);
  });
  const knotX = vertical ? node.x + node.width / 2 : node.x + halfW;
  const knotY = vertical ? node.y + halfH : node.y + node.height / 2;
  const divider = vertical
    ? `M${node.x + 14} ${knotY}H${node.x + node.width - 14}`
    : `M${knotX} ${node.y + 12}V${node.y + node.height - 12}`;
  out += `<path d="${divider}" stroke="${palette.border}" stroke-width="1" fill="none"/>`;
  if (ctx.overview) return out;
  return out + `<circle cx="${knotX}" cy="${knotY}" r="9" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1"/>`
    + textEl(knotX, knotY + 0.5, "♥", { size: 9, weight: 700, fill: palette.accent, anchor: "middle" });
}

export function nodeSvg(node, ctx) {
  if (node.type === "couple") return coupleCard(node, ctx);
  if (node.type === "reference") return referenceCard(node, ctx);
  return node.person ? shell(node, ctx) + personContent(node.person, { x: node.x, y: node.y, width: node.width, height: node.height, card: node }, ctx) : "";
}

function lineDash(line) {
  if (line.variant === "ended" || line.variant === "adoptive") return "8 6";
  return line.variant ? "2 6" : "";
}

export function lineSvg(line, palette, lineWidth) {
  if (!line?.d || line.type === "route-control") return "";
  const stroke = line.type === "spouse" || line.branchLevel === 0 ? palette.lineStrong : palette.line;
  const dash = lineDash(line);
  return `<path d="${escapeXml(line.d)}" fill="none" stroke="${stroke}" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
}
