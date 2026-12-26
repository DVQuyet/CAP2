// Hình của một người cùng con cháu trong bản in gập theo nhánh: không thẻ nào ra ngoài hình bao, không thẻ nào đè nhau.
import test from "node:test";
import assert from "node:assert/strict";
import { bestArrangement, fits, flattenBox, leafBox } from "../src/features/tree/model/export/foldBoxes.js";
import { CARD, CARD_KIND, mainCard } from "../src/features/tree/model/export/foldCards.js";

const EPS = 0.001;
const measure = (text, size, bold) => [...String(text)].length * size * (bold ? 0.55 : 0.5);
const labels = { name: (who) => who.display_name, childNote: () => "", years: (who) => `đời ${who.generation}`, spouseNote: () => "" };
const ctx = { labels, measure };

let nextId = 1;
const cardOf = (generation, spouses = 0) => {
  const person = { id: nextId, display_name: `Người ${nextId}`, generation };
  nextId += 1;
  const wives = Array.from({ length: spouses }, () => {
    nextId += 1;
    return { person: { id: nextId - 1, display_name: `Vợ ${nextId - 1}`, generation } };
  });
  return mainCard({ person, childType: null, spouses: wives, groups: [] }, ctx);
};
// Con có cao thấp khác nhau (một số có vợ/chồng) để việc xếp cột không tầm thường.
const leaves = (count, generation = 2) => Array.from({ length: count }, (_, index) => leafBox(cardOf(generation, index % 3 === 1 ? 1 : 0)));
const family = (count, title = "") => [{ title, boxes: leaves(count) }];

const inside = (rect, box, what) => assert.ok(
  rect.x >= -EPS && rect.y >= -EPS && rect.x + rect.width <= box.width + EPS && rect.y + rect.height <= box.height + EPS,
  `${what} ra ngoài hình bao: ${JSON.stringify(rect)} trong ${box.width}×${box.height}`,
);
const apart = (a, b) => a.x + a.width <= b.x + EPS || b.x + b.width <= a.x + EPS || a.y + a.height <= b.y + EPS || b.y + b.height <= a.y + EPS;
const noOverlap = (rects, what) => rects.forEach((rect, index) => rects.slice(index + 1).forEach((other) => assert.ok(apart(rect, other), `${what}: ${JSON.stringify(rect)} đè ${JSON.stringify(other)}`)));
const partRects = (box) => box.parts.map((part) => ({ x: part.x, y: part.y, width: part.box.width, height: part.box.height }));
const checkBox = (box, card, what) => {
  const own = { x: box.card.x, y: box.card.y, width: card.width, height: card.height };
  inside(own, box, `${what}: thẻ cha`);
  partRects(box).forEach((rect) => inside(rect, box, what));
  noOverlap([own, ...partRects(box)], what);
};

test("leafBox keeps the size of its card and has nothing hanging below", () => {
  const card = cardOf(1, 2);
  const box = leafBox(card, "step");
  assert.equal(box.width, card.width);
  assert.equal(box.height, card.height);
  assert.equal(box.hangX, card.width / 2);
  assert.equal(box.middle, card.height / 2);
  assert.deepEqual([box.card.x, box.card.y, box.left], [0, 0, 0]);
  assert.equal(box.card.rows, card.rows);
  assert.equal(box.variant, "step");
  assert.equal(leafBox(card).variant, null);
  assert.deepEqual([box.parts, box.lines, box.labels], [[], [], []]);
});

test("fits: exactly the limit fits, one pixel more does not", () => {
  const limit = { width: 400, height: 300 };
  assert.equal(fits({ width: 400, height: 300 }, limit), true);
  assert.equal(fits({ width: 10, height: 10 }, limit), true);
  assert.equal(fits({ width: 401, height: 300 }, limit), false);
  assert.equal(fits({ width: 400, height: 301 }, limit), false);
});

test("bestArrangement: 1, 3 and 8 children stay inside the box and never overlap", () => {
  [1, 3, 8].forEach((count) => {
    const card = cardOf(1, 1);
    const groups = family(count);
    const box = bestArrangement(card, groups);
    assert.equal(box.parts.length, count);
    // Con giữ nguyên thứ tự đưa vào.
    assert.deepEqual(box.parts.map((part) => part.box), groups[0].boxes);
    checkBox(box, card, `${count} con`);
    assert.ok(box.width >= card.width && box.height > card.height);
    // Con nằm dưới thẻ cha.
    box.parts.forEach((part) => assert.ok(part.y >= card.height));
    assert.equal(box.hangX, box.left + card.width / 2);
    assert.deepEqual(box.labels, []);
  });
});

test("bestArrangement: with room to spare the result fits the limit", () => {
  [1, 3, 8].forEach((count) => {
    const card = cardOf(1);
    const groups = family(count);
    const wide = { width: count * (CARD.width + 100), height: 10000 };
    const box = bestArrangement(card, groups, wide);
    assert.equal(fits(box, wide), true, `${count} con, khung rộng`);
    checkBox(box, card, `${count} con, khung rộng`);
  });
});

