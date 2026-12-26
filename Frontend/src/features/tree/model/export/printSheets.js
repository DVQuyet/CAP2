// Tờ giấy của hai bố cục in gọn: vùng in, dòng chân tờ và cách treo nhiều tờ thành một tấm. Hàm thuần.
import { ORIENTATION, PX_PER_MM, paperSize } from "./paper.js";

const MARGIN_MM = 9; // máy in văn phòng thường chừa 4–6 mm
const FOOT_MM = 7; // dòng ghi số tờ
// Tấm treo tường đẹp nhất khi rộng gấp khoảng 1,4 lần cao.
const WALL_RATIO = 1.4;

export const PRINT_LAYOUT = { SCREEN: "screen", FOLD: "fold", LIST: "list" };
export const PRINT_LAYOUTS = Object.values(PRINT_LAYOUT);
export const isCompactLayout = (layout) => layout === PRINT_LAYOUT.FOLD || layout === PRINT_LAYOUT.LIST;

export function sheetArea(paper, orientation = ORIENTATION.PORTRAIT) {
  const page = paperSize(paper, orientation);
  const margin = MARGIN_MM * PX_PER_MM;
  const foot = FOOT_MM * PX_PER_MM;
  const area = { x: margin, y: margin, width: page.width - margin * 2, height: page.height - margin * 2 - foot };
  return { page, area, foot: { x: margin, y: page.height - margin, width: area.width } };
}

// Số cột và hàng khi treo cạnh nhau: gần dáng khung tranh nhất mà ít ô trống.
export function wallGrid(count, page) {
  const cost = (columns) => {
    const rows = Math.ceil(count / columns);
    return Math.abs(Math.log((columns * page.width) / (rows * page.height) / WALL_RATIO)) + (columns * rows - count) * 0.5 / count;
  };
  const columns = Array.from({ length: count }, (_, index) => index + 1).reduce((best, value) => (cost(value) < cost(best) ? value : best), 1);
  const rows = Math.ceil(count / columns);
  return { columns, rows, widthCm: Math.round((columns * page.widthMm) / 10), heightCm: Math.round((rows * page.heightMm) / 10) };
}
