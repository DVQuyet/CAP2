// Mảnh SVG nhỏ dùng chung khi dựng ảnh xuất: thoát ký tự XML, làm tròn số, thẻ <text>.
import { BODY_FONT } from "./treeExportTheme.js";

// Ký tự XML không chấp nhận (ký tự điều khiển dán nhầm vào tên…) làm hỏng cả file SVG và không xuất được PNG.
const XML_INVALID = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

export function escapeXml(value) {
  return String(value ?? "")
    .replace(XML_INVALID, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const num = (value) => Math.round(value * 100) / 100;

export function textEl(x, y, content, { size, weight, fill, anchor = "start", family = BODY_FONT, baseline = "central" }) {
  return `<text x="${num(x)}" y="${num(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="${baseline}" font-family="${escapeXml(family)}">${escapeXml(content)}</text>`;
}
