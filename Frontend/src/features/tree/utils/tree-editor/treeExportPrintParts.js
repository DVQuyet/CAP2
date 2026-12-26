// Phần dùng chung của hai bố cục in gọn: chữ, màu, khối tiêu đề, chú thích, chân tờ. Vẽ bằng bút của model/export/printOps.js.
import { isKnownDeceased } from "../../model/livingStatus.js";
import { wrapWords } from "../../model/export/foldCards.js";
import { createPen } from "../../model/export/printOps.js";
import { TREE_THEME } from "./treeDisplayConfig.js";
import { legendItems } from "./treeExportFrame.js";
import { lifeYears, paletteFor } from "./treeExportTheme.js";

const HEADER = { eyebrow: 13, title: 32, branch: 17, meta: 13, height: 94, branchHeight: 122, gap: 16 };
const FOOT_SIZE = 10.5;
const LEGEND_SIZE = 11;
const PAPER_UNIT = { a4: 1, a3: 1.3, a2: 1.7 };

// Nền tối tốn mực và khó đọc trên giấy: in bằng bảng màu sáng hiện đại.
export const printPalette = (theme) => paletteFor(theme === TREE_THEME.DARK ? TREE_THEME.MODERN : theme);
export const WHITE = paletteFor(TREE_THEME.MODERN).surface;

const fullName = (person, fallback) => person?.display_name || [person?.surname, person?.middle_name, person?.first_name].filter(Boolean).join(" ").trim() || fallback;
const CHILD_NOTES = ["adopted", "heir", "step", "foster"];

// Các câu chữ mà phần dàn trang cần (foldPlan.js, listPlan.js).
export function createPrintLabels(t) {
  const name = (person) => fullName(person, t("tree.card.fallbackName"));
  const role = (person) => t(`tree.export.compact.${Number(person?.gender) === 2 ? "wife" : Number(person?.gender) === 1 ? "husband" : "spouse"}`);
  const spouseTitle = (spouse) => [
    [spouse.concubine ? t("tree.export.compact.concubine") : role(spouse.person), spouse.rank].filter(Boolean).join(" "),
    spouse.of && t("tree.export.compact.of", { name: name(spouse.of) }),
    spouse.ended && t("tree.export.compact.ended"),
  ].filter(Boolean).join(", ");
  return {
    name,
    spouseTitle,
    // Trên thẻ, vợ chồng bình thường nằm chung một thẻ là đủ hiểu.
    spouseNote: (spouse) => (spouse.rank || spouse.of || spouse.ended || spouse.concubine ? spouseTitle(spouse) : ""),
    childNote: (type) => (CHILD_NOTES.includes(type) ? t(`tree.export.compact.child.${type}`) : ""),
    years: (person, withGeneration) => [
      lifeYears(person) || (isKnownDeceased(person) ? t("tree.export.compact.deceased") : ""),
      withGeneration ? t("tree.export.compact.generation", { count: person.generation }) : "",
    ].filter(Boolean).join(" · "),
    groupTitle: ({ withAnchor, others }) => {
      if (!others.length) return t("tree.export.compact.childrenAlone");
      return t(withAnchor ? "tree.export.compact.childrenWith" : "tree.export.compact.childrenOf", { name: others.map(name).join(", ") });
    },
    seePage: (page) => t("tree.export.compact.seePage", { page }),
    continued: (path) => t("tree.export.compact.continued", { path }),
  };
}

export function headerSize(caption, paper, maxWidth, measure) {
  const widths = [
    measure(caption.eyebrow, HEADER.eyebrow, true), measure(caption.title, HEADER.title, true),
    measure(caption.branch, HEADER.branch, true), measure(caption.meta, HEADER.meta, false), 240,
  ];
  const scale = Math.min(PAPER_UNIT[paper], maxWidth / Math.max(...widths));
  return { scale, height: ((caption.branch ? HEADER.branchHeight : HEADER.height) + HEADER.gap) * scale };
}

// Tiêu đề căn giữa quanh x, bắt đầu từ y.
export function drawHeader(ops, caption, { x, y, scale }, palette) {
  const pen = createPen(ops, { x, y, scale });
  const line = (top, text, size, fill, bold = true) => text && pen.text(0, top, text, { size, fill, bold, anchor: "middle" });
  line(12, caption.eyebrow, HEADER.eyebrow, palette.muted);
  line(50, caption.title, HEADER.title, palette.accent);
  pen.lines([[[-110, 66], [-12, 66]], [[12, 66], [110, 66]]], { stroke: palette.gold, line: 1.2 });
  pen.lines([[[0, 61], [5, 66], [0, 71], [-5, 66], [0, 61]]], { fill: palette.gold });
  line(92, caption.branch, HEADER.branch, palette.ink);
  line(caption.branch ? 116 : 88, caption.meta, HEADER.meta, palette.muted, false);
}

export const createPage = (ops, page, palette, tinted) => createPen(ops).rect({ x: 0, y: 0, width: page.width, height: page.height, fill: tinted ? palette.canvas : WHITE });

export function drawFoot(ops, { foot, page }, left, right, palette) {
  const pen = createPen(ops);
  const style = { size: FOOT_SIZE, fill: palette.muted };
  pen.text(foot.x, foot.y, left, style);
  pen.text(page.width - foot.x, foot.y, right, { ...style, anchor: "end" });
}

// Chú thích màu và kiểu đường, chỉ gồm những kiểu có thật. Trả chiều cao đã dùng.
export function drawLegend(ops, { x, y, width }, { t, lines, people, palette, measure, credit }) {
  const pen = createPen(ops, { x, y });
  const text = { size: LEGEND_SIZE, fill: palette.muted };
  let left = 0;
  legendItems({ t, lines, people, palette }).forEach(({ color, dash, label }) => {
    if (dash) pen.lines([[[left, -4], [left + 18, -4]]], { stroke: color, line: 1.8, dash: dash.split(" ").map(Number) });
    else pen.rect({ x: left + 6, y: -10, width: 5, height: 12, fill: color });
    pen.text(left + 24, 0, label, text);
    left += 42 + measure(label, LEGEND_SIZE, false);
  });
  if (left + measure(credit, LEGEND_SIZE, false) <= width) pen.text(width, 0, credit, { ...text, anchor: "end" });
}

// Đoạn văn nhiều dòng; trả vị trí dòng kế tiếp.
export function drawParagraph(ops, text, { x, y, width, size, fill, bold = false }, measure) {
  const pen = createPen(ops);
  const lines = wrapWords(text, width, 6, (value) => measure(value, size, bold));
  lines.forEach((line, index) => pen.text(x, y + index * size * 1.45, line, { size, fill, bold }));
  return y + lines.length * size * 1.45;
}
