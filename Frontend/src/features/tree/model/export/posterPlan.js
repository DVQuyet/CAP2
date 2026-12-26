// Chia cây lớn ra nhiều tờ giấy để in rồi ghép: tính tỉ lệ, đường cắt, tờ nào có hình, chỗ đặt tiêu đề. Hàm thuần.
// Vị trí trên cây dùng đơn vị của cây; vị trí trên giấy dùng px ở 96 dpi như paper.js.
import { pathNumbers } from "./exportMath.js";
import { ORIENTATION, PAPER, PT_PER_PX, PX_PER_MM, paperSize } from "./paper.js";
import { chooseCuts } from "./posterCuts.js";

export const POSTER_NAME_PT = [6, 8, 10];
export const DEFAULT_POSTER_NAME_PT = 6;
// Nhiều hơn mức này thì không ai ghép nổi và máy dễ hết bộ nhớ.
export const MAX_POSTER_SHEETS = 150;

const MARGIN_MM = 8; // máy in văn phòng thường chừa 4–6 mm
const LABEL_MM = 7; // dải ghi số tờ ở chân
const OVERLAP_MM = 12; // mép để bôi keo
const TITLE_SCALES = [4, 3.2, 2.6, 2.1, 1.7, 1.4];
const EDGE_PAD = 16; // chừa quanh thẻ ngoài cùng của tấm ghép
const TITLE_PAD = 24;
const TITLE_TOP = 6; // dấu của dòng chữ đầu nhô lên trên khối tiêu đề (đo ở cỡ gốc)
const TITLE_STEP = 60;
const TITLE_WEIGHT = 50; // cắt ngang tiêu đề coi như cắt nhiều thẻ
// Còn chỗ trống trên các tờ thì phóng chữ to hơn mức tối thiểu, miễn không tốn thêm tờ.
const GROWTH = [1.6, 1.45, 1.3, 1.2, 1.12, 1.06];

export function posterGeometry(paper, orientation) {
  const page = paperSize(paper, orientation);
  const margin = MARGIN_MM * PX_PER_MM;
  const label = LABEL_MM * PX_PER_MM;
  return {
    page,
    overlap: OVERLAP_MM * PX_PER_MM,
    area: { x: margin, y: margin, width: page.width - margin * 2, height: page.height - margin * 2 - label },
    label: { x: margin, y: page.height - margin - label, width: page.width - margin * 2, height: label },
  };
}

// Các đoạn thẳng của đường nối dưới dạng hộp, để biết một vùng có nét vẽ đi qua hay không.
export function lineBoxes(lines) {
  return lines.flatMap((line) => {
    const points = pathNumbers(line.d);
    const boxes = [];
    for (let index = 0; index + 3 < points.length; index += 2) {
      const [x1, y1, x2, y2] = points.slice(index, index + 4);
      boxes.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) });
    }
    return boxes;
  });
}

const overlaps = (box, x0, y0, x1, y1) => box.x < x1 && box.x + box.width > x0 && box.y < y1 && box.y + box.height > y0;

// Chỗ cho tiêu đề: khoảng trống sát mép trên của cây, cỡ to nhất rồi tới gần giữa nhất. Cây rộng gần như luôn có
// chỗ trống cạnh các đời đầu, nên không phải thêm một hàng giấy chỉ để in tiêu đề. Không có chỗ thì đặt phía trên cây.
export function placeTitle({ bounds, header, boxes, maxWidth }) {
  if (!header) return null;
  const centre = bounds.x + bounds.width / 2;
  const scales = TITLE_SCALES.filter((scale) => header.width * scale <= maxWidth);
  for (const scale of scales) {
    const width = header.width * scale;
    const height = header.height * scale;
    const y = bounds.y + TITLE_TOP * scale;
    const bottom = y + height + TITLE_PAD;
    if (width > bounds.width || bottom > bounds.y + bounds.height) continue;
    const near = boxes.filter((box) => box.y < bottom);
    const reach = (bounds.width - width) / 2;
    for (let shift = 0; shift <= reach; shift += TITLE_STEP) {
      const x = [centre - shift, centre + shift].find((middle) => (
        !near.some((box) => overlaps(box, middle - width / 2 - TITLE_PAD, bounds.y, middle + width / 2 + TITLE_PAD, bottom))
      ));
      if (x !== undefined) return { x, y, scale, width, height, bounds };
    }
  }
  const scale = scales[scales.length - 1] ?? maxWidth / header.width;
  const width = header.width * scale;
  const height = header.height * scale;
  const y = bounds.y - height - TITLE_PAD * 2;
  const top = y - TITLE_TOP * scale;
  const left = Math.min(bounds.x, centre - width / 2);
  return { x: centre, y, scale, width, height, bounds: { x: left, y: top, width: Math.max(bounds.width, width), height: bounds.y + bounds.height - top } };
}

const columnSpans = (boxes) => boxes.map(({ x, width, weight }) => ({ from: x, to: x + width, weight }));
const rowSpans = (boxes) => boxes.map(({ y, height, weight }) => ({ from: y, to: y + height, weight }));

