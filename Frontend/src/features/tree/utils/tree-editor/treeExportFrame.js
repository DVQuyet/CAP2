// Phần quanh cây trong ảnh xuất: khối tiêu đề trang trọng, chân ảnh có chú thích, khung trang trí.
// Mỗi khối dựng ở cỡ gốc quanh gốc tọa độ riêng rồi đặt vào trang theo planExportPage (model/export/paper.js).
import { scopeNeedsPerson } from "../../model/export/scope.js";
import { vietnamDateTime } from "../../model/export/exportMath.js";
import { num, textEl } from "./treeExportPrimitives.js";
import { BODY_FONT } from "./treeExportTheme.js";

const EYEBROW_SIZE = 13;
const TITLE_SIZE = 34;
const BRANCH_SIZE = 17;
const META_SIZE = 13;
const FOOTER_SIZE = 10.5;
const FOOTER_HEIGHT = 24;
const LEGEND_GAP = 18;
const SWATCH = 22;
const upper = (text) => String(text || "").toLocaleUpperCase("vi-VN");

// Chữ của khối tiêu đề. personName: người gốc của nhánh khi xuất theo nhánh.
export function captionLines({ t, clanName, stats, scope, personName, date = new Date() }) {
  const meta = [
    t("tree.export.caption.generations", { count: stats.generations }),
    t("tree.export.caption.people", { count: stats.people }),
    t("tree.export.caption.date", { date: vietnamDateTime(date).display }),
  ].join("  ·  ");
  return {
    eyebrow: upper(t("tree.export.caption.eyebrow")),
    title: upper(clanName || t("tree.export.caption.fallbackClan")),
    branch: scopeNeedsPerson(scope) && personName ? t(`tree.export.caption.${scope}`, { name: personName }) : "",
    meta,
  };
}

const headerFonts = (palette) => ({
  eyebrow: `700 ${EYEBROW_SIZE}px ${palette.titleFont}`,
  title: `800 ${TITLE_SIZE}px ${palette.titleFont}`,
  branch: `700 ${BRANCH_SIZE}px ${palette.titleFont}`,
  meta: `600 ${META_SIZE}px ${BODY_FONT}`,
});

export function measureHeader(lines, palette, measure) {
  const fonts = headerFonts(palette);
  const widths = Object.keys(fonts).map((key) => (lines[key] ? measure(fonts[key], lines[key]) : 0));
  // eyebrow có giãn chữ nên rộng hơn số đo.
  widths[0] += lines.eyebrow.length * 3;
  return { width: Math.ceil(Math.max(240, ...widths)) + 4, height: lines.branch ? 122 : 94 };
}

// Gốc tọa độ ở giữa mép trên của khối.
export function headerSvg(lines, { x, y, scale }, palette) {
  const line = (dy, content, size, weight, fill, family) => textEl(0, dy, content, { size, weight, fill, anchor: "middle", family, baseline: "alphabetic" });
  const metaY = lines.branch ? 118 : 90;
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(scale * 100) / 100})">`
    + `<g letter-spacing="3">${line(12, lines.eyebrow, EYEBROW_SIZE, 700, palette.muted, palette.titleFont)}</g>`
    + line(52, lines.title, TITLE_SIZE, 800, palette.accent, palette.titleFont)
    + `<path d="M-110 68H-12M12 68H110" stroke="${palette.gold}" stroke-width="1.2" fill="none"/><path d="M0 63L5 68L0 73L-5 68Z" fill="${palette.gold}"/>`
    + (lines.branch ? line(94, lines.branch, BRANCH_SIZE, 700, palette.ink, palette.titleFont) : "")
    + line(metaY, lines.meta, META_SIZE, 600, palette.muted, BODY_FONT)
    + "</g>";
}

