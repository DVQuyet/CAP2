// Xếp một người cùng con cháu thành một hình chữ nhật gọn: con xếp ngang, hoặc xếp chồng thành cột có gân dọc bên trái.
// Mỗi mục tự chọn cách xếp để hình gần với dáng tờ giấy và ít chỗ trống. Hàm thuần.
import { CARD, wrapWords } from "./foldCards.js";

const RAIL = 10; // từ đáy thẻ cha tới thanh ngang
const DROP = 10; // từ thanh ngang tới đỉnh thẻ con
const LABEL = 20; // dòng "Con với …"
const SPINE = 8; // gân dọc của cột con
const INDENT = 18;
const STACK_GAP = 7;
const COLUMN_GAP = 14;
const GROUP_GAP = 26;
const ASPECT_WEIGHT = 0.35;
const NATURAL = { width: Infinity, height: Infinity, aspect: 1.2 };
const STACK_HEIGHTS = [0, 140, 220, 320, 450, 650, 900, 1300];

export const leafBox = (card, variant = null) => ({ width: card.width, height: card.height, hangX: card.width / 2, left: 0, middle: card.height / 2, card: { ...card, x: 0, y: 0 }, variant, lines: [], labels: [], parts: [] });

// Chia các con (giữ thứ tự) vào các cột cao không quá limit; limit 0 = mỗi con một cột.
function columnsOf(boxes, limit) {
  const columns = [];
  boxes.forEach((box) => {
    const current = columns[columns.length - 1];
    if (current && current.height + STACK_GAP + box.height <= limit) {
      current.boxes.push(box);
      current.height += STACK_GAP + box.height;
    } else columns.push({ boxes: [box], height: box.height });
  });
  return columns.map((column) => {
    const spine = column.boxes.length > 1;
    const width = Math.max(...column.boxes.map((box) => box.width)) + (spine ? INDENT : 0);
    return { ...column, spine, width, joint: spine ? SPINE : column.boxes[0].hangX };
  });
}

function placeColumn(column, x, y, railY, out) {
  if (!column.spine) {
    const [box] = column.boxes;
    out.parts.push({ box, x, y });
    out.lines.push({ points: [[x + column.joint, railY], [x + column.joint, y]], variant: box.variant });
    return;
  }
  let top = y;
  let last = y;
  column.boxes.forEach((box) => {
    out.parts.push({ box, x: x + INDENT, y: top });
    last = top + box.middle;
    out.lines.push({ points: [[x + SPINE, last], [x + INDENT + box.left, last]], variant: box.variant });
    top += box.height + STACK_GAP;
  });
  out.lines.push({ points: [[x + SPINE, railY], [x + SPINE, last]], variant: null });
}

// groups: [{ title, boxes }] theo từng cuộc hôn nhân. limit: chiều cao tối đa của một cột con.
function arrange(card, groups, limit) {
  const named = groups.some((group) => group.title);
  const out = { lines: [], labels: [], parts: [] };
  const mainRail = card.height + RAIL;
  const railY = named ? mainRail + LABEL : mainRail;
  const top = railY + DROP;
  let cursor = 0;
  const joints = groups.map((group, index) => {
    if (index) cursor += GROUP_GAP;
    const left = cursor;
    const columns = columnsOf(group.boxes, limit);
    const ends = columns.map((column, at) => {
      if (at) cursor += COLUMN_GAP;
      const x = cursor;
      placeColumn(column, x, top, railY, out);
      cursor += column.width;
      return x + column.joint;
    });
    const joint = (ends[0] + ends[ends.length - 1]) / 2;
    if (ends.length > 1) out.lines.push({ points: [[ends[0], railY], [ends[ends.length - 1], railY]], variant: null });
    if (named) {
      out.lines.push({ points: [[joint, mainRail], [joint, railY]], variant: null });
      out.labels.push({ text: group.title, from: left, to: Math.max(cursor, left + CARD.width), at: joint, y: mainRail + LABEL / 2 });
    }
    return joint;
  });
  const width = Math.max(cursor, card.width);
  const centre = (joints[0] + joints[joints.length - 1]) / 2;
  const left = Math.min(Math.max(0, centre - card.width / 2), width - card.width);
  const exit = Math.min(Math.max(centre, left + SPINE), left + card.width - SPINE);
  out.lines.push({ points: [[exit, card.height], [exit, mainRail]], variant: null });
  const span = [...joints, exit];
  if (Math.max(...span) > Math.min(...span)) out.lines.push({ points: [[Math.min(...span), mainRail], [Math.max(...span), mainRail]], variant: null });
  const height = Math.max(...out.parts.map((part) => part.y + part.box.height));
  return { ...out, width, height, hangX: left + card.width / 2, left, middle: card.height / 2, card: { ...card, x: left, y: 0 } };
}

const overflow = (box, limit) => Math.max(box.width / limit.width, box.height / limit.height);

// Hình gọn nhất: diện tích nhỏ và dáng gần tờ giấy; vừa khung (limit) được ưu tiên trước.
// Không cho limit thì chọn dáng chung, dùng lại được cho mọi khổ giấy.
export function bestArrangement(card, groups, limit = NATURAL, variant = null) {
  const aspect = limit.aspect || limit.width / limit.height;
  const cost = (box) => {
    const over = overflow(box, limit);
    const size = box.width * box.height * (1 + ASPECT_WEIGHT * Math.abs(Math.log(box.width / box.height / aspect)));
    return over > 1 ? over * 1e12 : size;
  };
  let best = null;
  STACK_HEIGHTS.forEach((height) => {
    const box = arrange(card, groups, Math.min(height, limit.height));
    const value = cost(box);
    if (!best || value < best.value) best = { box, value };
  });
  return { ...best.box, variant };
}

export const fits = (box, limit) => overflow(box, limit) <= 1;

// Trải hình lồng nhau thành danh sách phẳng có tọa độ trong khối: { cards, lines, labels }.
export function flattenBox(box, measure) {
  const out = { cards: [], lines: [], labels: [] };
  const visit = (current, dx, dy) => {
    if (current.card) out.cards.push({ ...current.card, x: current.card.x + dx, y: current.card.y + dy });
    current.lines.forEach((line) => out.lines.push({ ...line, points: line.points.map(([x, y]) => [x + dx, y + dy]) }));
    current.labels.forEach(({ text, from, to, at, y }) => {
      const [shown] = wrapWords(text, to - from - 8, 1, (value) => measure(value, CARD.meta, true));
      const width = measure(shown, CARD.meta, true) + 8;
      out.labels.push({ text: shown, x: Math.min(Math.max(from, at - width / 2), to - width) + dx, y: y + dy, width });
    });
    current.parts.forEach((part) => visit(part.box, dx + part.x, dy + part.y));
  };
  visit(box, 0, 0);
  return out;
}
