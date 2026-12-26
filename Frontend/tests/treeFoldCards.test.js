// Thẻ của bản in gập theo nhánh: ngắt chữ, thẻ chính (người neo + vợ/chồng), thẻ trỏ sang khối khác.
import test from "node:test";
import assert from "node:assert/strict";
import { CARD, CARD_KIND, mainCard, pointerCard, wrapWords } from "../src/features/tree/model/export/foldCards.js";

// Bề rộng giả: mỗi ký tự rộng nửa cỡ chữ, chữ đậm rộng hơn một chút.
const measure = (text, size, bold) => [...String(text)].length * size * (bold ? 0.55 : 0.5);
const byLength = (text) => [...text].length * 10;
const textWidth = CARD.width - CARD.padX * 2;

const person = (id, extra = {}) => ({ id, display_name: `Người ${id}`, gender: 1, generation: 1, ...extra });
const labels = {
  name: (who) => who.display_name,
  childNote: (type) => (type ? `con ${type}` : ""),
  years: (who, withGeneration) => [who.years || "", withGeneration ? `đời ${who.generation}` : ""].filter(Boolean).join(" · "),
  spouseNote: (spouse) => (spouse.rank ? `vợ ${spouse.rank}` : ""),
};
const ctx = { labels, measure };
const rowHeight = (row) => row.names.length * CARD.nameLine + row.metas.length * CARD.metaLine + CARD.padY * 2;

test("wrapWords: text that fits stays on one line, untouched", () => {
  assert.deepEqual(wrapWords("Nguyễn Văn An", 1000, 2, byLength), ["Nguyễn Văn An"]);
  assert.deepEqual(wrapWords("  Nguyễn   Văn  An ", 1000, 2, byLength), ["Nguyễn Văn An"]);
  // Vừa khít bề rộng vẫn là vừa.
  assert.deepEqual(wrapWords("Trần Thị", byLength("Trần Thị"), 1, byLength), ["Trần Thị"]);
});

test("wrapWords: long text breaks at words, never more lines than allowed, the cut line ends with an ellipsis", () => {
  const text = "Nguyễn Phúc Vĩnh Thụy Bảo Đại Hoàng Đế";
  const width = 120;
  [1, 2, 3].forEach((maxLines) => {
    const lines = wrapWords(text, width, maxLines, byLength);
    assert.equal(lines.length, maxLines);
    lines.forEach((line) => assert.ok(byLength(line) <= width, `"${line}" rộng quá ${width}`));
    assert.ok(lines.at(-1).endsWith("…"));
    lines.slice(0, -1).forEach((line) => assert.ok(!line.endsWith("…")));
  });
  // Đủ dòng thì không cắt, không mất từ nào.
  const whole = wrapWords(text, width, 9, byLength);
  assert.equal(whole.join(" "), text);
  assert.ok(whole.length > 1 && whole.every((line) => byLength(line) <= width));
});

test("wrapWords: one word wider than the line is shortened, not dropped", () => {
  const [line] = wrapWords("Nguyễnnguyễnnguyễn", 80, 2, byLength);
  assert.ok(line.endsWith("…") && line.startsWith("Ng"));
  assert.ok(byLength(line) <= 80);
});

test("wrapWords: empty text gives one empty line", () => {
  ["", "   ", null, undefined].forEach((text) => assert.deepEqual(wrapWords(text, 100, 2, byLength), [""]));
});

test("mainCard: one row for the anchor and one per spouse, in the order given", () => {
  const anchor = person(1, { years: "1900–1970" });
  const spouses = [{ person: person(2, { gender: 2 }), rank: 1 }, { person: person(3, { gender: 2, years: "1910" }), rank: 2 }];
  const card = mainCard({ person: anchor, childType: "adopted", spouses, groups: [] }, ctx);
  assert.equal(card.kind, CARD_KIND.MAIN);
  assert.equal(card.person, anchor);
  assert.equal(card.width, CARD.width);
  assert.deepEqual(card.rows.map((row) => row.person.id), [1, 2, 3]);
  // Người neo: ghi kiểu con rồi năm sinh kèm đời; vợ/chồng: ghi thứ rồi năm, không kèm đời.
  assert.deepEqual(card.rows[0].metas.map((meta) => meta.text), ["con adopted", "1900–1970 · đời 1"]);
  assert.deepEqual(card.rows[1].metas.map((meta) => meta.text), ["vợ 1"]);
  assert.deepEqual(card.rows[2].metas.map((meta) => meta.text), ["vợ 2", "1910"]);
  card.rows.forEach((row) => {
    assert.deepEqual(row.names, [row.person.display_name]);
    assert.equal(row.height, rowHeight(row));
  });
  assert.equal(card.height, card.rows.reduce((sum, row) => sum + row.height, 0));
  assert.ok(card.height >= CARD.minHeight);
});

test("mainCard: a lone person with nothing to note still gets the minimum height", () => {
  const card = mainCard({ person: person(5, { generation: 0 }), childType: null, spouses: [], groups: [] }, { labels: { ...labels, years: () => "" }, measure });
  assert.equal(card.rows.length, 1);
  assert.deepEqual(card.rows[0].metas, []);
  assert.ok(card.rows[0].height < CARD.minHeight);
  assert.equal(card.height, CARD.minHeight);
  assert.equal(card.width, CARD.width);
});

test("mainCard: a long name wraps to two lines at most and every line fits the card", () => {
  const long = person(7, { display_name: "Công Tằng Tôn Nữ Thị Ngọc Bích Phương Thảo Nguyên Hồng Nhung" });
  const card = mainCard({ person: long, childType: null, spouses: [{ person: long }], groups: [] }, ctx);
  card.rows.forEach((row) => {
    assert.equal(row.names.length, 2);
    row.names.forEach((line) => assert.ok(measure(line, CARD.name, true) <= textWidth, line));
    assert.ok(row.names[1].endsWith("…"));
    row.metas.forEach((meta) => assert.ok(measure(meta.text, CARD.meta, false) <= textWidth));
  });
  // Dòng tên thêm làm thẻ cao thêm đúng một dòng tên.
  const short = mainCard({ person: person(8), childType: null, spouses: [], groups: [] }, ctx);
  assert.equal(card.rows[0].height - short.rows[0].height, CARD.nameLine);
});

test("pointerCard: stub and ref keep the person and child type, and leave a line for the block number", () => {
  [CARD_KIND.STUB, CARD_KIND.REF].forEach((kind) => {
    const who = person(9, { generation: 3 });
    const card = pointerCard(kind, { person: who, childType: "heir" }, ctx);
    assert.equal(card.kind, kind);
    assert.equal(card.person, who);
    assert.equal(card.childType, "heir");
    assert.equal(card.width, CARD.width);
    assert.equal(card.rows.length, 1);
    assert.equal(card.rows[0].person, who);
    assert.deepEqual(card.rows[0].metas.map((meta) => meta.text), ["con heir", ""]);
    assert.equal(card.rows[0].metas.at(-1).pointer, true);
    assert.equal(card.height, Math.max(CARD.minHeight, rowHeight(card.rows[0])));
  });
  // Con đẻ: không có dòng ghi kiểu con, chỉ còn dòng chừa cho số khối.
  const plain = pointerCard(CARD_KIND.STUB, { person: person(10), childType: null }, ctx);
  assert.deepEqual(plain.rows[0].metas, [{ text: "", pointer: true }]);
  assert.equal(plain.childType, null);
});

test("the three card kinds are distinct", () => {
  assert.equal(new Set(Object.values(CARD_KIND)).size, 3);
});