// Chú thích chỉ gồm những kiểu có thật trong ảnh.
export function legendItems({ t, lines = [], people = [], palette }) {
  const has = (variant) => lines.some((line) => line?.variant === variant);
  const joined = (pairs) => {
    const label = pairs.filter(([variant]) => has(variant)).map(([, key]) => t(`tree.export.legend.${key}`)).join(", ");
    return label.charAt(0).toLocaleUpperCase("vi-VN") + label.slice(1);
  };
  const dashed = joined([["adoptive", "adoptive"], ["ended", "ended"]]);
  const dotted = joined([["step", "step"], ["concubine", "concubine"]]);
  return [
    people.some((person) => Number(person?.gender) === 1) && { color: palette.male, label: t("tree.export.legend.male") },
    people.some((person) => Number(person?.gender) === 2) && { color: palette.female, label: t("tree.export.legend.female") },
    dashed && { color: palette.lineStrong, dash: "6 4", label: dashed },
    dotted && { color: palette.lineStrong, dash: "1.5 4", label: dotted },
  ].filter(Boolean);
}

export function measureFooter(items, credit, measure) {
  const font = `600 ${FOOTER_SIZE}px ${BODY_FONT}`;
  const sized = items.map((item) => ({ ...item, width: SWATCH + measure(font, item.label) }));
  const legendWidth = sized.reduce((sum, item) => sum + item.width + LEGEND_GAP, 0);
  return { items: sized, credit, width: Math.ceil(legendWidth + measure(font, credit) + LEGEND_GAP), height: FOOTER_HEIGHT };
}

// Gốc tọa độ ở mép trên bên trái; chú thích bên trái, nguồn ảnh bên phải.
export function footerSvg(footer, { x, y, scale, width }, palette) {
  const text = { size: FOOTER_SIZE, weight: 600, fill: palette.muted };
  let cursor = 0;
  let out = `<path d="M0 0H${num(width)}" stroke="${palette.border}" stroke-width="1" fill="none"/>`;
  footer.items.forEach((item) => {
    out += item.dash
      ? `<path d="M${num(cursor)} 15H${num(cursor + 16)}" stroke="${item.color}" stroke-width="1.8" stroke-dasharray="${item.dash}" stroke-linecap="round" fill="none"/>`
      : `<rect x="${num(cursor + 6)}" y="9" width="5" height="12" rx="1.5" fill="${item.color}"/>`;
    out += textEl(cursor + SWATCH, 15, item.label, text);
    cursor += item.width + LEGEND_GAP;
  });
  out += textEl(width, 15, footer.credit, { ...text, anchor: "end" });
  return `<g transform="translate(${num(x)} ${num(y)}) scale(${num(scale * 100) / 100})">${out}</g>`;
}

export function frameSvg({ width, height }, { margin, unit }, palette) {
  const inner = margin + 12 * unit;
  let out = `<rect x="${num(margin)}" y="${num(margin)}" width="${num(width - margin * 2)}" height="${num(height - margin * 2)}" rx="${num(18 * unit)}" fill="none" stroke="${palette.accent}" stroke-width="${num(3 * unit)}"/>`;
  out += `<rect x="${num(inner)}" y="${num(inner)}" width="${num(width - inner * 2)}" height="${num(height - inner * 2)}" rx="${num(12 * unit)}" fill="none" stroke="${palette.gold}" stroke-width="${num(1.2 * unit)}"/>`;
  [[inner, inner, 1, 1], [width - inner, inner, -1, 1], [inner, height - inner, 1, -1], [width - inner, height - inner, -1, -1]].forEach(([cx, cy, dx, dy]) => {
    out += `<g transform="translate(${num(cx)} ${num(cy)}) scale(${num(dx * unit)} ${num(dy * unit)})"><path d="M22 0A22 22 0 0 1 0 22M12 0A12 12 0 0 1 0 12" fill="none" stroke="${palette.gold}" stroke-width="1.6"/><path d="M30 0L36 6L30 12L24 6ZM0 30L6 36L12 30L6 24Z" fill="${palette.accent}"/></g>`;
  });
  return out;
}
