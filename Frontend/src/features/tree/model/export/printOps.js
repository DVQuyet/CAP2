// Trang in dạng danh sách nét vẽ (chữ nhật, đường, chữ), dựng được cả SVG lẫn PDF từ cùng một dữ liệu. Hàm thuần.
// Tọa độ là px ở 96 dpi, gốc ở góc trên trái như paper.js; màu dạng #rrggbb, không dùng độ trong suốt.
import { PT_PER_PX } from "./paper.js";
import { printableText } from "./ttfFont.js";

const round = (value) => Math.round(value * 100) / 100;
const CURVE = 0.5523; // cung tròn xấp xỉ bằng đường cong bậc ba

// Pha hai màu, ratio là phần của màu đầu. Dùng thay độ trong suốt để PDF đơn giản.
export function mixColor(front, back, ratio) {
  const part = (hex, index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return `#${[0, 1, 2].map((index) => Math.round(part(front, index) * ratio + part(back, index) * (1 - ratio)).toString(16).padStart(2, "0")).join("")}`;
}

// Bút vẽ: nhận tọa độ của hình, ghi ra tọa độ của trang (nhân scale rồi dời tới x, y).
export function createPen(ops, { x = 0, y = 0, scale = 1 } = {}) {
  const px = (value) => round(x + value * scale);
  const py = (value) => round(y + value * scale);
  const size = (value) => round(value * scale);
  return {
    rect: ({ x: left, y: top, width, height, radius = 0, line = 1, dash, ...style }) => ops.push({
      type: "rect", ...style, x: px(left), y: py(top), width: size(width), height: size(height), radius: size(radius), line: size(line), dash: dash?.map(size),
    }),
    // points: các đoạn [[x, y], …], mỗi đoạn là một đường gấp khúc.
    lines: (points, { line = 1, dash, ...style }) => ops.push({ type: "lines", ...style, points: points.map((part) => part.map(([left, top]) => [px(left), py(top)])), line: size(line), dash: dash?.map(size) }),
    text: (left, top, text, { size: fontSize, ...style }) => ops.push({ type: "text", ...style, x: px(left), y: py(top), text: printableText(text), size: size(fontSize) }),
  };
}

const xml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paint = ({ fill, stroke, line, dash }) => `fill="${fill || "none"}"${stroke ? ` stroke="${stroke}" stroke-width="${line}"${dash ? ` stroke-dasharray="${dash.join(" ")}"` : ""}` : ""}`;

const SVG = {
  rect: (op) => `<rect x="${op.x}" y="${op.y}" width="${op.width}" height="${op.height}"${op.radius ? ` rx="${op.radius}"` : ""} ${paint(op)}/>`,
  lines: (op) => `<path d="${op.points.map((part) => `M${part.map((point) => point.join(" ")).join("L")}`).join("")}" ${paint(op)} stroke-linecap="round" stroke-linejoin="round"/>`,
  text: (op) => `<text x="${op.x}" y="${op.y}" font-size="${op.size}" font-weight="${op.bold ? 700 : 400}" fill="${op.fill}" text-anchor="${op.anchor || "start"}">${xml(op.text)}</text>`,
};

export function opsToSvg(ops, family) {
  return `<g font-family="${xml(family)}">${ops.map((op) => SVG[op.type](op)).join("")}</g>`;
}

const rgb = (hex) => [1, 3, 5].map((at) => round(parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");

function rectPath({ x, y, width, height, radius }) {
  if (!radius) return `${x} ${y} ${width} ${height} re`;
  const r = Math.min(radius, width / 2, height / 2);
  const k = r * (1 - CURVE);
  const [right, bottom] = [x + width, y + height];
  const point = (...values) => values.map(round).join(" ");
  return [
    `${point(x + r, y)} m`, `${point(right - r, y)} l`, `${point(right - k, y, right, y + k, right, y + r)} c`,
    `${point(right, bottom - r)} l`, `${point(right, bottom - k, right - k, bottom, right - r, bottom)} c`,
    `${point(x + r, bottom)} l`, `${point(x + k, bottom, x, bottom - k, x, bottom - r)} c`,
    `${point(x, y + r)} l`, `${point(x, y + k, x + k, y, x + r, y)} c h`,
  ].join("\n");
}

const pdfPaint = ({ fill, stroke, line, dash }, shape) => [
  fill ? `${rgb(fill)} rg` : "",
  stroke ? `${rgb(stroke)} RG ${line} w [${dash ? dash.join(" ") : ""}] 0 d` : "",
  shape,
  fill && stroke ? "B" : fill ? "f" : "S",
].filter(Boolean).join("\n");

const hexGlyphs = (text, font) => [...text].map((char) => (font.glyphs.get(char.codePointAt(0)) || 0).toString(16).padStart(4, "0")).join("");

const PDF = {
  rect: (op) => pdfPaint(op, rectPath(op)),
  lines: (op) => pdfPaint(op, op.points.map((part) => part.map((point, index) => `${point.join(" ")} ${index ? "l" : "m"}`).join("\n")).join("\n")),
  text: (op, fonts) => {
    const font = op.bold ? fonts.bold : fonts.regular;
    const width = op.anchor ? font.width(op.text, op.size) : 0;
    const x = op.anchor === "end" ? op.x - width : op.anchor === "middle" ? op.x - width / 2 : op.x;
    return `BT /${op.bold ? "F2" : "F1"} ${op.size} Tf ${rgb(op.fill)} rg 1 0 0 -1 ${round(x)} ${op.y} Tm <${hexGlyphs(op.text, font)}> Tj ET`;
  },
};

// Lệnh vẽ của một trang PDF: đổi hệ tọa độ sang px, gốc trên trái. Chữ lật lại theo ma trận của từng dòng.
export function opsToPdf(ops, fonts, heightPt) {
  return `${PT_PER_PX} 0 0 ${-PT_PER_PX} 0 ${round(heightPt)} cm 1 J 1 j\n${ops.map((op) => PDF[op.type](op, fonts)).join("\n")}\n`;
}