test("bestArrangement: a narrow limit stacks the children in columns instead of one long row", () => {
  const card = cardOf(1);
  const groups = family(8);
  const row = bestArrangement(card, groups, { width: 100000, height: groups[0].boxes[0].height * 4 });
  const narrow = { width: CARD.width * 2.5, height: 5000 };
  const stacked = bestArrangement(card, groups, narrow);
  assert.equal(fits(stacked, narrow), true);
  assert.ok(stacked.width < row.width && stacked.height > row.height);
  checkBox(stacked, card, "8 con xếp cột");
  assert.deepEqual(stacked.parts.map((part) => part.box), groups[0].boxes);
  // Trong một cột, con sau nằm dưới con trước.
  const columns = new Map();
  stacked.parts.forEach((part) => columns.set(part.x, [...(columns.get(part.x) || []), part.y]));
  assert.ok([...columns.values()].some((ys) => ys.length > 1));
  columns.forEach((ys) => assert.deepEqual(ys, [...ys].sort((a, b) => a - b)));
  // Không vừa nổi thì vẫn trả hình, và fits nói thật là không vừa.
  const tiny = { width: CARD.width, height: card.height };
  assert.equal(fits(bestArrangement(card, groups, tiny), tiny), false);
});

test("bestArrangement: marriages with a title get one label each, groups keep their order left to right", () => {
  const card = cardOf(1, 2);
  const groups = [{ title: "Con với Người A", boxes: leaves(3) }, { title: "Con với Người B", boxes: leaves(2) }];
  const box = bestArrangement(card, groups, undefined, "adoptive");
  assert.equal(box.variant, "adoptive");
  assert.equal(box.parts.length, 5);
  checkBox(box, card, "hai cuộc hôn nhân");
  assert.deepEqual(box.labels.map((label) => label.text), groups.map((group) => group.title));
  box.labels.forEach((label) => assert.ok(label.from >= 0 && label.to > label.from && label.y > card.height));
  const leftOf = (group) => Math.min(...box.parts.filter((part) => group.boxes.includes(part.box)).map((part) => part.x));
  const rightOf = (group) => Math.max(...box.parts.filter((part) => group.boxes.includes(part.box)).map((part) => part.x + part.box.width));
  assert.ok(rightOf(groups[0]) <= leftOf(groups[1]));
});

test("bestArrangement: the same input gives the same box", () => {
  const card = cardOf(1);
  const groups = family(8);
  assert.deepEqual(bestArrangement(card, groups), bestArrangement(card, groups));
});

test("flattenBox: every card comes out once, inside the box, none overlapping", () => {
  // Ba đời: ông bà, 3 con (một người có 8 con, một người có 3 con ở hai cuộc hôn nhân), tổng cộng 15 thẻ.
  const [first, second, third] = [cardOf(2, 1), cardOf(2), cardOf(2, 2)];
  const big = bestArrangement(first, family(8));
  const named = bestArrangement(third, [{ title: "Con với một người vợ có tên rất dài để chữ phải cắt bớt", boxes: leaves(1, 3) }, { title: "Con với vợ hai", boxes: leaves(2, 3) }]);
  const root = cardOf(1, 1);
  const box = bestArrangement(root, [{ title: "", boxes: [big, leafBox(second, "step"), named] }]);
  const flat = flattenBox(box, measure);
  assert.equal(flat.cards.length, 1 + 3 + 8 + 3);
  const ids = flat.cards.map((card) => card.person.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(flat.cards.every((card) => card.kind === CARD_KIND.MAIN));
  flat.cards.forEach((card) => inside(card, box, `thẻ ${card.person.id}`));
  noOverlap(flat.cards.map(({ x, y, width, height }) => ({ x, y, width, height })), "thẻ đã trải phẳng");
  // Thẻ gốc nằm trên cùng, đúng chỗ hình bao ghi.
  assert.deepEqual([flat.cards[0].person.id, flat.cards[0].x, flat.cards[0].y], [root.person.id, box.left, 0]);
  // Đường nối và nhãn cũng nằm trong hình bao; nhãn dài bị cắt cho vừa chỗ.
  flat.lines.forEach((line) => line.points.forEach(([x, y]) => assert.ok(x >= -EPS && x <= box.width + EPS && y >= -EPS && y <= box.height + EPS)));
  assert.ok(flat.lines.some((line) => line.variant === "step"));
  assert.equal(flat.labels.length, 2);
  assert.ok(flat.labels[0].text.endsWith("…"));
  assert.equal(flat.labels[1].text, "Con với vợ hai");
  flat.labels.forEach((label) => {
    assert.equal(label.width, measure(label.text, CARD.meta, true) + 8);
    assert.ok(label.x >= -EPS && label.x + label.width <= box.width + EPS);
  });
});

test("flattenBox: a leaf gives its single card at the origin", () => {
  const card = cardOf(4);
  const flat = flattenBox(leafBox(card), measure);
  assert.deepEqual(flat, { cards: [{ ...card, x: 0, y: 0 }], lines: [], labels: [] });
});
