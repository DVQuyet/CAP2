// Dàn các dòng của danh sách phả hệ lên trang giấy: ngắt dòng, chia cột, ngắt trang, điền số trang cho chỗ "xem trang". Hàm thuần.
import { wrapWords } from "./foldCards.js";
import { buildListRows } from "./listRows.js";
import { ORIENTATION, PT_PER_PX } from "./paper.js";
import { sheetArea, wallGrid } from "./printSheets.js";

export const LIST_NAME_PT = [8, 10, 12];
export const DEFAULT_LIST_NAME_PT = 10;
// Tính theo cỡ chữ (em).
const LINE = 1.5;
const INDENT = 1.7;
const NUMBER = 1.75; // cột số đời trước tên
const COLUMN_GAP = 2.4;
const MIN_COLUMN = 22;
const MAX_COLUMNS = 4;
const ROOT_GAP = 0.7; // khoảng cách trước mỗi gốc mới
const INDENT_SHARE = 0.4; // phần cột tối đa dành cho thụt lề

const refText = (labels, page) => labels.seePage(page);

// Xếp chữ thành các dòng vừa bề rộng; chữ liền nhau cùng kiểu gộp làm một đoạn để PDF tìm và chép được cả tên.
function flowTokens(tokens, width, { size, measure, labels }) {
  const lines = [[]];
  let x = 0;
  const space = measure(" ", size, false);
  tokens.forEach((token) => {
    const words = token.ref ? [refText(labels, "000")] : token.text.split(/\s+/).filter(Boolean);
    words.forEach((word) => {
      const wide = measure(word, size, token.bold);
      if (x && x + space + wide > width) {
        lines.push([]);
        x = 0;
      }
      const line = lines[lines.length - 1];
      const current = line[line.length - 1];
      if (x) x += space;
      if (current && current.token === token) current.text += ` ${word}`;
      else line.push({ token, x, text: word });
      x += wide;
    });
  });
  return lines.map((line) => line.map(({ token, ...part }) => ({ ...part, tone: token.tone, bold: Boolean(token.bold), ref: token.ref || null })));
}

const rowWidth = (row, { size, measure, labels }) => row.tokens.reduce((sum, token) => sum + measure(`${token.ref ? refText(labels, "000") : token.text} `, size, token.bold), 0) + (row.depth * INDENT + NUMBER) * size;

// Số cột sao cho phần lớn người vừa một dòng.
function columnCount(rows, width, ctx) {
  const widths = rows.map((row) => rowWidth(row, ctx)).sort((a, b) => a - b);
  const wanted = Math.max(MIN_COLUMN * ctx.size, widths[Math.floor(widths.length * 0.8)] || 0);
  const gap = COLUMN_GAP * ctx.size;
  return Math.min(MAX_COLUMNS, Math.max(1, Math.floor((width + gap) / (wanted + gap))));
}

// Dòng nhắc các đời trên ở đầu cột: "Tiếp: Tổ › Bình". Dài quá thì bỏ bớt từ đời xa nhất.
function crumbText(path, width, { size, measure, labels }) {
  for (let from = 0; from < path.length; from += 1) {
    const text = labels.continued(`${from ? "… › " : ""}${path.slice(from).join(" › ")}`);
    if (measure(text, size, false) <= width) return text;
  }
  return wrapWords(labels.continued(path[path.length - 1]), width, 1, (text) => measure(text, size, false))[0];
}

function flowPages(laid, { heights, columns, line, rootGap, crumb }) {
  const pages = [];
  let column = null;
  const nextColumn = (row) => {
    if (!pages.length || pages[pages.length - 1].columns.length >= columns) pages.push({ number: pages.length + 1, columns: [] });
    const page = pages[pages.length - 1];
    const top = pages.length === 1 ? heights.firstTop : 0;
    column = { index: page.columns.length, crumb: row.depth ? crumb(row.path) : "", rows: [], y: top + (row.depth ? line * 1.2 : 0) };
    page.columns.push(column);
  };
  laid.forEach((row, index) => {
    const next = laid[index + 1];
    // Không để dòng "Con với …" nằm trơ ở cuối cột.
    const needed = row.height + (row.kind === "group" && next ? next.height : 0);
    if (!column || (column.rows.length && column.y + needed > heights.page)) nextColumn(row);
    if (!row.depth && column.rows.length) column.y += rootGap;
    column.rows.push({ ...row, y: column.y });
    column.y += row.height;
  });
  return pages;
}

// tree: từ buildPrintTree; labels, measure như planFold. orientation AUTO = dọc (đọc như sách).
// Trả { page, area, foot, size, line, indent, columnWidth, columnGap, pages, grid }: x, y tính từ góc vùng in, px trên giấy.
export function planList({ tree, labels, measure, paper, orientation = ORIENTATION.AUTO, namePt = DEFAULT_LIST_NAME_PT, titleHeight = 0 }) {
  const { page, area, foot } = sheetArea(paper, orientation === ORIENTATION.AUTO ? ORIENTATION.PORTRAIT : orientation);
  const size = namePt / PT_PER_PX;
  const ctx = { size, measure, labels };
  const rows = buildListRows(tree, labels);
  const columns = columnCount(rows, area.width, ctx);
  const columnGap = COLUMN_GAP * size;
  const columnWidth = (area.width - columnGap * (columns - 1)) / columns;
  const deepest = rows.reduce((max, row) => Math.max(max, row.depth), 1);
  const indent = Math.min(INDENT * size, (columnWidth * INDENT_SHARE) / deepest);
  const line = LINE * size;
  const laid = rows.map((row) => {
    const textX = row.depth * indent + (row.kind === "group" ? 0.3 : NUMBER) * size;
    const lines = flowTokens(row.tokens, columnWidth - textX, ctx);
    return { ...row, textX, lines, height: lines.length * line };
  });
  const pages = flowPages(laid, {
    columns, line, rootGap: ROOT_GAP * size, heights: { page: area.height, firstTop: titleHeight }, crumb: (path) => crumbText(path, columnWidth, ctx),
  });
  const homes = new Map(pages.flatMap((sheet) => sheet.columns.flatMap((column) => column.rows.flatMap((row) => row.people.map((id) => [id, sheet.number])))));
  pages.forEach((sheet) => sheet.columns.forEach((column) => column.rows.forEach((row) => row.lines.forEach((parts) => parts.forEach((part) => {
    if (part.ref) part.text = homes.has(part.ref) ? refText(labels, homes.get(part.ref)) : "";
  })))));
  return { page, area, foot, paper, size, line, indent, columnWidth, columnGap, columns, namePt, pages, grid: wallGrid(pages.length, page) };
}
