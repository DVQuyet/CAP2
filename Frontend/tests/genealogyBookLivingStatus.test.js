// Sổ gia phả dùng cùng quy tắc "còn sống / đã mất / chưa rõ" với cả ứng dụng (shared/utils/livingStatus.js):
// có ngày mất là đã mất; không có ngày mất thì theo is_living; bỏ trống là chưa rõ.
import test from "node:test";
import assert from "node:assert/strict";
import { buildBook, livingStatus } from "../src/features/genealogy-book/bookModel.js";
import { livingStatus as sharedLivingStatus } from "../src/shared/utils/livingStatus.js";

const entryOf = (person, options) => {
  const book = buildBook({ people: [{ id: 1, display_name: "Nguyễn Văn A", generation: 1, ...person }], families: [], children: [] }, options);
  return { book, entry: book.generations[0]?.people[0] };
};

test("Sổ gia phả dùng đúng hàm chung của ứng dụng", () => {
  assert.equal(livingStatus, sharedLivingStatus);
});

test("có ngày mất thì là đã mất", () => {
  assert.equal(livingStatus({ death_date: "2001-02-03" }), "deceased");
  assert.equal(livingStatus({ death_date: "2001-02-03", is_living: 0 }), "deceased");
  assert.equal(livingStatus({ death_date: "2001-02-03", is_living: null }), "deceased");
});

test("không có ngày mất thì theo is_living, kể cả khi là chuỗi", () => {
  assert.equal(livingStatus({ is_living: 1 }), "living");
  assert.equal(livingStatus({ is_living: "1" }), "living");
  assert.equal(livingStatus({ is_living: true }), "living");
  assert.equal(livingStatus({ is_living: 0 }), "deceased");
  assert.equal(livingStatus({ is_living: "0" }), "deceased");
  assert.equal(livingStatus({ is_living: 1, death_date: null }), "living");
  assert.equal(livingStatus({ is_living: 1, death_date: "" }), "living");
});

test("không có ngày mất và is_living bỏ trống thì chưa rõ", () => {
  assert.equal(livingStatus({}), "unknown");
  assert.equal(livingStatus({ is_living: null }), "unknown");
  assert.equal(livingStatus({ is_living: "" }), "unknown");
  assert.equal(livingStatus(null), "unknown");
  assert.equal(livingStatus(undefined), "unknown");
});

test("dữ liệu mâu thuẫn: is_living = 1 nhưng có ngày mất thì vẫn là đã mất", () => {
  assert.equal(livingStatus({ is_living: 1, death_date: "1999-12-31" }), "deceased");
  assert.equal(livingStatus({ is_living: "1", death_date: "1999-12-31" }), "deceased");
});

test("sổ: người mâu thuẫn được ghi là đã mất, hiện ngày mất và tính vào số đã mất", () => {
  const { book, entry } = entryOf({ is_living: 1, death_date: "1999-12-31", death_date_precision: "exact" });
  assert.equal(entry.status, "deceased");
  assert.equal(entry.death, "31/12/1999");
  assert.equal(book.stats.living, 0);
  assert.equal(book.stats.deceased, 1);
});

test("sổ: chỉ lọc người còn sống thì bỏ người mâu thuẫn và người chưa rõ", () => {
  const people = [
    { id: 1, display_name: "Còn sống", generation: 1, is_living: 1 },
    { id: 2, display_name: "Mâu thuẫn", generation: 1, is_living: 1, death_date: "1999-12-31" },
    { id: 3, display_name: "Chưa rõ", generation: 1 },
    { id: 4, display_name: "Đã mất", generation: 1, is_living: 0 },
  ];
  const book = buildBook({ people, families: [], children: [] }, { livingOnly: true });
  const names = book.generations.flatMap((group) => group.people.map((entry) => entry.name));
  assert.deepEqual(names, ["Còn sống"]);
});

test("sổ: ba trường hợp thường cho đúng trạng thái trên từng dòng", () => {
  assert.equal(entryOf({ is_living: 1 }).entry.status, "living");
  assert.equal(entryOf({ is_living: 0 }).entry.status, "deceased");
  assert.equal(entryOf({}).entry.status, "unknown");
  assert.equal(entryOf({ is_living: 1 }).entry.death, "");
});