// Mỗi hàng giấy tự chọn đường cắt dọc của mình, và chỉ trải từ hình đầu tới hình cuối của hàng đó: dùng chung một bộ
// đường cắt cho mọi hàng thì khe trống của đời này trúng ngay thẻ của đời khác. Khi ghép, dán xong từng hàng rồi mới dán các hàng với nhau.
function planRow({ cards, boxes, y0, y1, reach, lastReach }) {
  const inside = (box) => box.y < y1 && box.y + box.height > y0;
  const drawn = boxes.filter(inside);
  if (!drawn.length) return { cells: [], crossed: 0 };
  const start = drawn.reduce((min, box) => Math.min(min, box.x), Infinity) - EDGE_PAD;
  const end = drawn.reduce((max, box) => Math.max(max, box.x + box.width), -Infinity) + EDGE_PAD;
  const { cuts, crossed } = chooseCuts({ start, end, reach, lastReach, spans: columnSpans(cards.filter(inside)) });
  const cells = cuts.slice(1).map((x1, column) => ({ column, x0: cuts[column], x1, y0, y1 }))
    .filter(({ x0, x1 }) => drawn.some((box) => overlaps(box, x0, y0, x1, y1)));
  return { cells, crossed };
}

function planAtScale({ nodes, segments, bounds, header, geometry, scale }) {
  const { area, overlap } = geometry;
  const reachX = (area.width - overlap) / scale;
  const title = placeTitle({ bounds, header, boxes: [...nodes, ...segments], maxWidth: reachX * 0.9 });
  const frame = title?.bounds || bounds;
  const titleBox = title ? [{ x: title.x - title.width / 2, y: title.y, width: title.width, height: title.height, weight: TITLE_WEIGHT }] : [];
  const cards = [...nodes, ...titleBox];
  const vertical = chooseCuts({ start: frame.y, end: frame.y + frame.height, reach: (area.height - overlap) / scale, lastReach: area.height / scale, spans: rowSpans(cards) });
  const rows = vertical.cuts.slice(1).map((y1, row) => planRow({ cards, boxes: [...cards, ...segments], y0: vertical.cuts[row], y1, reach: reachX, lastReach: area.width / scale }));
  return {
    scale, title, frame,
    rows: vertical.cuts,
    crossed: vertical.crossed + rows.reduce((sum, row) => sum + row.crossed, 0),
    sheets: rows.flatMap(({ cells }, row) => cells.map((cell) => ({ row, ...cell }))).map((sheet, index) => ({ ...sheet, number: index + 1 })),
  };
}

function planOrientation(input, orientation) {
  const geometry = posterGeometry(input.paper, orientation);
  const scale = input.namePt / (input.nameSize * PT_PER_PX);
  const at = (value) => planAtScale({ ...input, geometry, scale: value });
  const base = at(scale);
  // Cây rất lớn thì bỏ bước phóng: mỗi lần thử phải tính lại toàn bộ.
  const grown = base.sheets.length > MAX_POSTER_SHEETS ? null : GROWTH.map((factor) => () => at(scale * factor))
    .reduce((found, attempt) => {
      if (found) return found;
      const plan = attempt();
      return plan.sheets.length <= base.sheets.length && plan.crossed <= base.crossed ? plan : null;
    }, null);
  const plan = grown || base;
  return { ...plan, ...geometry, orientation, namePt: Math.round(input.nameSize * plan.scale * PT_PER_PX * 10) / 10 };
}

const effort = (plan) => plan.sheets.length + plan.crossed / 4;

// nodes: thẻ { x, y, width, height }; lines: đường nối { d }; bounds: khung bao cây; header: cỡ khối tiêu đề hoặc null;
// nameSize: cỡ chữ tên trên thẻ (px của cây); namePt: cỡ chữ tên nhỏ nhất muốn in ra.
// orientation AUTO: chiều nào ít tờ hơn thì dùng, có tính số thẻ bị cắt (bốn thẻ bị cắt coi như thêm một tờ).
export function planPoster({ nodes, lines, bounds, header = null, paper = PAPER.A3, orientation = ORIENTATION.AUTO, nameSize, namePt = DEFAULT_POSTER_NAME_PT }) {
  const padded = { x: bounds.x - EDGE_PAD, y: bounds.y - EDGE_PAD, width: bounds.width + EDGE_PAD * 2, height: bounds.height + EDGE_PAD * 2 };
  const input = { nodes, segments: lineBoxes(lines), bounds: padded, header, paper, nameSize, namePt };
  const choices = orientation === ORIENTATION.AUTO ? [ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT] : [orientation];
  const [best] = choices.map((choice) => planOrientation(input, choice))
    .sort((a, b) => effort(a) - effort(b) || b.namePt - a.namePt);
  return { ...best, paper, tooMany: best.sheets.length > MAX_POSTER_SHEETS };
}

// Cạnh nào có tờ ghép vào: quyết định chỗ vẽ mép dán và vạch cắt. Các hàng cắt lệch nhau nên cạnh trên, dưới chỉ cần biết có tờ nào chạm tới.
export function sheetNeighbours(sheet, sheets) {
  const beside = (offset) => sheets.find((item) => item.row === sheet.row && item.column === sheet.column + offset) || null;
  const touching = (offset) => sheets.some((item) => item.row === sheet.row + offset && item.x0 < sheet.x1 && item.x1 > sheet.x0);
  return { left: beside(-1), right: beside(1), top: touching(-1), bottom: touching(1) };
}

// Khổ của cả tấm sau khi ghép, tính bằng cm.
export function posterSizeCm({ frame, scale }) {
  const cm = (units) => Math.round((units * scale) / PX_PER_MM / 10);
  return { width: cm(frame.width), height: cm(frame.height) };
}
